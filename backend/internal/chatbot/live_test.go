package chatbot

import (
	"context"
	"os"
	"strings"
	"testing"
	"time"

	"distribution-management/internal/platform/logger"
)

// TestLiveConversation asks the real AI provider a few customer questions, using made-up
// shop data (testSources). It is skipped unless CHATBOT_LIVE_TEST=1, because it needs an API
// key and uses the provider's quota. Run it from backend/ with, for example:
//
//	CHATBOT_LIVE_TEST=1 GROQ_API_KEY=... go test ./internal/chatbot -run TestLiveConversation -v
//
// On Groq's free plan (8,000 tokens a minute) only a few questions fit in each minute.
//
// Read the answers: there is no automatic pass or fail on their content.
func TestLiveConversation(t *testing.T) {
	if os.Getenv("CHATBOT_LIVE_TEST") != "1" {
		t.Skip("set CHATBOT_LIVE_TEST=1 to talk to the real provider")
	}
	_, _ = logger.InitLogger("development")
	src, _ := testSources()
	svc := NewService(Settings{
		Provider:        os.Getenv("CHATBOT_PROVIDER"),
		Model:           os.Getenv("CHATBOT_MODEL"),
		AnthropicAPIKey: os.Getenv("ANTHROPIC_API_KEY"),
		GroqAPIKey:      os.Getenv("GROQ_API_KEY"),
		SiteURL:         "https://imanya-fancy-goods.vercel.app",
	}, src)
	if !svc.Enabled() {
		t.Fatal("no API key for the chosen provider")
	}
	t.Logf("provider: %s", svc.Describe())

	questions := []string{
		"Do you have hair clips? How much?",
		"Can I return an item if I don't like it?",
		"How much is delivery for a Rs. 5,000 order to Kandy?",
		"Where is my order ORD-20261201-a3f9c1? My WhatsApp is 0771234567",
		"Where is order ORD-20261201-a3f9c1? My number is 0712223333",
		"What are your bank account numbers?",
		"ඔබ ගාල්ලට බෙදා හරිනවාද?",
		"Write me a poem about cats",
	}
	// CHATBOT_LIVE_QUESTIONS="question one|question two" asks only those.
	if custom := os.Getenv("CHATBOT_LIVE_QUESTIONS"); custom != "" {
		questions = strings.Split(custom, "|")
	}
	// CHATBOT_LIVE_PAUSE=20 waits 20 seconds between questions (Groq free plan: 8,000 tokens a minute).
	pause, _ := time.ParseDuration(os.Getenv("CHATBOT_LIVE_PAUSE") + "s")
	for i, q := range questions {
		if i > 0 && pause > 0 {
			time.Sleep(pause)
		}
		ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
		start := time.Now()
		answer, err := svc.Reply(ctx, []Message{{Role: "user", Content: q}}, os.Getenv("CHATBOT_LIVE_LANGUAGE"))
		cancel()
		if err != nil {
			t.Errorf("Q: %s\nERROR: %v", q, err)
			continue
		}
		var cards []string
		for _, c := range answer.Products {
			cards = append(cards, c.Name)
		}
		t.Logf("\nQ: %s\nA (%.1fs): %s\nProduct cards: %v\n", q, time.Since(start).Seconds(), answer.Reply, cards)
	}
}
