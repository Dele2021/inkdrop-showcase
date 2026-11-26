import { NextResponse } from 'next/server';
import { kv, clientIp, limited, paymentsInTx, savePayment, appUrl } from '@/lib/server';
import { sendPaidEmail } from '@/lib/notify';

const bad = (error, status = 400) => NextResponse.json({ error }, { status });

// POST /api/payments { hash } — the pay page reports a confirmed payment.
// Nothing is trusted from the browser except the hash: the payment is read back from Ink Chain,
// and the creator is emailed only once per real on-chain payment that matches their link.
export async function POST(request) {
  let body;
  try { body = await request.json(); } catch { return bad('Request body must be valid JSON.'); }
  const hash = typeof body?.hash === 'string' ? body.hash.trim() : '';
  if (!/^0x[0-9a-fA-F]{64}$/.test(hash)) return bad('That is not a transaction hash.');

  try {
    if (await limited(`pay:${clientIp(request)}`, 60, 3600)) return bad('Too many requests. Try again later.', 429);

    const payments = await paymentsInTx(hash);
    if (!payments.length) return bad('No InkDrop payment found in that transaction yet.', 404);

    let recorded = 0, emailed = 0;
    for (const p of payments) {
      const raw = await kv.get(`link:${p.linkId}`);
      const link = raw ? JSON.parse(raw) : null;
      // Only count it against the link if the money went to that link's payout wallet.
      if (link && link.payoutAddress && link.payoutAddress.toLowerCase() !== p.seller.toLowerCase()) continue;
      if (!(await savePayment(p))) continue;
      recorded++;
      if (link?.notifyEmail) {
        const r = await sendPaidEmail({ to: link.notifyEmail, link, payment: p, dashboardUrl: `${appUrl(request)}/dashboard` });
        if (r.sent) emailed++;
      }
    }
    return NextResponse.json({ recorded, emailed });
  } catch (err) {
    console.error('Record payment error:', err);
    return bad('Could not record the payment. It still went through on Ink Chain.', 500);
  }
}
