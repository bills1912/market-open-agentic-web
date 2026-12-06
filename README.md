# Pasar Agen

**An open agentic marketplace for small businesses**, built to the
[Worldwide Agentic Web MVP spec](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md).

Every small business gets **its own AI agent on its own website**, with no platform in between.
Any shopping agent can find it through an **open index**, ask its agent directly, compare offers,
and the buyer orders through **WhatsApp**, the channel small sellers in Indonesia already use.
The AI model is paid for by the visitor who uses an agent (bring your own key), so having an
agent costs a business almost nothing beyond static hosting.

The pilot shop is a real family business: a boxed-meal (*nasi kotak*) caterer in Lahewa,
North Nias, Indonesia. Two clearly labelled sample shops provide something to compare against.

## Live demo

| Site | URL |
| --- | --- |
| Shopping agent (start here) | https://belanja-production.up.railway.app/ |
| Open index | https://indeks-production.up.railway.app/ |
| Pilot shop | https://nasi-kotak-lahewa-production.up.railway.app/ |
| Sample shop | https://contoh-katering-melati-production.up.railway.app/ |
| Sample shop | https://contoh-dapur-ina-production.up.railway.app/ |

Open the shopping agent, choose **⚙ Pengaturan model AI** (AI model settings), and connect a
provider: **Connect with Otari**, **Connect with OpenRouter**, or paste your own key. Then try:

> *Saya butuh 50 nasi kotak untuk rapat Kamis depan jam 12, antar ke Gunungsitoli. Bandingkan tokonya.*
> ("I need 50 boxed meals for a meeting next Thursday at noon, delivered to Gunungsitoli. Compare the shops.")

The pages are in Indonesian, for the shops' and buyers' own language. The agents reply in the
visitor's language.

## The three kinds of sites

1. **Shop sites** (`sites/<slug>/`). One per business: a shop page with menu, basket and
   order form, plus the shop's own agent network. The agent answers questions about the menu,
   prices, delivery areas, opening hours and order rules, fills the basket, and prepares a
   WhatsApp order. Through its action bridge, a shop shares a **public menu read** with every
   site, and an **order window** only with the shopping agents its owner allows.
2. **Open index** (`sites/indeks/`). A directory of businesses and their agent network URLs,
   also published as a public `registry.json`. It has its own agent that any site can call.
   It sells no rankings: results are alphabetical, with real businesses before sample shops.
3. **Shopping agent** (`sites/belanja/`). It takes a request, searches the open index, asks
   each matching shop's own agent (after the buyer consents), shows the offers side by side
   on the page, and asks the chosen shop to prepare the order.

## How an order works

1. The shopping agent finds matching shops in the open index.
2. Before each shop is contacted, the runtime shows a consent card with the shop's origin and
   the exact request. The request carries no personal data.
3. Each shop's agent answers from its own published data. A rule the owner has not set is
   reported as "not stated", never guessed.
4. The offers appear in a comparison table on the shopping agent's page.
5. The buyer picks a shop. That shop opens an order window **on its own website**, where the
   buyer types their name and address. The shop's rules check the order again.
6. WhatsApp opens with the order message filled in, sent from the buyer's phone straight to
   the seller. The shopping agent gets back only an order code and a total, never the buyer's
   name or address.

## How it uses the open agentic web spec

- **Direct representation.** Each site publishes `agent-manifest.json`, its network file,
  `links.json` and discovery files.
- **Cross-site peer calls.** The shopping agent calls three independent shop networks on three
  origins, under a closed peer policy (`allowed_peers`).
- **Consent per origin.** The runtime asks before every third-party contact.
- **Site actions with typed schemas.** Reads and writes to the page, plus one irreversible
  action, the WhatsApp order, which always needs confirmation. The confirmation dialog shows
  details computed by the site's own rules, and the site refuses an invalid order before any
  dialog opens.
- **Action bridge.** Public reads are shared with `callerOrigins: ["*"]`. The order window is
  shared only with the allowed shopping agent origins, and runs on the shop's own site.
- **Bring your own key.** Agents run in the visitor's browser with the visitor's chosen model
  and key, including a shop's network when the shopping agent calls it.

## Repository layout

| Path | Contents |
| --- | --- |
| `profil/` | One JSON profile per business: name, menu, prices, delivery areas, rules, WhatsApp number |
| `pasar.config.json` | The shops to build, and every site's origin for local and production |
| `kit/bangun.mjs` | Builds every site from the profiles and the config |
| `kit/toko-template/`, `kit/indeks-template/`, `kit/belanja-template/` | Templates for the three kinds of sites |
| `kit/shared/` | Assistant mounting and chat helpers shared by all sites |
| `kit/jalankan.mjs` | Runs all five sites locally, with the same headers as production |
| `server.mjs` | Serves one built site (`SITE`) on `PORT`, for hosting such as Railway |
| `sites/` | The built sites, ready to host |
| `tests/` | Unit tests of the shop rules and index search, and browser checks across sites |
| `vendor/agentify-website/` | The reference browser runtime and build scripts from the agentic-web repository (Apache 2.0) |

## Running locally

Requires Node.js 22 or later.

```shell
node kit/bangun.mjs --mode local      # build all five sites for local origins
node kit/jalankan.mjs                 # serve them (Ctrl+C to stop)
```

Open http://127.0.0.1:8080/ (the shopping agent). The shops run on `localhost:8091–8093` and the
index on `localhost:8090`. The host names differ on purpose (`127.0.0.1` and `localhost`), so a key
saved on the shopping agent is not sent to the shop sites.

Use a key with a small spending limit. When you are done, choose **Delete setup** and close the tab.

## Tests

```shell
node --test "tests/*.test.mjs"        # 12 tests of the shop rules and the index search
npm install --no-save playwright      # once, for the browser checks
node tests/browser-check.mjs          # 18 checks in Chrome; the sites must be running
```

The browser checks need no AI key. They cover: all five pages loading with the assistant
started; the shop's own form and its rule refusals; the confirmation dialog; reading the
index's `registry.json` across origins; reading the menu through each shop's bridge; the consent
card; and the full order through a shop's own window, where the chat must receive only the
order code and total, never the name or address. The same checks pass against the live
deployment. The conversation with a real model is tested by hand with a key.

## Changing a business's data

Edit `profil/<slug>.json`, then build again:

- `nama`: the business name.
- `whatsapp`: the number in international format, such as `6281234567890`. While it is empty,
  the order message is still prepared, but no send button appears.
- `menu`: items with `id`, `nama`, `porsi`, `harga` (in rupiah) and `isi` (contents).
- `aturan.minimalPesan`, `aturan.pesanHariSebelumnya`, `aturan.ongkir`, `jamBuka.tutup`,
  `bisaDiambil`: while these are empty, the agent says they are not stated instead of guessing.

To add a business, create `profil/<slug>.json`, add the slug to `toko` in `pasar.config.json`
with its origins, and build again. The shopping agent gets a partner tool for it automatically.

## Deploying (Railway)

Each site runs as its own Railway service, so each has its own origin:

1. Create one service per site from this repository, with a public domain on port 8080.
2. On each service, set `SITE` to the site's folder under `sites/` (`belanja`, `indeks`,
   `nasi_kotak_lahewa`, …) and `PORT=8080`. The start command is `node server.mjs`.
3. Put the services' domains in the `production` origins of `pasar.config.json`, run
   `node kit/bangun.mjs --mode production`, commit `sites/`, and push. Each push redeploys.

`server.mjs` applies each site's `_headers` file: CORS on the public agent files and the index's
`registry.json`, and the sandbox worker's security policy. The same `_headers` files also work on
Cloudflare Pages or Netlify.

## Privacy and safety

- Personal details never pass through any agent. Only fields a shop explicitly allows leave the
  browser, and the buyer types their name and address in the shop's own window.
- Shop rules are deterministic code, not model judgment: the model explains, and the site
  decides what is valid.
- No payment is taken anywhere. The seller confirms and sends transfer details on WhatsApp.
- Sample shops are labelled on every page, and their orders are never sent.
- Agent instructions and network files are public by design.

## Known limitations

- The shopping agent's partner tools are fixed when it is built. A business newly added to the
  index appears in search results with its page link, but can only be asked after the shopping
  agent is rebuilt.
- The runtime allows four partner calls per visitor message, so the agent compares up to three
  shops at a time.
- The consent cards and the model settings panel are in English, because they come from the
  reference runtime, which is used unchanged.
- In this runtime, `write` actions run without a dialog; only `irreversible` actions (the order)
  ask for confirmation.

## License

Licensed under the [Apache License 2.0](LICENSE); see also [NOTICE](NOTICE). Every site links
to the license and this repository in its footer.

The reference runtime and scripts in `vendor/agentify-website/` come from
[cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web), under its
Apache 2.0 license (`vendor/agentify-website/LICENSE-agentic-web`).
