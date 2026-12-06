// Serves one built site for hosting such as Railway: the folder sites/$SITE on $PORT,
// with the headers from that site's _headers file (CORS on the public agent files, the
// sandbox worker's policy). Each site runs as its own service, so each has its own origin.
//
//   SITE=belanja PORT=8080 node server.mjs
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SITE = process.env.SITE || "";
const PORT = Number(process.env.PORT || 8080);
const FOLDER = path.join(ROOT, "sites", SITE);
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

/**
 * Read the site's _headers file into a map from URL path to headers.
 *
 * :return: A Map of path to {header: value}.
 */
async function readHeaders() {
  const rules = new Map();
  let text = "";
  try {
    text = await readFile(path.join(FOLDER, "_headers"), "utf8");
  } catch {
    return rules;
  }
  let current = null;
  for (const line of text.split("\n")) {
    if (!line.trim()) {
      continue;
    }
    if (!/^\s/.test(line)) {
      current = {};
      rules.set(line.trim(), current);
    } else if (current) {
      const at = line.indexOf(":");
      current[line.slice(0, at).trim()] = line.slice(at + 1).trim();
    }
  }
  return rules;
}

if (!/^[a-z0-9_-]+$/.test(SITE)) {
  console.error("Set SITE to a folder name under sites/, such as belanja.");
  process.exit(1);
}
await stat(path.join(FOLDER, "index.html"));
const RULES = await readHeaders();

const server = createServer(async (request, response) => {
  let urlPath = "/";
  try {
    urlPath = decodeURIComponent(new URL(request.url, "http://site").pathname);
  } catch {
    response.writeHead(400).end("Bad request");
    return;
  }
  if (urlPath.endsWith("/")) {
    urlPath += "index.html";
  }
  const file = path.join(FOLDER, urlPath);
  if (!file.startsWith(FOLDER + path.sep) || path.basename(file).startsWith("_") || file.endsWith(".hocon")) {
    response.writeHead(404, {"Content-Type": "text/plain; charset=utf-8"}).end("Tidak ditemukan");
    return;
  }
  try {
    if (!(await stat(file)).isFile()) {
      throw new Error("not a file");
    }
    const body = await readFile(file);
    response.writeHead(200, {
      "Content-Type": TYPES[path.extname(file)] || "application/octet-stream",
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      ...(RULES.get(urlPath) || {}),
    });
    response.end(request.method === "HEAD" ? undefined : body);
  } catch {
    response.writeHead(404, {"Content-Type": "text/plain; charset=utf-8"}).end("Tidak ditemukan");
  }
});
server.listen(PORT, "0.0.0.0", () => console.log(`Situs ${SITE} di port ${PORT}`));
