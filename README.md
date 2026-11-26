# InkDrop

**Send a link. Get paid in digital dollars.**

InkDrop lets freelancers and small businesses get paid in USDC on [Ink](https://inkonchain.com) with a single link. The client pays in two taps with just an email or a wallet. The money lands in the creator's wallet in about two seconds, minus a flat 1% fee.

| | |
| --- | --- |
| Live app | [www.inkdroppay.com](https://www.inkdroppay.com) |
| Payment contract (verified) | [`0xef2adD6ee90FEB86b7C892DbD8Df98D408601598`](https://explorer.inkonchain.com/address/0xef2adD6ee90FEB86b7C892DbD8Df98D408601598) on Ink mainnet |
| Token | Circle USDC on Ink, [`0x2D270e6886d130D724215A266106e6832161EAEd`](https://explorer.inkonchain.com/address/0x2D270e6886d130D724215A266106e6832161EAEd) |
| Walkthrough video | [media/inkdrop-walkthrough.mp4](media/inkdrop-walkthrough.mp4) (2 min) · [30s vertical cut](media/inkdrop-30s-vertical.mp4) |

---

## How it works

1. **Create a link.** Describe the job, set the amount and choose the wallet you want to be paid into.
2. **Prove the wallet is yours.** A free signature (no funds move) confirms you control the payout wallet. Addresses typed in by hand are clearly labelled for the payer.
3. **Share it.** WhatsApp, email, Telegram, X or a QR code.
4. **Your client pays.** They log in with an email (a wallet is created for them) or their own wallet, approve the exact amount, and confirm.
5. **You get paid.** The contract sends 99% straight to your wallet and 1% to the fee wallet in the same transaction. You get a "you got paid" email, and the payment appears on your dashboard.

| Create a link | Link ready to share | Client approves the exact amount |
| --- | --- | --- |
| ![Create a link](media/1-create-link.jpg) | ![Link ready](media/2-link-ready.jpg) | ![Approve amount](media/3-approve-amount.jpg) |
| **Payment sent** | **99% to you, 1% fee** | **Email and dashboard** |
| ![Payment sent](media/4-payment-sent.jpg) | ![Money split](media/5-money-split.jpg) | ![Email and dashboard](media/6-email-and-dashboard.jpg) |

*Images are frames from the product walkthrough, using an example job. Try the real flow at [www.inkdroppay.com](https://www.inkdroppay.com).*

---

## Architecture

```mermaid
flowchart LR
    C[Creator] -->|signs ownership proof| API[InkDrop API<br/>Next.js on Vercel]
    API --> DB[(Redis<br/>links, payments)]
    P[Client] -->|email or wallet login| PR[Privy]
    P -->|approve exact amount, then pay| K[InkDrop contract<br/>Ink mainnet]
    K -->|99%| W[Creator's wallet]
    K -->|1%| F[Fee wallet]
    K -.->|Payment event| API
    API -->|reads the event back from Ink| E[You got paid email]
    API --> D[Creator dashboard]
```

- **Frontend and API:** Next.js 15 (React 19) on Vercel.
- **Logins and wallets:** Privy. Email users get an embedded wallet; wallet users bring MetaMask and others.
- **Chain:** Ink mainnet (chain ID 57073), USDC only.
- **Payment records:** every payment is read back from the chain (the contract's `Payment` event), never trusted from the browser. Missed reports are caught up from Ink Explorer.
- **Email:** sent from `paid@inkdroppay.com`.

---

## The smart contract

[`contracts/InkDropV2.sol`](contracts/InkDropV2.sol): the exact source verified on Ink Explorer.

- **Non-custodial.** Two `transferFrom` calls move USDC straight from the payer to the seller and to the fee wallet. The contract never holds a balance.
- **USDC only.** Any other token is rejected.
- **Fixed 1% fee.** `FEE_BPS = 100` is a constant; the fee wallet is `immutable`.
- **No owner, no admin keys.** Nobody, including us, can pause it, change the fee or redirect payments.
- **Checked transfers.** A failed transfer reverts instead of emitting a payment that never happened.
- **Readable events.** `Payment(linkIdHash, buyer, seller, linkId, amount, fee)`, so anyone can audit every payment.

---

## Security

The app went through a full security review before launch. All 19 findings were fixed, including:

- Payout-wallet ownership proof (a signature), so nobody can make a link that pays someone else's wallet while looking like theirs.
- The payout address is shown in full to the payer before paying.
- Input validation, unguessable link IDs, rate limits, and generic error messages.
- Security headers, including blocking the pay page from being framed (anti-clickjacking).
- Exact-amount approvals only, never unlimited.
- Next.js upgraded to 15.5 to close known advisories; Dependabot enabled.

---

## What's in this repository

This is a public showcase of InkDrop. The full application code is in a private repository; access can be shared with reviewers on request.

| Path | What it is |
| --- | --- |
| [`contracts/InkDropV2.sol`](contracts/InkDropV2.sol) | The live payment contract (verified on Ink Explorer) |
| [`source/lib/linkProof.js`](source/lib/linkProof.js) | The messages creators sign to prove they own the payout wallet |
| [`source/lib/server.js`](source/lib/server.js) | Reading and decoding payments from Ink, saving each one exactly once |
| [`source/api/payments/route.js`](source/api/payments/route.js) | Verifying a reported payment on-chain before sending the "you got paid" email |
| [`source/lib/sessionMessage.js`](source/lib/sessionMessage.js) | Wallet sign-in for the dashboard |
| [`media/`](media) | Walkthrough videos and screens |

---

## Status and roadmap

**Live on Ink mainnet since 20 November 2026.** Every payment is public on [Ink Explorer](https://explorer.inkonchain.com/address/0xef2adD6ee90FEB86b7C892DbD8Df98D408601598).

Next:

- [ ] **Gasless payments:** clients pay with only USDC, no ETH needed (Ink Paymaster).
- [ ] **Agent-payable links:** AI agents can pay an InkDrop link programmatically.
- [ ] **Recurring invoices and downloadable receipts.**
- [ ] **First 50 freelancers onboarded.**

---

## Contact

Built by [Your name], a UK-based solo founder and designer.

- Website: [www.inkdroppay.com](https://www.inkdroppay.com)
- Email: [Designsos2024@gmail.com](mailto:Designsos2024@gmail.com)

---

*The contract in `contracts/` is MIT licensed, as stated in its source. Other files are shared for review only; all rights reserved.*
