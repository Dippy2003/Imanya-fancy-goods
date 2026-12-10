// Package chatbot answers customer questions on the storefront with an AI model (Claude or a
// model on Groq). The model can read the public catalogue, membership tiers and (with the order
// number and WhatsApp number) one order. It cannot change anything.
package chatbot

import (
	"context"
	"errors"
	"strings"
	"unicode/utf8"
)

const (
	// Conversation limits: the browser keeps the conversation and sends it with every question.
	maxHistoryMessages = 12
	maxMessageRunes    = 1500
	// Tool rounds per answer, e.g. list categories -> search -> answer.
	maxToolRounds = 5

	refusalReply  = "Sorry, I can't help with that. For anything about your order or our products, message us on WhatsApp at +94 77 515 8424."
	fallbackReply = "Sorry, I couldn't finish that answer. Please try asking again, or message us on WhatsApp at +94 77 515 8424."

	ProviderClaude = "claude"
	ProviderGroq   = "groq"

	defaultClaudeModel = "claude-opus-5-5"
	defaultGroqModel   = "openai/gpt-oss-120b"
)

var (
	// ErrBadConversation means the conversation sent by the browser is not valid.
	ErrBadConversation = errors.New("the conversation is not valid")
	// ErrBusy means the AI provider's rate or usage limit was reached.
	ErrBusy = errors.New("the AI provider is busy or over its usage limit")
)

// Message is one chat message as the storefront sends it.
type Message struct {
	Role    string `json:"role"` // "user" or "assistant"
	Content string `json:"content"`
}

// Settings choose the AI provider. With Provider empty, Claude is used when its key is set,
// otherwise Groq.
type Settings struct {
	Provider        string
	Model           string // empty: the provider's default
	AnthropicAPIKey string
	GroqAPIKey      string
	SiteURL         string

	// For tests: send API requests to a fake server instead.
	ClaudeBaseURL string
	GroqBaseURL   string
}

// backend is one AI provider. history has passed validateHistory; tool calls go through
// tools.run with the given turn, which collects the products found.
type backend interface {
	reply(ctx context.Context, system string, history []Message, turn *turnState) (string, error)
}

type Service struct {
	backend  backend
	provider string
	model    string
	system   string
}

// Answer is what the storefront shows: the text and a card for each product it names.
type Answer struct {
	Reply    string        `json:"reply"`
	Products []ProductCard `json:"products"`
}

// ProductCard is a product found while answering, shown under the answer with its photo.
type ProductCard struct {
	Name             string  `json:"name"`
	Link             string  `json:"link"` // site path, e.g. /products/pearl-hair-clip
	ImageURL         string  `json:"image_url,omitempty"`
	Price            float64 `json:"price"`
	DiscountedPrice  float64 `json:"discounted_price,omitempty"`
	MinOrderQuantity int     `json:"min_order_quantity"`
	InStock          bool    `json:"in_stock"`
}

const maxProductCards = 6

// turnState collects what the tools found while answering one question.
type turnState struct {
	cards []ProductCard
	seen  map[string]bool
}

func (t *turnState) addCard(c ProductCard) {
	if t == nil {
		return
	}
	if t.seen == nil {
		t.seen = map[string]bool{}
	}
	if !t.seen[c.Link] {
		t.seen[c.Link] = true
		t.cards = append(t.cards, c)
	}
}

// cardsNamedIn returns the found products whose name appears in the answer, so the cards
// match what the answer talks about.
func (t *turnState) cardsNamedIn(text string) []ProductCard {
	out := []ProductCard{}
	lower := strings.ToLower(text)
	for _, c := range t.cards {
		if len(out) == maxProductCards {
			break
		}
		if name := strings.ToLower(strings.TrimSpace(c.Name)); name != "" && strings.Contains(lower, name) {
			out = append(out, c)
		}
	}
	return out
}

// NewService returns nil when the chosen provider has no API key: the chatbot is then off.
func NewService(s Settings, sources Sources) *Service {
	provider := strings.ToLower(strings.TrimSpace(s.Provider))
	if provider == "" {
		provider = ProviderClaude
		if strings.TrimSpace(s.AnthropicAPIKey) == "" && strings.TrimSpace(s.GroqAPIKey) != "" {
			provider = ProviderGroq
		}
	}
	siteURL := strings.TrimRight(s.SiteURL, "/")
	tools := toolRunner{sources: sources, siteURL: siteURL}
	system := systemPrompt(siteURL)

	switch provider {
	case ProviderClaude:
		if strings.TrimSpace(s.AnthropicAPIKey) == "" {
			return nil
		}
		model := orDefault(s.Model, defaultClaudeModel)
		return &Service{backend: newClaudeBackend(s.AnthropicAPIKey, model, s.ClaudeBaseURL, tools), provider: provider, model: model, system: system}
	case ProviderGroq:
		if strings.TrimSpace(s.GroqAPIKey) == "" {
			return nil
		}
		model := orDefault(s.Model, defaultGroqModel)
		return &Service{backend: newGroqBackend(s.GroqAPIKey, model, s.GroqBaseURL, tools), provider: provider, model: model, system: system}
	default:
		return nil
	}
}

// Enabled reports whether the chatbot is configured. Safe to call on a nil *Service.
func (s *Service) Enabled() bool { return s != nil }

// Describe names the provider and model, for the startup log.
func (s *Service) Describe() string {
	if s == nil {
		return "off"
	}
	return s.provider + " (" + s.model + ")"
}

// Reply answers the last user message in the conversation. language "si" means the customer
// chose Sinhala in the chat window; anything else lets the model follow the customer's language.
func (s *Service) Reply(ctx context.Context, history []Message, language string) (*Answer, error) {
	clean, err := validateHistory(history)
	if err != nil {
		return nil, err
	}
	system := s.system
	if language == "si" {
		system += sinhalaModeInstruction
	}
	turn := &turnState{}
	text, err := s.backend.reply(ctx, system, clean, turn)
	if err != nil {
		return nil, err
	}
	return &Answer{Reply: text, Products: turn.cardsNamedIn(text)}, nil
}

// toolRunner is what every backend shares: the shop data tools.
type toolRunner struct {
	sources Sources
	siteURL string
}

func (t toolRunner) run(ctx context.Context, turn *turnState, name string, rawInput []byte) (string, error) {
	return t.sources.runTool(ctx, t.siteURL, turn, name, rawInput)
}

// validateHistory checks the conversation from the browser. It keeps the latest messages,
// which must alternate, start and end with the customer, and not be blank or too long.
func validateHistory(history []Message) ([]Message, error) {
	if len(history) > maxHistoryMessages {
		history = history[len(history)-maxHistoryMessages:]
	}
	// The widget's greeting is an assistant message; the conversation starts with the customer.
	for len(history) > 0 && history[0].Role == "assistant" {
		history = history[1:]
	}
	if len(history) == 0 || history[len(history)-1].Role != "user" {
		return nil, ErrBadConversation
	}

	out := make([]Message, 0, len(history))
	for i, m := range history {
		text := strings.TrimSpace(m.Content)
		if text == "" || utf8.RuneCountInString(text) > maxMessageRunes {
			return nil, ErrBadConversation
		}
		wantRole := "user"
		if i%2 == 1 {
			wantRole = "assistant"
		}
		if m.Role != wantRole {
			return nil, ErrBadConversation
		}
		out = append(out, Message{Role: m.Role, Content: text})
	}
	return out, nil
}

func orDefault(v, def string) string {
	if v = strings.TrimSpace(v); v != "" {
		return v
	}
	return def
}
