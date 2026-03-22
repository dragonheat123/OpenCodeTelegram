# OpenCode Telegram Bot (Dokploy-ready)

Node.js Telegram bot that forwards prompts to an `opencode serve` server over HTTP.

## Features

- Telegram to OpenCode session bridge
- Per-chat session memory (`/new` resets)
- Worker-thread pool for concurrent processing
- Docker and Docker Compose setup for Dokploy

## Configure

```bash
cp .env.example .env
```

Set required values:

- `TELEGRAM_BOT_TOKEN`
- `OPENCODE_BASE_URL`

Optional (required only when OpenCode basic auth is enabled):

- `OPENCODE_SERVER_PASSWORD`

Recommended:

- `ALLOWED_CHAT_IDS`
- `WORKER_COUNT`
- `LOG_TELEGRAM_IO=true` to print incoming/outgoing Telegram text in terminal

## Local run

```bash
npm install
npm run dev
```

## Docker run

```bash
docker compose up --build -d
```

## OpenShell wrapper

Sync this project into `~/Documents/AgentOutput` and launch OpenShell:

```bash
npm run openshell:wrap
```

If you only want the workspace sync (no launch):

```bash
npm run openshell:sync
```

By default this maps to:

- Host: `~/Documents/AgentOutput/OpenCode-Telegram`
- Sandbox workspace: `/sandbox` (trust this path when prompted)

Override output location with:

```bash
OPENSHELL_OUTPUT_ROOT=~/Documents/AgentOutput npm run openshell:wrap
```

## Dokploy deploy

1. Push this repo to GitHub.
2. Create app in Dokploy from the repo.
3. Choose Docker Compose deployment.
4. Add env vars from `.env.example`.
5. Deploy.

## Security notes

- Keep OpenCode API private.
- Use `ALLOWED_CHAT_IDS` to restrict bot usage.
- If using external OpenCode server, remove `opencode` service and set `OPENCODE_BASE_URL` accordingly.
