# Rip Cars Partner Starter

A small Next.js app that sells [Rip Cars](https://ripcars.com) packs through the
**Rip Cars Partner API**. Fork it, put your key in, and you have a working shop:
your users connect their Solana wallet, buy packs with USDC, watch their cars
come out, sell cars back for USDC, and see your pulls live.

Every car is a real die-cast car, vaulted and insured by Rip Cars and minted as
an NFT to the buyer's wallet; every draw is rolled by a provably fair ECVRF
anyone can check. Your sales are counted as yours (your code rides in each
payment's memo), and your fee is a share of them.

- Guides: **https://docs.ripcars.com**
- API reference: https://api-sandbox.ripcars.com/v1/docs (sandbox) · https://api.ripcars.com/v1/docs (live) — the OpenAPI spec is at `/v1/openapi.json` on either host

## Setup (5 minutes)

You need Node 22 or later and a **sandbox key** (`rc_test_…`) from Rip Cars.

```bash
cp .env.example .env.local   # then paste your key into RIPCARS_API_KEY
npm install
npm run dev                  # http://localhost:3000
```

The sandbox is real Solana mainnet at **1/100 of the price**: a $20 pack costs
$0.20 of real USDC, and the cars are real NFTs. Your test wallet needs a little
USDC and **no SOL** — Rip Cars pays every network fee.

| Variable | |
|---|---|
| `RIPCARS_API_KEY` | Your key. Server only. |
| `RIPCARS_API_URL` | `https://api-sandbox.ripcars.com` (the default) or `https://api.ripcars.com` for a live `rc_live_…` key. |
| `RIPCARS_WEBHOOK_SECRET` | Only if you take webhooks (below). |
| `NEXT_PUBLIC_SOLANA_RPC` | Optional mainnet RPC for the wallet adapter. Read at build time. |

## How a purchase works

```
browser                         this app (server)                 Rip Cars API
───────                         ─────────────────                 ────────────
Buy ───────────────────────────▶ POST /api/packs/buy ───────────▶ POST /v1/packs/buy
                                                                    builds the USDC payment,
◀──── transaction + paymentId ◀─────────────────────────────────── signs it as fee payer
wallet SIGNS it (≤ ~30 s)
signed tx ─────────────────────▶ POST /api/transactions/submit ─▶ POST /v1/transactions/submit
                                                                    sends it to Solana
open ──────────────────────────▶ POST /api/packs/open ──────────▶ POST /v1/packs/open
  (503 PAYMENT_PENDING: ask again in 2 s)                           waits for the payment, rolls,
◀──── the car ◀──────────────────────────────────────────────────── sends the car to the buyer
more packs? poll ──────────────▶ GET /api/purchases/:id ────────▶ GET /v1/purchases/{id}
```

1. **Build.** The API answers a base64 transaction that pays for 1–10 packs,
   already signed by Rip Cars as fee payer, and a `paymentId`.
2. **Sign.** The wallet *signs* the transaction (`signTransaction`), it does not
   send it. The buyer only approves the USDC transfer.
3. **Send.** The app sends the signed bytes through the API. (Sending through
   your own RPC is just as good; this way the app needs no RPC for money.)
4. **Open.** `POST /v1/packs/open` waits up to ~25 s for Solana to confirm, then
   rolls the car and sends it to the wallet that paid. It answers
   `503 PAYMENT_PENDING` while the payment is not confirmed yet: ask again every
   ~2 s for up to a minute. Opening is idempotent: asking again answers the same car.
5. **Follow.** In a multi-pack purchase the other packs open in the background;
   poll `GET /v1/purchases/{paymentId}` until every pack is `done`.

The **`paymentId` is the purchase's id from start to finish.** Never replace it
with the signature a wallet reports after sending: some wallets report the
buyer's own signature, which opens nothing.

### The 30-second window

A Solana transaction is only valid for 150 blocks after it is built — about
**30 seconds** today. A payment approved later than that is dropped by the
network and **nothing is charged**. The app shows a countdown while the wallet
is open; `submit` answers `BLOCKHASH_EXPIRED` for a late one, and the open
answers `410 PAYMENT_EXPIRED` for one that never landed (pass the
`lastValidBlockHeight` from the build, as this app does, to get that answer
instead of a wait). Either way, tell the buyer nothing was charged and let them
buy again.

### Nothing paid is ever stuck

A tab closed between paying and opening is not a lost pack:

- `GET /v1/purchases?wallet=` lists every purchase made through your key with
  packs left to open, within about a minute of the payment landing. The app
  shows it as an **"unopened packs" banner** whose Open button runs the open
  again (safe: a pack opens once).
- A payment nobody opens is opened for its buyer by Rip Cars after about 10
  minutes; the car appears in their wallet either way.

### Selling back

`GET /v1/wallets/{wallet}/cars` lists a wallet's cars with their sell-back
offers. To sell (up to 10 at once): `POST /v1/buyback` builds one swap — cars to
the Rip Cars vault, USDC to the wallet, all or nothing — the wallet signs it,
the app submits it, then `POST /v1/buyback/confirm` with the build's
`signature` until `settled`. A sale that landed is settled by Rip Cars within
minutes even if nobody confirms it.

A pack can hold a **bundle** of two to four cars. It is one pull and one item
(`split: true`), but its `id` is not a mint: sell it with the ids in `contents`
(`mintsOf` in `lib/types.ts`), each of which counts towards the ten.

**Turbo**, when `/v1/machines` says it is on, sells a purchase's Commons back
for USDC the moment they are drawn instead of delivering them. It is chosen
once, when the payment is built.

## Why the key stays on the server

Your key is a secret: whoever holds it sells as you. So the browser never sees
it. Every Rip Cars call goes through a thin route in `app/api/*` that adds the
key from the server's environment (`lib/ripcars.ts`, guarded by
`import "server-only"` so a client import is a build error). Rip Cars enforces
the same thing from its side: a web page cannot send the `x-api-key` header to
the API at all.

| This app | Rip Cars API |
|---|---|
| `GET /api/machines` | `GET /v1/machines` — packs, prices (`chargeUsdc`), odds, status, `maxQuantity`, `turbo` |
| `GET /api/pool?machine=` | `GET /v1/pool` — the cars a pack can draw |
| `POST /api/packs/buy` | `POST /v1/packs/buy` |
| `POST /api/transactions/submit` | `POST /v1/transactions/submit` |
| `POST /api/packs/open` | `POST /v1/packs/open` |
| `GET /api/purchases/:paymentId` | `GET /v1/purchases/{paymentId}` |
| `GET /api/purchases?wallet=` | `GET /v1/purchases?wallet=` |
| `GET /api/wallets/:wallet/cars` | `GET /v1/wallets/{wallet}/cars` |
| `POST /api/buyback` | `POST /v1/buyback` |
| `POST /api/buyback/confirm` | `POST /v1/buyback/confirm` |
| `GET /api/verify/:drawId` | `GET /v1/verify/{drawId}` — replays a draw's proof; links `verifyUrl` |
| `GET /api/pulls` | `GET /v1/pulls` — your pulls, newest first |
| `GET /api/pulls/stream` | `GET /v1/pulls/stream` — Server-Sent Events, piped through |
| `POST /api/webhooks/ripcars` | *(Rip Cars calls you)* |

Each route checks its input (wallet and mint addresses, quantities 1–10) before
forwarding, so junk never spends your request budget. Refusals come back as
`{ detail, code }` with the API's status; `detail` is written to be shown to
people.

**Before going live, protect these routes.** They are public endpoints on your
site: anyone can call them with your key's request budget (a burst of 60, then
10 a second). No money moves without the buyer's own wallet signature, but add
your own rate limiting or bot protection. `/api/pulls` and the stream also carry
each buyer's wallet address (public on chain anyway; this app does not display
it) — strip it there if you would rather not publish it.

## Live events

**The stream.** `GET /v1/pulls/stream` is a Server-Sent Events stream of your
events: `pack.opened` when any pack you sold is opened (by you, by the buyer on
ripcars.com, or by Rip Cars' sweep) and `buyback.settled` when a car from one is
sold back. It opens with a `ready` event. `app/api/pulls/stream/route.ts`
opens it with your key and pipes it to the page unchanged; the page's
`EventSource` reconnects by itself with `Last-Event-ID`, and the API replays
what was missed. A host that cuts long requests (serverless) just causes a
reconnect.

**Webhooks.** Ask Rip Cars to point your webhook at
`https://<your-domain>/api/webhooks/ripcars`; you get a signing secret for
`RIPCARS_WEBHOOK_SECRET`. Each event is POSTed as `{ id, type, createdAt,
livemode, data }` with:

```
ripcars-signature: t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>
ripcars-event-id:  pack.opened:cf-…   (dedupe on it)
ripcars-event-type: pack.opened
```

`app/api/webhooks/ripcars/route.ts` is a complete receiver: it HMACs the **raw**
body, compares in constant time, refuses a `t` more than 5 minutes off, dedupes
on the event id and answers 200. Its dedupe set lives in memory; in production
keep handled ids in your database. Answer 2xx within 10 seconds: anything else
is retried (30 s, doubling to an hour, for 24 hours), and delivery is at least
once, in no promised order. `GET /v1/webhooks` shows your recent deliveries and
`POST /v1/webhooks/test` sends a test event. `livemode` is `true` for live
events: check it if one endpoint serves both.

## Deploying

Any Node 22 host works: `npm ci && npm run build && npm start`.

- **Vercel:** import the repo, set the environment variables (mark
  `RIPCARS_API_KEY` and `RIPCARS_WEBHOOK_SECRET` as sensitive), deploy. The
  event stream is cut at the function's maximum duration and reconnects.
- **Your own server or container:** set the variables in its environment and
  run `npm start` (port 3000, or `PORT`). If a proxy sits in front, make sure it
  does not buffer `text/event-stream` (the route sends `X-Accel-Buffering: no`
  for nginx).
- **Docker:** the `Dockerfile` builds a production image. The key, the URL and
  the webhook secret are read at run time, so one image serves the sandbox and
  live:

  ```bash
  docker build -t my-gacha .
  docker run -p 3000:3000 -e RIPCARS_API_KEY=rc_test_… -e RIPCARS_WEBHOOK_SECRET=whsec_… my-gacha
  ```

  `NEXT_PUBLIC_SOLANA_RPC` goes into the browser bundle, so it is a build
  argument: `docker build --build-arg NEXT_PUBLIC_SOLANA_RPC=https://… .`

Going live: get an `rc_live_…` key, set `RIPCARS_API_URL=https://api.ripcars.com`,
and redeploy. Prices are then full price.

## Project layout

```
app/
  page.tsx, layout.tsx, globals.css   the page
  api/…                               the forwarding routes (table above)
components/                           Shop, PackCard, PurchaseDialog, MyCars, RecentPulls, …
hooks/usePackPurchase.ts              build → sign → send → open → follow
lib/ripcars.ts                        the one server-only API client
lib/validate.ts                       input checks for the routes
lib/api.ts, lib/solana.ts             the browser's fetch helper and wallet signing
lib/types.ts                          the API's answers, as the pages read them
```

## License

MIT — see [LICENSE](LICENSE).
