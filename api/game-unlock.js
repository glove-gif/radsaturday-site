// After payment, Stripe sends the buyer back with ?unlock=<session id>. This checks the
// session with Stripe and, if it is paid for Game Volume 1, returns a signed unlock code.
// Code format: <session id>.<signature>. The signature is an HMAC of the session id.
import { createHmac } from "node:crypto";

const PRODUCT = "game-vol-1";

export function signSecret() {
  return process.env.GAME_UNLOCK_SECRET || process.env.STRIPE_SECRET_KEY || "";
}

export function signFor(sessionId) {
  return createHmac("sha256", signSecret()).update("rs-game:" + sessionId).digest("hex").slice(0, 32);
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    res.status(405).json({ ok: false, error: "method_not_allowed" });
    return;
  }
  const key = process.env.STRIPE_SECRET_KEY;
  const sessionId = String(req.query?.session_id || "");
  if (!key || !signSecret()) {
    res.status(503).json({ ok: false, error: "not_configured" });
    return;
  }
  if (!/^cs_[A-Za-z0-9_]{5,200}$/.test(sessionId)) {
    res.status(400).json({ ok: false, error: "bad_request" });
    return;
  }
  try {
    const r = await fetch(`https://api.stripe.com/v1/checkout/sessions/${sessionId}`, {
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!r.ok) throw new Error(`stripe ${r.status}`);
    const session = await r.json();
    if (session.payment_status !== "paid" || session.metadata?.product !== PRODUCT) {
      res.status(402).json({ ok: false, error: "not_paid" });
      return;
    }
    res.setHeader("Cache-Control", "no-store");
    res.status(200).json({ ok: true, code: `${sessionId}.${signFor(sessionId)}` });
  } catch {
    res.status(502).json({ ok: false, error: "upstream_error" });
  }
}
