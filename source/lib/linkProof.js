// The message a link creator signs with their payout wallet, so the server can confirm
// they control it. Built in one place so the form and the API always produce the same text.
// Signing is free: it's a plain message signature, not a transaction.

export const PROOF_MAX_AGE_MS = 10 * 60 * 1000;

export const proofMessage = ({ payoutAddress, amount, title, issuedAt }) =>
  [
    'InkDrop: I confirm this payment link pays my wallet.',
    '',
    `Wallet: ${payoutAddress}`,
    `Amount: ${amount} USDC`,
    `Title: ${title}`,
    `Issued: ${issuedAt}`,
    '',
    'Signing is free and does not move any funds.',
  ].join('\n');

// When the creator types a payout address they can't sign with, they sign with their
// logged-in wallet instead. The link is then marked "entered by hand", not owner-confirmed.
export const manualProofMessage = ({ payoutAddress, signer, amount, title, issuedAt }) =>
  [
    'InkDrop: I am creating a payment link that pays the wallet below.',
    'I entered this payout address myself and have checked it.',
    '',
    `Pays to: ${payoutAddress}`,
    `Created by: ${signer}`,
    `Amount: ${amount} USDC`,
    `Title: ${title}`,
    `Issued: ${issuedAt}`,
    '',
    'Signing is free and does not move any funds.',
  ].join('\n');
