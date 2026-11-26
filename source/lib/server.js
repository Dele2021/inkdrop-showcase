// Server-only helpers shared by the API routes: Redis, Ink Chain reads, payment records.
import Redis from 'ioredis';
import { createPublicClient, http, verifyMessage, getAddress, isAddress, parseAbiItem, decodeEventLog, toEventSelector, formatUnits, pad } from 'viem';

export const inkMainnet = { id: 57073, name: 'Ink', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: ['https://rpc-gel.inkonchain.com'] } } };
export const inkClient = createPublicClient({ chain: inkMainnet, transport: http() });
export const EXPLORER = 'https://explorer.inkonchain.com';
export const CONTRACT = isAddress(process.env.NEXT_PUBLIC_CONTRACT_ADDRESS || '') ? getAddress(process.env.NEXT_PUBLIC_CONTRACT_ADDRESS) : null;

// One connection per server instance, reused across requests.
const g = globalThis;
export const kv = g.__inkdropKv || (g.__inkdropKv = new Redis(process.env.REDIS_URL));

export const ID_RE = /^ink-[A-Za-z0-9_-]{4,32}$/;
export const clientIp = (request) => (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
export const appUrl = (request) => process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;

// True when `signature` over `message` was made by `address`. Plain wallets are checked offline;
// smart-contract wallets (ERC-1271) fall back to an on-chain check against Ink.
export async function signedBy(address, message, signature) {
  try { if (await verifyMessage({ address, message, signature })) return true; } catch {}
  try { return await inkClient.verifyMessage({ address, message, signature }); } catch { return false; }
}

// Fixed-window rate limit. Returns true when the caller is over the limit.
export async function limited(key, max, windowSec) {
  const k = `rl:${key}:${Math.floor(Date.now() / (windowSec * 1000))}`;
  const n = await kv.incr(k);
  if (n === 1) await kv.expire(k, windowSec);
  return n > max;
}

// Fields a payer may see. The creator's notification email never leaves the server.
export const publicLink = (link) => {
  const { notifyEmail, ...rest } = link;
  return rest;
};

const lower = (a) => a.toLowerCase();
export const ownerKey = (addr) => `owner:${lower(addr)}:links`;
const sellerKey = (addr) => `seller:${lower(addr)}:pays`;
const PAY_TTL = 60 * 60 * 24 * 400;

// ---- Payments -------------------------------------------------------------

export const PAYMENT_EVENT = parseAbiItem('event Payment(bytes32 indexed linkIdHash, address indexed buyer, address indexed seller, string linkId, uint256 amount, uint256 fee)');
const PAYMENT_TOPIC = toEventSelector(PAYMENT_EVENT);

// Turn a raw log from the InkDrop contract into a payment record, or null if it isn't one.
export function decodePayment(log, timestampSec) {
  try {
    if (!CONTRACT || getAddress(log.address) !== CONTRACT) return null;
    const topics = (log.topics || []).filter(Boolean);
    if (topics[0]?.toLowerCase() !== PAYMENT_TOPIC) return null;
    const { args } = decodeEventLog({ abi: [PAYMENT_EVENT], data: log.data, topics });
    const gross = args.amount, fee = args.fee;
    return {
      txHash: log.transactionHash,
      logIndex: Number(log.logIndex),
      linkId: args.linkId,
      buyer: getAddress(args.buyer),
      seller: getAddress(args.seller),
      amount: formatUnits(gross, 6),
      fee: formatUnits(fee, 6),
      net: formatUnits(gross - fee, 6),
      paidAt: timestampSec ? new Date(Number(timestampSec) * 1000).toISOString() : new Date().toISOString(),
    };
  } catch { return null; }
}

// Save a payment once. Returns true only the first time this exact on-chain event is seen.
export async function savePayment(p) {
  const key = `${p.txHash.toLowerCase()}:${p.logIndex}`;
  const ok = await kv.set(`pay:${key}`, JSON.stringify(p), 'EX', PAY_TTL, 'NX');
  if (ok !== 'OK') return false;
  await kv.zadd(sellerKey(p.seller), Date.parse(p.paidAt) || Date.now(), key);
  await kv.expire(sellerKey(p.seller), PAY_TTL);
  return true;
}

export async function paymentsFor(addr, limit = 200) {
  const keys = await kv.zrevrange(sellerKey(addr), 0, limit - 1);
  if (!keys.length) return [];
  const raws = await kv.mget(keys.map((k) => `pay:${k}`));
  return raws.filter(Boolean).map((r) => JSON.parse(r));
}

// Payments read from a confirmed transaction (used by the pay page right after paying).
export async function paymentsInTx(hash) {
  let receipt = null;
  for (let i = 0; i < 4 && !receipt; i++) {
    try { receipt = await inkClient.getTransactionReceipt({ hash }); }
    catch { await new Promise((r) => setTimeout(r, 1500)); }
  }
  if (!receipt || receipt.status !== 'success') return [];
  let ts = null;
  try { ts = (await inkClient.getBlock({ blockNumber: receipt.blockNumber })).timestamp; } catch {}
  return receipt.logs.map((l) => decodePayment(l, ts)).filter(Boolean);
}

// Backup source: every payment to `addr` that Ink Explorer has indexed. Catches payments where
// the payer closed the page before it could report back. Best effort; failures return [].
export async function explorerPaymentsTo(addr) {
  if (!CONTRACT) return [];
  const q = new URLSearchParams({
    module: 'logs', action: 'getLogs', fromBlock: '0', toBlock: 'latest', address: CONTRACT,
    topic0: PAYMENT_TOPIC, topic3: pad(lower(addr)), topic0_3_opr: 'and',
  });
  try {
    const res = await fetch(`${EXPLORER}/api?${q}`, { signal: AbortSignal.timeout(5000), cache: 'no-store' });
    const j = await res.json();
    if (!Array.isArray(j?.result)) return [];
    return j.result
      .map((l) => decodePayment({ ...l, logIndex: parseInt(l.logIndex, 16) }, parseInt(l.timeStamp, 16)))
      .filter((p) => p && p.seller === getAddress(addr));
  } catch { return []; }
}
