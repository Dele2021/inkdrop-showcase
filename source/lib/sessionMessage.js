// The message a wallet signs to open its dashboard. Shared by the browser and the server.
export const SESSION_MAX_AGE_MS = 10 * 60 * 1000;
export const sessionMessage = ({ address, issuedAt }) =>
  ['InkDrop: sign in to see your payment links and payments.', '', `Wallet: ${address}`, `Issued: ${issuedAt}`, '', 'Signing is free and does not move any funds.'].join('\n');
