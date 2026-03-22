import process from "node:process";
import { Telegraf } from "telegraf";
import { WorkerPool } from "./worker-pool.js";

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env var: ${name}`);
  return value;
}

const token = required("TELEGRAM_BOT_TOKEN");
const baseUrl = required("OPENCODE_BASE_URL");
const password = process.env.OPENCODE_SERVER_PASSWORD || "";
const username = process.env.OPENCODE_SERVER_USERNAME || "opencode";
const model = process.env.OPENCODE_MODEL || undefined;
const logTelegramIO = /^(1|true|yes|on)$/i.test(process.env.LOG_TELEGRAM_IO || "");

const workerCountRaw = Number.parseInt(process.env.WORKER_COUNT || "4", 10);
const workerCount = Number.isNaN(workerCountRaw) ? 4 : workerCountRaw;

const allowedChatIds = new Set(
  (process.env.ALLOWED_CHAT_IDS || "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean),
);

const bot = new Telegraf(token);
const sessions = new Map();

const pool = new WorkerPool({
  size: workerCount,
  workerData: {
    baseUrl,
    username,
    password,
    model,
  },
});

function isAllowed(chatId) {
  if (allowedChatIds.size === 0) return true;
  return allowedChatIds.has(String(chatId));
}

function compact(text) {
  return String(text).replace(/\s+/g, " ").trim().slice(0, 600);
}

function logIncoming(ctx, text) {
  if (!logTelegramIO) return;
  console.log(`[telegram:in] chat=${ctx.chat.id} user=${ctx.from?.id || "unknown"} text="${compact(text)}"`);
}

function logOutgoing(ctx, text) {
  if (!logTelegramIO) return;
  console.log(`[telegram:out] chat=${ctx.chat.id} text="${compact(text)}"`);
}

async function replyWithLog(ctx, text) {
  logOutgoing(ctx, text);
  await ctx.reply(text);
}

async function handlePrompt(ctx, text) {
  const chatId = ctx.chat.id;

  if (!isAllowed(chatId)) {
    await replyWithLog(ctx, "Unauthorized chat. Add this chat ID to ALLOWED_CHAT_IDS.");
    return;
  }

  await ctx.sendChatAction("typing");

  const currentSessionId = sessions.get(chatId);

  try {
    const { sessionId, output } = await pool.run({
      type: "prompt",
      sessionId: currentSessionId,
      text,
    });

    sessions.set(chatId, sessionId);
    await replyWithLog(ctx, output || "(No text response from OpenCode)");
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await replyWithLog(ctx, `Error: ${message}`);
  }
}

bot.start(async (ctx) => {
  await replyWithLog(
    ctx,
    [
      "OpenCode Telegram bot is online.",
      "Use /new to start a fresh OpenCode session for this chat.",
      "Then send any prompt to create or update your project.",
    ].join("\n"),
  );
});

bot.command("new", async (ctx) => {
  sessions.delete(ctx.chat.id);
  await replyWithLog(ctx, "Started a new session for this chat.");
});

bot.command("status", async (ctx) => {
  const sessionId = sessions.get(ctx.chat.id);
  await replyWithLog(ctx, sessionId ? `Session: ${sessionId}` : "No session yet for this chat.");
});

bot.on("text", async (ctx) => {
  const text = ctx.message.text.trim();
  if (!text) return;
  logIncoming(ctx, text);
  await handlePrompt(ctx, text);
});

bot.catch(async (err, ctx) => {
  const message = err instanceof Error ? err.message : String(err);
  if (ctx) await replyWithLog(ctx, `Unhandled error: ${message}`);
});

const shutdown = async (signal) => {
  console.log(`Received ${signal}, shutting down...`);
  bot.stop(signal);
  await pool.close();
  process.exit(0);
};

process.once("SIGINT", () => shutdown("SIGINT"));
process.once("SIGTERM", () => shutdown("SIGTERM"));

try {
  await bot.launch();
  console.log(`Telegram bot started with ${workerCount} worker threads.`);
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  if (message.includes("401") || message.toLowerCase().includes("unauthorized")) {
    console.error(
      "Telegram auth failed (401). Verify TELEGRAM_BOT_TOKEN in .env, regenerate via @BotFather if needed, then restart.",
    );
  } else {
    console.error(`Failed to launch bot: ${message}`);
  }
  process.exit(1);
}
