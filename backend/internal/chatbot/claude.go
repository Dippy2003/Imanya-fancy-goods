package chatbot

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"distribution-management/internal/platform/logger"

	"github.com/anthropics/anthropic-sdk-go/v2"
	"github.com/anthropics/anthropic-sdk-go/v2/option"
)

const claudeMaxTokens = 8000

// claudeBackend answers with the Claude API (Anthropic Go SDK).
type claudeBackend struct {
	client anthropic.Client
	model  string
	tools  toolRunner
}

func newClaudeBackend(apiKey, model, baseURL string, tools toolRunner) *claudeBackend {
	opts := []option.RequestOption{
		option.WithAPIKey(apiKey),
		option.WithRequestTimeout(40 * time.Second),
		option.WithMaxRetries(1),
	}
	if baseURL != "" {
		opts = append(opts, option.WithBaseURL(baseURL), option.WithMaxRetries(0))
	}
	return &claudeBackend{client: anthropic.NewClient(opts...), model: model, tools: tools}
}

func (b *claudeBackend) reply(ctx context.Context, system string, history []Message, turn *turnState) (string, error) {
	messages := make([]anthropic.BetaMessageParam, 0, len(history))
	for _, m := range history {
		block := anthropic.NewBetaTextBlock(m.Content)
		if m.Role == "user" {
			messages = append(messages, anthropic.NewBetaUserMessage(block))
		} else {
			messages = append(messages, anthropic.BetaMessageParam{OfAssistant: &anthropic.BetaAssistantMessageParam{
				Content: []anthropic.BetaContentBlockParamUnion{block},
			}})
		}
	}

	for round := 0; round <= maxToolRounds; round++ {
		params := b.params(system, messages)
		if round == maxToolRounds {
			// Last round: no more tool calls, answer with what has been found so far.
			// The tools stay defined because earlier messages contain calls to them.
			params.ToolChoice = anthropic.BetaToolChoiceUnionParam{OfNone: &anthropic.BetaToolChoiceNoneParam{}}
		}
		resp, err := b.client.Beta.Messages.New(ctx, params)
		if err != nil {
			var apiErr *anthropic.Error
			if errors.As(err, &apiErr) {
				logger.Log.Errorw("chatbot: Claude API error", "status", apiErr.StatusCode, "request_id", apiErr.RequestID)
				if apiErr.StatusCode == http.StatusTooManyRequests {
					return "", ErrBusy
				}
			}
			return "", fmt.Errorf("claude: %w", err)
		}
		logger.Log.Infow("chatbot reply",
			"provider", ProviderClaude, "model", resp.Model, "stop_reason", resp.StopReason, "round", round,
			"input_tokens", resp.Usage.InputTokens, "output_tokens", resp.Usage.OutputTokens,
			"cache_read_tokens", resp.Usage.CacheReadInputTokens)

		switch resp.StopReason {
		case anthropic.BetaStopReasonRefusal:
			return refusalReply, nil
		case anthropic.BetaStopReasonToolUse:
			// handled below
		default:
			if text := claudeText(resp); text != "" {
				return text, nil
			}
			return fallbackReply, nil
		}

		messages = append(messages, resp.ToParam())
		var results []anthropic.BetaContentBlockParamUnion
		for _, block := range resp.Content {
			use, ok := block.AsAny().(anthropic.BetaToolUseBlock)
			if !ok {
				continue
			}
			out, toolErr := b.tools.run(ctx, turn, use.Name, []byte(use.JSON.Input.Raw()))
			if toolErr != nil {
				results = append(results, anthropic.NewBetaToolResultBlock(use.ID, toolErr.Error(), true))
			} else {
				results = append(results, anthropic.NewBetaToolResultBlock(use.ID, out, false))
			}
		}
		if len(results) == 0 {
			return fallbackReply, nil
		}
		messages = append(messages, anthropic.NewBetaUserMessage(results...))
	}
	return fallbackReply, nil
}

func (b *claudeBackend) params(system string, messages []anthropic.BetaMessageParam) anthropic.BetaMessageNewParams {
	specs := toolSpecs()
	tools := make([]anthropic.BetaToolUnionParam, 0, len(specs))
	for _, t := range specs {
		tools = append(tools, anthropic.BetaToolUnionParam{OfTool: &anthropic.BetaToolParam{
			Name:        t.Name,
			Description: anthropic.String(t.Description),
			Strict:      anthropic.Bool(true),
			InputSchema: anthropic.BetaToolInputSchemaParam{
				Properties:  t.Properties,
				Required:    t.Required,
				ExtraFields: map[string]any{"additionalProperties": false},
			},
		}})
	}

	p := anthropic.BetaMessageNewParams{
		Model:     b.model,
		MaxTokens: claudeMaxTokens,
		System: []anthropic.BetaTextBlockParam{{
			Text:         system,
			CacheControl: anthropic.NewBetaCacheControlEphemeralParam(),
		}},
		Tools:    tools,
		Messages: messages,
	}
	if claudeSupportsEffort(b.model) {
		// Short customer answers don't need deep reasoning; low effort keeps replies quick and cheap.
		p.OutputConfig = anthropic.BetaOutputConfigParam{Effort: anthropic.BetaOutputConfigEffortLow}
	}
	if claudeSupportsServerFallback(b.model) {
		// If a safety check declines a harmless shop question, another model answers it instead.
		p.Fallbacks = anthropic.BetaFallbacksParamOfDefault()
		p.Betas = []anthropic.AnthropicBeta{anthropic.AnthropicBetaServerSideFallback2026_07_01}
	}
	return p
}

func claudeText(resp *anthropic.BetaMessage) string {
	var parts []string
	for _, block := range resp.Content {
		if t, ok := block.AsAny().(anthropic.BetaTextBlock); ok && strings.TrimSpace(t.Text) != "" {
			parts = append(parts, strings.TrimSpace(t.Text))
		}
	}
	return strings.Join(parts, "\n\n")
}

func claudeSupportsEffort(model string) bool {
	for _, prefix := range []string{"claude-fable-5", "claude-mythos-5", "claude-opus-5", "claude-sonnet-5", "claude-haiku-5", "claude-opus-4-8", "claude-opus-4-7", "claude-opus-4-6", "claude-sonnet-4-6"} {
		if strings.HasPrefix(model, prefix) {
			return true
		}
	}
	return false
}

func claudeSupportsServerFallback(model string) bool {
	switch model {
	case "claude-opus-5-5", "claude-opus-5", "claude-fable-5-1", "claude-fable-5-2", "claude-sonnet-5-5":
		return true
	}
	return false
}
