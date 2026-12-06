# Pasar Agen

**An open agentic marketplace for small businesses**, built to the
[Worldwide Agentic Web MVP spec](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md).

Every small business gets **its own AI agent on its own website**, with no platform in between.
Any shopping agent can find it through an **open index**, ask its agent directly, compare offers,
and the buyer orders through **WhatsApp**, the channel small sellers in Indonesia already use.
The AI model is paid for by whoever uses an agent, never by the shop, so having an agent costs a
business almost nothing beyond static hosting.

The pilot shop is a real family business: a boxed-meal (*nasi kotak*) caterer in Lahewa,
North Nias, Indonesia. Two clearly labelled sample shops provide something to compare against.

## Live demo

| Site | URL |
| --- | --- |
| Shopping agent (start here) | https://belanja-production.up.railway.app/?lang=en |
| Open index | https://indeks-production.up.railway.app/?lang=en |
| No-code sign-up form | https://indeks-production.up.railway.app/daftar.html?lang=en |
| Pilot shop | https://nasi-kotak-lahewa-production.up.railway.app/?lang=en |
| Sample shop | https://contoh-katering-melati-production.up.railway.app/?lang=en |
| Sample shop | https://contoh-dapur-ina-production.up.railway.app/?lang=en |

Every page has an **ID | EN** switch in the top bar. The agents reply in the visitor's language.

## Testing instructions (for judges)

**No key needed.** The sites use a publisher-funded demo model (spec section 4, "Default
inference"), so the chat works as soon as the page loads. The first line of **⚙ AI model
settings** says the site pays. A daily allowance per visitor protects the demo budget; when it
runs out, the chat says so and you can add your own key in **⚙ AI model settings** (Otari,
OpenRouter, Anthropic, OpenAI, Google AI Studio or Groq). Your key is never sent to the demo router.

1. Open the **shopping agent** and write:
   *"I need 50 boxed meals for a meeting next Thursday at noon, delivered to Gunungsitoli.
   Compare the shops."*
2. The agent searches the open index, then asks to contact each shop. **Allow** each consent
   card. Each card shows the shop's origin and the exact request, with no personal data.
3. The offers appear in the **Shops' offers** table on the page.
4. Write *"Order 50 from Dapur Ina."* (a sample shop). The shop's **own window** opens on its
   own site. Type a name and address there, not in the chat, and choose
   **Show the WhatsApp message**. Back in the chat, you get only the order code and total.
   Sample shops never send anything.
5. Optional: open a shop page directly and use its own assistant or form; try ordering before
   opening time or outside the delivery areas to see the shop's rules refuse it.

## The three kinds of sites

1. **Shop sites** (`sites/<slug>/`). One per business: a shop page with menu, basket and
   order form, plus the shop's own agent network. The agent answers questions about the menu,
   prices, delivery areas, opening hours and order rules, fills the basket, and prepares a
   WhatsApp order. Through its action bridge, a shop shares a **public menu read** with every
   site, and an **order window** only with the shopping agents its owner allows.
2. **Open index** (`sites/indeks/`). A directory of businesses and their agent network URLs,
   also published as a public `registry.json`. It has its own agent that any site can call, and a
   **no-code sign-up form** (`daftar.html`) that turns a shop owner's answers into a profile for
   the generator. It sells no rankings: results are alphabetical, with real businesses before
   sample shops.
3. **Shopping agent** (`sites/belanja/`). It takes a request, searches the open index, asks
   each matching shop's own agent (after the buyer consents), shows the offers side by side
   on the page, and asks the chosen shop to prepare the order.

A sixth service, the **demo router** (`router/`), pays for the model during the demo.

## How an order works

1. The shopping agent finds matching shops in the open index.
2. Before each shop is contacted, the runtime shows a consent card with the shop's origin and
   the exact request. The request carries no personal data.
3. Each shop's agent answers from its own published data. A rule the owner has not set is
   reported as "not stated", never guessed.
4. The offers appear in a comparison table on the shopping agent's page.
5. The buyer picks a shop. That shop opens an order window **on its own website**, where the
   buyer types their name and address. The shop's rules check the order again.
6. WhatsApp opens with the order message filled in (always in Indonesian, the seller's
   language), sent from the buyer's phone straight to the seller. The shopping agent gets back
   only an order code and a total, never the buyer's name or address.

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
- **Default inference and bring your own key.** `llm_router.publisher_funded` points at the demo
  router, which holds the publisher's key as a server secret. A visitor who adds a key moves to
  `byok_router`, and their key is never sent to the demo router. Partner networks run on the
  caller's router, so a shop never pays for a shopping agent's calls.

## Repository layout

| Path | Contents |
| --- | --- |
| `profil/` | One JSON profile per business: name, menu, prices, delivery areas, rules, WhatsApp number; optional `…En` fields for English |
| `pasar.config.json` | The shops to build, every site's origin, the demo router and the developer credit |
| `kit/bangun.mjs` | Builds every site from the profiles and the config |
| `kit/toko-template/`, `kit/indeks-template/`, `kit/belanja-template/` | Templates for the three kinds of sites |
| `kit/shared/` | Language switch and text (`i18n.js`, `strings.js`), and assistant mounting shared by all sites |
| `kit/jalankan.mjs` | Runs all five sites locally, with the same headers as production |
| `server.mjs` | Serves one built site (`SITE`) on `PORT`, for hosting such as Railway |
| `router/server.mjs` | The publisher-funded demo router |
| `sites/` | The built sites, ready to host |
| `tests/` | Unit tests (shop rules, index search, demo router) and browser checks across sites |
| `vendor/agentify-website/` | The reference browser runtime and build scripts from the agentic-web repository (Apache 2.0) |

## Running locally

Requires Node.js 22 or later.

```shell
node kit/bangun.mjs --mode local      # build all five sites for local origins
node kit/jalankan.mjs                 # serve them (Ctrl+C to stop)
```

Open http://127.0.0.1:8080/ (the shopping agent). The shops run on `localhost:8091–8093` and the
index on `localhost:8090`. The host names differ on purpose (`127.0.0.1` and `localhost`), so a key
saved on the shopping agent is not sent to the shop sites. Local builds have no demo router, so
add your own key in **⚙ AI model settings**. An Anthropic key works directly. Use a key with a
small spending limit, and when you are done choose **Delete setup** and close the tab.

## Tests

```shell
node --test "tests/*.test.mjs"        # 17 tests: shop rules, index search, demo router
npm install --no-save playwright      # once, for the browser checks
node tests/browser-check.mjs          # 22 checks in Chrome; the sites must be running
```

The tests need no AI key. The browser checks cover: all five pages loading with the assistant
started; the shop's own form and its rule refusals; the confirmation dialog; reading the index's
`registry.json` across origins; reading the menu through each shop's bridge; the consent card; the
full order through a shop's own window, where the chat must receive only the order code and total;
the English pages, where the rules answer in English while the seller's message stays Indonesian;
and the sign-up form. The router tests use a stand-in provider to check that the router adds its
own key and model, drops a browser's key, refuses other origins, and enforces its limits. The
conversation with a real model is tested by hand.

## Changing a business's data

Edit `profil/<slug>.json`, or make a new profile with the sign-up form, then build again:

- `nama`: the business name.
- `whatsapp`: the number in international format, such as `6281234567890`. While it is empty,
  the order message is still prepared, but no send button appears.
- `menu`: items with `id`, `nama`, `porsi`, `harga` (in rupiah) and `isi` (contents).
- `aturan.minimalPesan`, `aturan.pesanHariSebelumnya`, `aturan.ongkir`, `jamBuka.tutup`,
  `bisaDiambil`: while these are empty, the agent says they are not stated instead of guessing.
- Any text field can have an English twin ending in `En`, such as `deskripsiEn` or a menu
  item's `namaEn`, shown when the page is in English.

To add a business, put its profile in `profil/<slug>.json`, add the slug to `toko` in
`pasar.config.json` with its origins, and build again. The shopping agent gets a partner tool for
it automatically.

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

**Demo router.** A sixth service runs `node router/server.mjs`. Set `ANTHROPIC_API_KEY` as a
secret variable on that service only, and `ALLOWED_ORIGINS` to the five sites' origins.
`DEMO_MODEL`, `MAX_TOKENS`, `PER_IP_DAILY_LIMIT` and `DAILY_LIMIT` tune the model and the
allowance. Its counts live in memory, so also set a spending limit on the key itself in the
Anthropic Console. Put the router's URL ending in `/v1` in `demoRouter.production` in
`pasar.config.json`. Without a demo router, the sites ask each visitor for a key.

## Privacy and safety

- Personal details never pass through any agent. Only fields a shop explicitly allows leave the
  browser, and the buyer types their name and address in the shop's own window.
- Shop rules are deterministic code, not model judgment: the model explains, and the site
  decides what is valid.
- No payment is taken anywhere. The seller confirms and sends transfer details on WhatsApp.
- Sample shops are labelled on every page, and their orders are never sent.
- The demo router never forwards a browser's key, serves only the Pasar Agen origins, forces its
  own model and `max_tokens`, and limits calls per visitor and per day.
- Agent instructions and network files are public by design.

## Known limitations and next steps

- The shopping agent's partner tools are fixed when it is built. A business newly added to the
  index appears in search results with its page link, but can only be asked after the shopping
  agent is rebuilt.
- The runtime allows four partner calls per visitor message, so the agent compares up to three
  shops at a time.
- The consent cards and the model settings panel are in English, because they come from the
  reference runtime, which is used unchanged.
- In this runtime, `write` actions run without a dialog; only `irreversible` actions (the order)
  ask for confirmation.
- Next: register the index's shops with the NANDA Index (its small-business agent card path), so
  agents outside Pasar Agen can resolve them; and build shop sites straight from sign-up issues.

## License

Licensed under the [Apache License 2.0](LICENSE); see also [NOTICE](NOTICE). Every site links
to the license and this repository in its footer.

The reference runtime and scripts in `vendor/agentify-website/` come from
[cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web), under its
Apache 2.0 license (`vendor/agentify-website/LICENSE-agentic-web`).
