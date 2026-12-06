// Tests of the demo AI router against a stand-in for the provider, with no real key.
// Run from the repository root: node --test "tests/*.test.mjs"
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { once } from "node:events";

const SITE = "https://belanja-production.up.railway.app";
const seen = [];
const provider = createServer(async (request, response) => {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
  }
  seen.push({headers: request.headers, body: JSON.parse(body), path: request.url});
  response.writeHead(200, {"Content-Type": "text/event-stream"});
  response.write('data: {"choices":[{"delta":{"content":"Halo"}}],"model":"claude-test"}\n\n');
  response.end("data: [DONE]\n\n");
});
provider.listen(0, "127.0.0.1");
await once(provider, "listening");
const ROUTER_PORT = 18000 + Math.floor(Math.random() * 1000);
const router = spawn(process.execPath, ["router/server.mjs"], {
  env: {
    ...process.env,
    PORT: String(ROUTER_PORT),
    ANTHROPIC_API_KEY: "sk-ant-server-secret",
    ALLOWED_ORIGINS: `${SITE},http://127.0.0.1:8080`,
    UPSTREAM: `http://127.0.0.1:${provider.address().port}/v1`,
    DEMO_MODEL: "claude-haiku-5-5",
    MAX_TOKENS: "900",
    PER_IP_DAILY_LIMIT: "3",
    MAX_BODY_BYTES: "2000",
  },
  stdio: ["ignore", "pipe", "inherit"],
});
await once(router.stdout, "data");
const BASE = `http://127.0.0.1:${ROUTER_PORT}`;
test.after(() => {
  router.kill();
  provider.close();
});

/**
 * Post a chat call to the router as a browser would.
 *
 * :param headers: Extra headers.
 * :param body: The request body.
 * :return: The response.
 */
function post(headers, body = {model: "alibaba/qwen3.8-flash", messages: [{role: "user", content: "hai"}], stream: true}) {
  return fetch(`${BASE}/v1/chat/completions`, {method: "POST", headers: {"Content-Type": "application/json", ...headers}, body: JSON.stringify(body)});
}

test("preflight from a Pasar Agen site is allowed", async () => {
  const response = await fetch(`${BASE}/v1/chat/completions`, {method: "OPTIONS", headers: {Origin: SITE, "Access-Control-Request-Method": "POST"}});
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("access-control-allow-origin"), SITE);
});

test("other origins and calls without an origin are refused", async () => {
  assert.equal((await post({Origin: "https://evil.example"})).status, 403);
  assert.equal((await post({})).status, 403);
});

test("the router adds its own key, model and max_tokens, and drops the browser's key", async () => {
  const response = await post({Origin: SITE, Authorization: "Bearer sk-ant-visitor", "X-Forwarded-For": "1.1.1.1"},
    {model: "anything", messages: [{role: "user", content: "hai"}], stream: true, max_tokens: 99999, tools: [{type: "function", function: {name: "x", parameters: {type: "object"}}}]});
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("access-control-allow-origin"), SITE);
  assert.match(await response.text(), /Halo/);
  const call = seen.at(-1);
  assert.equal(call.path, "/v1/chat/completions");
  assert.equal(call.headers.authorization, "Bearer sk-ant-server-secret");
  assert.equal(call.body.model, "claude-haiku-5-5");
  assert.equal(call.body.max_tokens, 900);
  assert.equal(call.body.stream, true);
  assert.equal(call.body.tools.length, 1);
  assert.equal(call.body.tool_choice, "auto");
});

test("a visitor's daily allowance runs out with a plain-text 429 the chat can show", async () => {
  const ip = {Origin: SITE, "X-Forwarded-For": "2.2.2.2"};
  for (let i = 0; i < 3; i += 1) {
    assert.equal((await post(ip)).status, 200);
  }
  const refused = await post(ip);
  assert.equal(refused.status, 429);
  assert.match(refused.headers.get("content-type"), /text\/plain/);
  assert.equal(refused.headers.get("access-control-allow-origin"), SITE);
  assert.match(await refused.text(), /add your own key/);
  assert.equal((await post({Origin: SITE, "X-Forwarded-For": "3.3.3.3"})).status, 200);
});

test("oversized requests are refused before reaching the provider", async () => {
  const before = seen.length;
  const big = {messages: [{role: "user", content: "x".repeat(5000)}], stream: true};
  const response = await post({Origin: SITE, "X-Forwarded-For": "4.4.4.4"}, big);
  assert.equal(response.status, 413);
  assert.equal(seen.length, before);
});
