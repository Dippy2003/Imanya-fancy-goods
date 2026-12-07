package chatbot

import (
	"context"
	"errors"
	"net/http"
	"time"

	"distribution-management/internal/platform/logger"
	"distribution-management/internal/platform/response"

	"github.com/gin-gonic/gin"
)

// answerTimeout bounds one answer, tool calls included. The server's default write timeout
// (15s) is extended for this route only.
const answerTimeout = 50 * time.Second

type Handler struct {
	service *Service // nil when the chatbot is switched off
}

func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

type chatRequest struct {
	Messages []Message `json:"messages" binding:"required,min=1,max=40"`
	// "si" when the customer chose Sinhala in the chat window.
	Language string `json:"language" binding:"omitempty,oneof=en si"`
}

// Status tells the storefront whether to show the assistant.
func (h *Handler) Status(c *gin.Context) {
	response.Success(c, http.StatusOK, gin.H{"enabled": h.service.Enabled()})
}

// Chat answers the customer's latest message.
func (h *Handler) Chat(c *gin.Context) {
	if !h.service.Enabled() {
		response.Error(c, http.StatusServiceUnavailable, "CHATBOT_DISABLED", "The shop assistant is not available right now.")
		return
	}

	var req chatRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.BadRequest(c, "Please send your question again.")
		return
	}

	if err := http.NewResponseController(c.Writer).SetWriteDeadline(time.Now().Add(answerTimeout + 5*time.Second)); err != nil {
		logger.Log.Warnf("chatbot: could not extend write deadline: %v", err)
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), answerTimeout)
	defer cancel()

	answer, err := h.service.Reply(ctx, req.Messages, req.Language)
	if err != nil {
		if errors.Is(err, ErrBadConversation) {
			response.BadRequest(c, "Please send your question again. Messages can be up to 1,500 characters.")
			return
		}
		if errors.Is(err, ErrBusy) {
			response.Error(c, http.StatusServiceUnavailable, "CHATBOT_BUSY", "The shop assistant is busy. Please try again in a minute, or message us on WhatsApp.")
			return
		}
		// Never log the conversation itself: it can contain order numbers and phone numbers.
		logger.Log.Errorw("chatbot: reply failed", "error", err.Error())
		response.Error(c, http.StatusBadGateway, "CHATBOT_ERROR", "The shop assistant could not answer right now. Please try again, or message us on WhatsApp.")
		return
	}

	response.Success(c, http.StatusOK, answer)
}
