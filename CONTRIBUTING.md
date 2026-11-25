# Contributing

Thanks for looking. VRAM is one Node.js program with no dependencies, and a browser client with no build step.

## Getting set up

```bash
git clone https://github.com/VRAMSolana/vram
cd vram
VRAM_TEST=1 TREASURY=11111111111111111111111111111111 npm start   # http://localhost:8320
npm test
```

Node 22 or newer.

## Where things live

- `server/engine.js` is the ledger. Amounts are integers: micro-credits and atomic token units. Keep it that way.
- `server/provider.js` is the only file that knows who runs the GPUs. A second provider goes here.
- `server/sol.js` is every line that touches Solana.
- `server/index.js` is routing, the x402 flow and the MCP tools.
- `client/` is the landing page, the dashboard and the docs.
- `test/run.js` is the end-to-end suite.

## Making a change

1. Branch from `dev`.
2. Keep the change small and add a check that fails without it.
3. Run `npm test`.
4. Open a pull request against `dev`, and say which tests you ran.

Two rules: nothing is credited before the chain confirms it, and nothing is charged for a GPU that did not run.

Security issues go through [private reporting](https://github.com/VRAMSolana/vram/security/advisories/new), not pull requests.
