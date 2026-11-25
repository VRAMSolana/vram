# VRAM

[![license](https://img.shields.io/badge/license-MIT-f4f4f4)](LICENSE) [![node](https://img.shields.io/badge/node-%E2%89%A5%2022-f4f4f4)](.node-version) [![dependencies](https://img.shields.io/badge/dependencies-0-f4f4f4)](package.json) [![checks](https://img.shields.io/badge/end--to--end%20checks-75-f4f4f4)](test)

**[vramgpu.run](https://vramgpu.run)** · [Dashboard](https://vramgpu.run/app) · [Docs](https://vramgpu.run/docs) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md)

The onchain GPU cloud on Solana. Rent a whole NVIDIA GPU by the second, or pay for one image, video or voice at a time. Paid in USDC, SOL or $VRAM, by a person or by an agent.

- **Credits.** One credit pays for $1 of compute at listed prices and costs 0.70 USDC. Deposits are ordinary Solana transfers, read back from the chain before anything is credited. Unused credits refund at the price paid, in the asset paid with.
- **Outputs.** 13 media models, each with a price per output. Credits are taken on Make and returned if the output fails.
- **Rentals.** A GPU instance with SSH and Jupyter, metered by the second. Billing starts when SSH is ready. `vram/auto` picks the cheapest open GPU with enough memory, and a GPU that never starts is never billed.
- **API keys.** Up to 10 per wallet, each with an optional spend cap per UTC day and a stop switch only the wallet controls.
- **MCP server** at `/mcp` with 14 tools, over Streamable HTTP.
- **x402.** `POST /api/v1/outputs` with no key answers 402 with a USDC price. A signed payment settles through a facilitator and returns the output in the same request.
- **Receipts.** One per output and rental. Each hour is hashed into a Merkle root, and the root is written to Solana in a memo.
- **$VRAM.** Holding 1,000 makes 50 images and 2 videos free per day. Credits bought with it are spent first, and the tokens behind used credits burn hourly.

One Node.js program, no dependencies.

## Quick start

```bash
git clone https://github.com/VRAMSolana/vram
cd vram
VRAM_TEST=1 TREASURY=11111111111111111111111111111111 npm start   # http://localhost:8320, with the provider stand-in
npm test                                                          # 75 end-to-end checks
```

Node 22 or newer. `VRAM_TEST=1` swaps the GPU provider and the chain reads for local stand-ins, so every flow runs with no keys and no funds.

## How it fits together

```
wallet / agent                    VRAM (one process)                          the outside
  sign in, pay, call  ───────────▶  ledger: credits, meters, receipts  ─────▶  Solana RPC (payments, memo, burn)
  API key, MCP, x402  ◀───────────  provider adapter                    ─────▶  Runpod (GPUs, model endpoints)
                                    x402 flow                           ─────▶  facilitator (verify, settle)
```

| Path | What it is |
|---|---|
| `server/index.js` | HTTP routes, the x402 flow, the MCP server |
| `server/engine.js` | The ledger: credits, outputs, rentals, keys, receipts, refunds, burn |
| `server/provider.js` | The GPU and model provider, and the test stand-in |
| `server/sol.js` | Solana by hand: base58, RPC, signatures, reading payments, the treasury's transactions |
| `client/` | Landing page, dashboard and docs, with no build step |
| `test/run.js` | End-to-end checks |

## The API in one minute

```bash
curl https://vramgpu.run/api/v1/outputs \
  -H "Authorization: Bearer $VRAM_KEY" \
  -H "Content-Type: application/json" \
  -d '{"model": "flux-schnell", "prompt": "A lighthouse at dusk"}'

claude mcp add --transport http vram https://vramgpu.run/mcp \
  --header "Authorization: Bearer $VRAM_KEY"
```

Leave the Authorization header out and the same request answers 402 with a USDC price in `PAYMENT-REQUIRED`. Every route is in the [docs](https://vramgpu.run/docs).

## Receipts

The leaf of a receipt is the SHA-256 of `id|wallet|kind|ref|what|micro|seconds|ts`. Each step of its proof is hashed with the running hash, smaller value first, and the result is the root of its hour, written to Solana as the memo `vram:receipts:v1:HOUR:ROOT`. `GET /api/receipts/{id}/proof` returns the proof, and the dashboard checks it in the browser.

## Configuration

| Variable | Purpose |
|---|---|
| `TREASURY` | The Solana address that receives deposits and x402 payments |
| `RUNPOD_API_KEY` | Connects the GPUs and model endpoints. Outputs and rentals open when it is set |
| `TREASURY_SECRET` | Optional. Lets the server send refunds, burn $VRAM and write the hourly memo itself |
| `TOKEN_MINT` | The mint of $VRAM. Turns on paying with it, free outputs and the burn |
| `RPC_URL` | Solana RPC, one or several separated by commas |
| `DATA_PATH` | Where the ledger file is kept. Put it on a persistent disk |
| `MARKUP` | Listed rate over provider cost. Default 1.5, never under 1.43 |
| `POD_IMAGE` | The container image a rented GPU starts with |
| `X402_FACILITATOR` | The x402 facilitator |
| `SITE_URL`, `X_URL`, `GH_URL` | Public origin and links |
| `ADMIN_KEY` | Opens `/api/admin/*`: the refund queue, sealing and burning by hand |

Without `TREASURY_SECRET`, refunds wait in a queue that the admin routes list and settle.

## Tests

`npm test` starts a real server process and runs 75 checks through its HTTP API: sign-in with an ed25519 wallet, credits and double-spend, outputs and give-backs, key caps and stops, per-second rental billing and failover, the x402 handshake and replay, every MCP tool path, Merkle proofs of receipts, and the token burn and refund arithmetic.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md). Security reports go through [private reporting](https://github.com/VRAMSolana/vram/security/advisories/new).

## License

[MIT](LICENSE)
