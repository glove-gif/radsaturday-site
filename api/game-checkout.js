// Starts a Stripe Checkout session for Rad Saturday Game Volume 1 ($9.99, one purchase).
// The price is fixed on the server. Off (503) until STRIPE_SECRET_KEY is set in Vercel.
const SITE = "https://radsaturday.com";
const PRICE_CENTS = 999;
const PRODUCT = "game-vol-1";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ ok: false, error: "method_not_allowed" });
    return;
  }
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    res.status(503).json({ ok: false, error: "not_configured" });
    return;
  }
  const form = new URLSearchParams();
  form.append("mode", "payment");
  form.append("success_url", `${SITE}/night/host?unlock={CHECKOUT_SESSION_ID}`);
  form.append("cancel_url", `${SITE}/night/host`);
  form.append("line_items[0][quantity]", "1");
  form.append("line_items[0][price_data][currency]", "usd");
  form.append("line_items[0][price_data][unit_amount]", String(PRICE_CENTS));
  form.append("line_items[0][price_data][product_data][name]", "Rad Saturday Game Volume 1");
  form.append("metadata[product]", PRODUCT);
  try {
    const r = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });
    if (!r.ok) throw new Error(`stripe ${r.status}`);
    const session = await r.json();
    res.setHeader("Cache-Control", "no-store");
    res.status(200).json({ ok: true, url: session.url });
  } catch {
    res.status(502).json({ ok: false, error: "upstream_error" });
  }
}
