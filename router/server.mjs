// The demo AI router: a publisher-funded model endpoint, so judges and first-time
// visitors can use the Pasar Agen sites without a key of their own (spec section 4,
// "Default inference"). The sites stay static; this is a separate service that holds the
// publisher's Anthropic key as a server secret and forwards OpenAI-format chat calls to
// Anthropic's OpenAI-compatible endpoint.
//
// It follows the agentify-website skill's rules for a publisher-funded proxy:
// - never forwards an Authorization header from the browser; adds the key itself;
// - answers CORS preflight, and sends CORS headers on errors too;
// - only serves the Pasar Agen origins listed in ALLOWED_ORIGINS;
// - forces its own model and max_tokens, and caps the request size;
// - limits calls per visitor (IP) and per day, and answers 429 text/plain when used up.
// It keeps counts in memory, so a restart resets them: also set a spending limit on the
// Anthropic key itself.
//
// Environment:
//   ANTHROPIC_API_KEY     required; the publisher's key (set it in the host's secrets)
//   ALLOWED_ORIGINS       comma-separated site origins allowed to call
//   DEMO_MODEL            default claude-haiku-5-5
//   MAX_TOKENS            default 1500
//   PER_IP_DAILY_LIMIT    model calls per visitor per day, default 150
//   DAILY_LIMIT           model calls per day for everyone, default 1500
//   MAX_BODY_BYTES        default 400000
//   UPSTREAM              default https://api.anthropic.com/v1
//   PORT                  default 8080
import { createServer } from "node:http";

const CONFIG = {
  key: process.env.ANTHROPIC_API_KEY || "",
  origins: new Set(String(process.env.ALLOWED_ORIGINS || "").split(",").map((o) => o.trim()).filter(Boolean)),
  model: process.env.DEMO_MODEL || "claude-haiku-5-5",
  maxTokens: Number(process.env.MAX_TOKENS || 1500),
  perIp: Number(process.env.PER_IP_DAILY_LIMIT || 150),
  daily: Number(process.env.DAILY_LIMIT || 1500),
  maxBody: Number(process.env.MAX_BODY_BYTES || 400000),
  upstream: (process.env.UPSTREAM || "https://api.anthropic.com/v1").replace(/\/$/, ""),
  port: Number(process.env.PORT || 8080),
};

const MESSAGES = {
  visitor: "This demo's free allowance for you is used up for today. To keep going, add your own key in ⚙ AI model settings. / Jatah gratis demo untuk Anda hari ini sudah habis. Tambahkan kunci Anda sendiri di ⚙ Pengaturan model AI.",
  daily: "Today's free demo allowance on Pasar Agen is used up. To keep going, add your own key in ⚙ AI model settings. / Jatah demo gratis Pasar Agen hari ini sudah habis. Tambahkan kunci Anda sendiri di ⚙ Pengaturan model AI.",
  notReady: "The free demo AI is not set up yet. Add your own key in ⚙ AI model settings. / AI demo gratis belum disiapkan. Tambahkan kunci Anda sendiri di ⚙ Pengaturan model AI.",
  tooLarge: "This request is too large for the free demo. Start a new chat, or add your own key in ⚙ AI model settings.",
  upstream: "The demo AI could not answer right now. Try again in a moment, or add your own key in ⚙ AI model settings.",
};

/**
 * Daily call counters, per visitor and in total, reset at midnight WIB.
 */
class Allowance {
  /**
   * Start with empty counters for today.
   */
  constructor() {
    this.day = Allowance.today();
    this.total = 0;
    this.perIp = new Map();
  }

  /**
   * Give today's date in WIB, the sites' time zone.
   *
   * :return: The date as YYYY-MM-DD.
   */
  static today() {
    return new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
  }

  /**
   * Count one call for a visitor, unless a limit is reached.
   *
   * :param ip: The visitor's address.
   * :return: null when allowed, or the message for the limit reached.
   */
  take(ip) {
    const day = Allowance.today();
    if (day !== this.day) {
      this.day = day;
      this.total = 0;
      this.perIp.clear();
    }
    if (this.total >= CONFIG.daily) {
      return MESSAGES.daily;
    }
    const used = this.perIp.get(ip) || 0;
    if (used >= CONFIG.perIp) {
      return MESSAGES.visitor;
    }
    this.perIp.set(ip, used + 1);
    this.total += 1;
    return null;
  }
}

const allowance = new Allowance();

/**
 * Give the CORS headers for an allowed origin, or none.
 *
 * :param origin: The request's Origin header.
 * :return: The headers.
 */
function cors(origin) {
  if (!origin || !CONFIG.origins.has(origin)) {
    return {};
  }
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "600",
    "Vary": "Origin",
  };
}

/**
 * Reply with plain text, which the runtime shows to the visitor as written.
 *
 * :param response: The response.
 * :param status: The HTTP status.
 * :param text: The message.
 * :param headers: CORS headers.
 */
function plain(response, status, text, headers) {
  response.writeHead(status, {...headers, "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store"});
  response.end(text);
}

/**
 * Read the request body, up to the size limit.
 *
 * :param request: The request.
 * :return: The body text, or null when it is too large.
 */
async function readBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > CONFIG.maxBody) {
      return null;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

/**
 * Find the visitor's address behind the host's proxy.
 *
 * :param request: The request.
 * :return: The address.
 */
function visitorIp(request) {
  const forwarded = String(request.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return forwarded || String(request.headers["x-real-ip"] || "") || request.socket.remoteAddress || "unknown";
}

/**
 * Forward one chat call to the provider with the publisher's key, and stream its reply.
 *
 * :param request: The browser's request.
 * :param response: The response to stream into.
 * :param headers: CORS headers.
 */
async function chat(request, response, headers) {
  if (!CONFIG.key) {
    plain(response, 503, MESSAGES.notReady, headers);
    return;
  }
  const text = await readBody(request);
  if (text === null) {
    plain(response, 413, MESSAGES.tooLarge, headers);
    return;
  }
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    plain(response, 400, "Bad request.", headers);
    return;
  }
  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    plain(response, 400, "Bad request.", headers);
    return;
  }
  const refusal = allowance.take(visitorIp(request));
  if (refusal) {
    plain(response, 429, refusal, headers);
    return;
  }
  const forward = {
    model: CONFIG.model,
    messages: body.messages,
    stream: true,
    max_tokens: CONFIG.maxTokens,
  };
  if (Array.isArray(body.tools) && body.tools.length) {
    forward.tools = body.tools;
    forward.tool_choice = body.tool_choice || "auto";
  }
  let upstream;
  try {
    upstream = await fetch(`${CONFIG.upstream}/chat/completions`, {
      method: "POST",
      headers: {"Content-Type": "application/json", "Authorization": `Bearer ${CONFIG.key}`},
      body: JSON.stringify(forward),
    });
  } catch (error) {
    console.error("Upstream unreachable:", error.message);
    plain(response, 502, MESSAGES.upstream, headers);
    return;
  }
  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text().catch(() => "");
    console.error(`Upstream ${upstream.status}: ${detail.slice(0, 300)}`);
    plain(response, upstream.status === 429 ? 429 : 502, MESSAGES.upstream, headers);
    return;
  }
  response.writeHead(200, {
    ...headers,
    "Content-Type": upstream.headers.get("Content-Type") || "text/event-stream",
    "Cache-Control": "no-store",
    "X-Accel-Buffering": "no",
  });
  const reader = upstream.body.getReader();
  request.on("close", () => reader.cancel().catch(() => {}));
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) {
        break;
      }
      response.write(value);
    }
  } catch (error) {
    console.error("Stream interrupted:", error.message);
  }
  response.end();
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url, "http://router");
  const origin = String(request.headers.origin || "");
  const headers = cors(origin);
  if (url.pathname === "/health") {
    plain(response, 200, CONFIG.key ? "ok" : "ok (no key set)", {});
    return;
  }
  if (origin && !headers["Access-Control-Allow-Origin"]) {
    plain(response, 403, "This demo router only serves the Pasar Agen sites.", {});
    return;
  }
  if (request.method === "OPTIONS") {
    response.writeHead(204, headers).end();
    return;
  }
  if (request.method === "GET" && url.pathname === "/v1/models") {
    response.writeHead(200, {...headers, "Content-Type": "application/json"});
    response.end(JSON.stringify({object: "list", data: [{id: CONFIG.model, object: "model", owned_by: "pasar-agen-demo"}]}));
    return;
  }
  if (request.method === "POST" && url.pathname === "/v1/chat/completions") {
    if (!origin) {
      plain(response, 403, "This demo router only serves the Pasar Agen sites.", {});
      return;
    }
    await chat(request, response, headers);
    return;
  }
  plain(response, 404, "Not found.", headers);
});

server.listen(CONFIG.port, "0.0.0.0", () => {
  console.log(`Demo router on port ${CONFIG.port}, model ${CONFIG.model}, ${CONFIG.origins.size} allowed origins, key ${CONFIG.key ? "set" : "NOT set"}`);
});
