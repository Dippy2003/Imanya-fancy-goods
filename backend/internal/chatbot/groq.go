package chatbot

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"

	"distribution-management/internal/platform/logger"
)

const (
	groqDefaultBaseURL = "https://api.groq.com/openai/v1"
	// Includes the model's reasoning. Kept small: Groq counts it against the tokens-per-minute
	// limit, and shop answers are short.
	groqMaxTokens = 1500
	// When Groq's rate limit asks for a short wait, wait once and try again.
	groqMaxRetryWait = 20 * time.Second
)

// groqBackend answers with a model hosted on Groq, through its OpenAI-compatible
// chat completions API.
type groqBackend struct {
	apiKey  string
	model   string
	baseURL string
	http    *http.Client
	tools   toolRunner
}

func newGroqBackend(apiKey, model, baseURL string, tools toolRunner) *groqBackend {
	if baseURL == "" {
		baseURL = groqDefaultBaseURL
	}
	return &groqBackend{
		apiKey:  apiKey,
		model:   model,
		baseURL: strings.TrimRight(baseURL, "/"),
		http:    &http.Client{Timeout: 40 * time.Second},
		tools:   tools,
	}
}

type groqMessage struct {
	Role       string         `json:"role"`
	Content    *string        `json:"content"`
	ToolCalls  []groqToolCall `json:"tool_calls,omitempty"`
	ToolCallID string         `json:"tool_call_id,omitempty"`
}

type groqToolCall struct {
	ID       string `json:"id"`
	Type     string `json:"type"`
	Function struct {
		Name      string `json:"name"`
		Arguments string `json:"arguments"`
	} `json:"function"`
}

type groqRequest struct {
	Model               string        `json:"model"`
	Messages            []groqMessage `json:"messages"`
	Tools               []any         `json:"tools"`
	ToolChoice          string        `json:"tool_choice"`
	MaxCompletionTokens int           `json:"max_completion_tokens"`
	ReasoningEffort     string        `json:"reasoning_effort,omitempty"`
	ReasoningFormat     string        `json:"reasoning_format,omitempty"`
}

type groqResponse struct {
	Model   string `json:"model"`
	Choices []struct {
		FinishReason string      `json:"finish_reason"`
		Message      groqMessage `json:"message"`
	} `json:"choices"`
	Usage struct {
		PromptTokens     int `json:"prompt_tokens"`
		CompletionTokens int `json:"completion_tokens"`
	} `json:"usage"`
}

type groqError struct {
	Error struct {
		Message string `json:"message"`
		Code    string `json:"code"`
	} `json:"error"`
}

// errToolUseFailed: the model wrote a tool call Groq could not parse. Asking again usually works.
var errToolUseFailed = errors.New("groq: the model produced an invalid tool call")

// groqBusyError is a 429 from Groq; RetryAfter is how long Groq asked us to wait (0 if not given).
type groqBusyError struct{ RetryAfter time.Duration }

func (e *groqBusyError) Error() string { return "groq: rate limit reached" }
func (e *groqBusyError) Unwrap() error { return ErrBusy }

func (b *groqBackend) reply(ctx context.Context, system string, history []Message, turn *turnState) (string, error) {
	messages := []groqMessage{{Role: "system", Content: strPtr(system)}}
	for _, m := range history {
		messages = append(messages, groqMessage{Role: m.Role, Content: strPtr(m.Content)})
	}

	retriedToolCall, waitedForLimit := false, false
	for round := 0; round <= maxToolRounds; round++ {
		toolChoice := "auto"
		if round == maxToolRounds {
			toolChoice = "none" // last round: answer with what has been found so far
		}
		resp, err := b.complete(ctx, messages, toolChoice)
		if errors.Is(err, errToolUseFailed) && !retriedToolCall {
			retriedToolCall = true
			round--
			continue
		}
		var busy *groqBusyError
		if errors.As(err, &busy) && !waitedForLimit && busy.RetryAfter > 0 && busy.RetryAfter <= groqMaxRetryWait {
			waitedForLimit = true
			select {
			case <-time.After(busy.RetryAfter):
			case <-ctx.Done():
				return "", ErrBusy
			}
			round--
			continue
		}
		if err != nil {
			return "", err
		}
		if len(resp.Choices) == 0 {
			return fallbackReply, nil
		}
		choice := resp.Choices[0]
		logger.Log.Infow("chatbot reply",
			"provider", ProviderGroq, "model", resp.Model, "finish_reason", choice.FinishReason, "round", round,
			"input_tokens", resp.Usage.PromptTokens, "output_tokens", resp.Usage.CompletionTokens)

		if len(choice.Message.ToolCalls) == 0 {
			if choice.Message.Content != nil && strings.TrimSpace(*choice.Message.Content) != "" {
				return strings.TrimSpace(*choice.Message.Content), nil
			}
			return fallbackReply, nil
		}

		// Keep only what the API needs to see again: the calls, not the model's reasoning.
		messages = append(messages, groqMessage{Role: "assistant", Content: choice.Message.Content, ToolCalls: choice.Message.ToolCalls})
		for _, call := range choice.Message.ToolCalls {
			out, toolErr := b.tools.run(ctx, turn, call.Function.Name, []byte(call.Function.Arguments))
			if toolErr != nil {
				out = "Error: " + toolErr.Error()
			}
			messages = append(messages, groqMessage{Role: "tool", ToolCallID: call.ID, Content: strPtr(out)})
		}
	}
	return fallbackReply, nil
}

func (b *groqBackend) complete(ctx context.Context, messages []groqMessage, toolChoice string) (*groqResponse, error) {
	specs := toolSpecs()
	tools := make([]any, 0, len(specs))
	for _, t := range specs {
		tools = append(tools, map[string]any{
			"type": "function",
			"function": map[string]any{
				"name":        t.Name,
				"description": t.Description,
				"parameters":  t.schema(),
			},
		})
	}
	req := groqRequest{
		Model:               b.model,
		Messages:            messages,
		Tools:               tools,
		ToolChoice:          toolChoice,
		MaxCompletionTokens: groqMaxTokens,
	}
	switch {
	case strings.Contains(b.model, "gpt-oss"):
		// Short customer answers don't need deep reasoning; low keeps replies quick.
		req.ReasoningEffort = "low"
	case strings.Contains(b.model, "qwen"):
		// Qwen writes its reasoning into the reply unless it is hidden.
		req.ReasoningFormat = "hidden"
	}

	body, err := json.Marshal(req)
	if err != nil {
		return nil, err
	}
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, b.baseURL+"/chat/completions", bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	httpReq.Header.Set("Authorization", "Bearer "+b.apiKey)
	httpReq.Header.Set("Content-Type", "application/json")

	httpResp, err := b.http.Do(httpReq)
	if err != nil {
		return nil, fmt.Errorf("groq: %w", err)
	}
	defer httpResp.Body.Close()
	respBody, err := io.ReadAll(io.LimitReader(httpResp.Body, 2<<20))
	if err != nil {
		return nil, fmt.Errorf("groq: reading response: %w", err)
	}

	if httpResp.StatusCode != http.StatusOK {
		var apiErr groqError
		_ = json.Unmarshal(respBody, &apiErr)
		// Log the status and Groq's error code only; the message can quote the conversation.
		logger.Log.Errorw("chatbot: Groq API error", "status", httpResp.StatusCode, "code", apiErr.Error.Code)
		switch {
		case httpResp.StatusCode == http.StatusTooManyRequests:
			return nil, &groqBusyError{RetryAfter: parseRetryAfter(httpResp.Header.Get("Retry-After"))}
		case apiErr.Error.Code == "tool_use_failed":
			return nil, errToolUseFailed
		default:
			return nil, fmt.Errorf("groq: status %d (%s)", httpResp.StatusCode, apiErr.Error.Code)
		}
	}

	var resp groqResponse
	if err := json.Unmarshal(respBody, &resp); err != nil {
		return nil, fmt.Errorf("groq: decoding response: %w", err)
	}
	return &resp, nil
}

// parseRetryAfter reads a Retry-After header given in seconds, such as "7" or "7.5".
func parseRetryAfter(v string) time.Duration {
	secs, err := strconv.ParseFloat(strings.TrimSpace(v), 64)
	if err != nil || secs <= 0 {
		return 0
	}
	return time.Duration(secs * float64(time.Second))
}

func strPtr(s string) *string { return &s }
