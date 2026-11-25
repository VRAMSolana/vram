# Security

The code that matters most is the ledger in `server/engine.js` (who is credited, what is spent, what is refunded), the payment reads in `server/sol.js`, and the x402 flow in `server/index.js`.

## Reporting a vulnerability

Use GitHub's private vulnerability reporting on this repository: [report a vulnerability](https://github.com/VRAMSolana/vram/security/advisories/new). Include the steps to reproduce and what you observed. Please do not open a public issue for anything in the list below.

You will get an acknowledgement within 72 hours and a fix or a written assessment within 14 days.

## In scope

- Credits created without a matching payment, or one payment credited twice
- Spending, refunding or reading the balance of another wallet
- An API key acting outside its cap, after it was stopped, or doing what only a wallet may do
- An x402 payment accepted for the wrong price, the wrong recipient, or more than once
- A rental that runs without being billed, or is billed after it ended
- Reading the output or the files of another wallet
- A receipt whose proof does not match the sealed root
- Crashing the server from the public API

## Supported versions

The `main` branch and the latest tag.
