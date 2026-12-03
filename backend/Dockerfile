# Backend API image (used by Render). Build from the backend folder:
#   docker build -t imanya-api ./backend
FROM golang:1.27-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/api ./cmd/api

FROM alpine:3.22
RUN apk add --no-cache ca-certificates tzdata && adduser -D -H app
WORKDIR /app
COPY --from=build /out/api ./api
COPY migrations ./migrations
RUN mkdir -p uploads && chown app uploads
USER app
ENV SERVER_ENV=production GIN_MODE=release
EXPOSE 8080
CMD ["./api"]
