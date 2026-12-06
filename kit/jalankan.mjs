// Serves every built site on its local origin from pasar.config.json, with the same
// headers as production: each site's _headers file (CORS on the public agent files and
// the index's registry.json, and the sandbox worker's policy). Binds to 127.0.0.1 only.
//
// Usage (from the repository root, after `node kit/bangun.mjs --mode local`):
//   node kit/jalankan.mjs
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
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
 * Read a site's _headers file into a map from URL path to headers.
 *
 * :param folder: The site folder.
 * :return: A Map of path to {header: value}.
 */
async function readHeaders(folder) {
  const rules = new Map();
  let text = "";
  try {
    text = await readFile(path.join(folder, "_headers"), "utf8");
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

/**
 * Start one static server for one site folder.
 *
 * :param name: The site's folder name under sites/.
 * :param origin: The local origin, such as http://localhost:8091.
 */
async function serve(name, origin) {
  const folder = path.join(ROOT, "sites", name);
  const port = Number(new URL(origin).port);
  const server = createServer(async (request, response) => {
    let urlPath = decodeURIComponent(new URL(request.url, origin).pathname);
    if (urlPath.endsWith("/")) {
      urlPath += "index.html";
    }
    const file = path.join(folder, urlPath);
    if (!file.startsWith(folder + path.sep)) {
      response.writeHead(403).end("Forbidden");
      return;
    }
    try {
      if (!(await stat(file)).isFile()) {
        throw new Error("not a file");
      }
      const rules = await readHeaders(folder);
      const headers = {
        "Content-Type": TYPES[path.extname(file)] || "application/octet-stream",
        "Cache-Control": "no-store",
        ...(rules.get(urlPath) || {}),
      };
      response.writeHead(200, headers);
      response.end(await readFile(file));
    } catch {
      response.writeHead(404, {"Content-Type": "text/plain; charset=utf-8"}).end("Tidak ditemukan");
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  console.log(`${name.padEnd(24)} ${origin}/`);
}

const config = JSON.parse(await readFile(path.join(ROOT, "pasar.config.json"), "utf8"));
const local = config.origins.local;
await serve("belanja", local.belanja);
await serve("indeks", local.indeks);
for (const slug of config.toko) {
  await serve(slug, local.toko[slug]);
}
console.log("\nBuka agen belanja di", `${local.belanja}/`, "· Ctrl+C untuk berhenti.");
