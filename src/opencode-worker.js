import { parentPort, workerData } from "node:worker_threads";

const config = {
  baseUrl: workerData.baseUrl.replace(/\/$/, ""),
  username: workerData.username,
  password: workerData.password || "",
  model: workerData.model,
};

const authHeader = config.password
  ? `Basic ${Buffer.from(`${config.username}:${config.password}`).toString("base64")}`
  : null;

async function request(path, { method = "GET", body } = {}) {
  const headers = {
    "Content-Type": "application/json",
  };
  if (authHeader) {
    headers.Authorization = authHeader;
  }

  const res = await fetch(`${config.baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    const message = await res.text();
    throw new Error(`OpenCode ${method} ${path} failed (${res.status}): ${message}`);
  }

  const contentType = res.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    return null;
  }

  return res.json();
}

async function ensureSession(sessionId) {
  if (sessionId) return sessionId;

  const created = await request("/session", {
    method: "POST",
    body: { title: "Telegram Chat" },
  });

  return created?.id;
}

function extractTextFromParts(parts = []) {
  const text = parts
    .filter((part) => part?.type === "text" && typeof part?.text === "string")
    .map((part) => part.text)
    .join("\n")
    .trim();

  if (text) return text;
  return JSON.stringify(parts).slice(0, 3500);
}

async function sendPrompt({ sessionId, text }) {
  const actualSessionId = await ensureSession(sessionId);

  const body = {
    parts: [{ type: "text", text }],
  };

  if (config.model) body.model = config.model;

  const response = await request(`/session/${actualSessionId}/message`, {
    method: "POST",
    body,
  });

  const output = extractTextFromParts(response?.parts || []);
  return { sessionId: actualSessionId, output };
}

parentPort.on("message", async (message) => {
  const { id, payload } = message;

  try {
    if (payload.type !== "prompt") {
      throw new Error(`Unsupported task type: ${payload.type}`);
    }

    const result = await sendPrompt(payload);
    parentPort.postMessage({ id, ok: true, result });
  } catch (err) {
    parentPort.postMessage({
      id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
});
