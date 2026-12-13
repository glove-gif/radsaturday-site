// Starts a Stripe Checkout session for one merch item.
// Prices come from content/merch.json on the server, never from the browser.
// Stays off (503) until STRIPE_SECRET_KEY is set in Vercel.
import { readFileSync } from "node:fs";

const SITE = "https://radsaturday.com";
const MAX_QTY = 10;

function loadMerch() {
  const raw = readFileSync(new URL("../content/merch.json", import.meta.url), "utf8");
  return JSON.parse(raw).items || [];
}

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

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { body = null; }
  }
  const sku = String(body?.sku || "");
  const size = String(body?.size || "");
  const qty = Math.floor(Number(body?.quantity || 1));
  if (!sku || !Number.isFinite(qty) || qty < 1 || qty > MAX_QTY) {
    res.status(400).json({ ok: false, error: "bad_request" });
    return;
  }

  const item = loadMerch().find((p) => p.sku === sku && p.status === "live" && p.artChecked);
  if (!item || !Number.isInteger(item.priceCents) || item.priceCents < 100) {
    res.status(404).json({ ok: false, error: "item_not_available" });
    return;
  }

  // Sized items (tees, hoodies) need a size from the catalog; the price adds that size's upcharge.
  const sized = Array.isArray(item.variants) && item.variants.length > 0;
  const variant = sized ? item.variants.find((v) => v.size === size) : null;
  if (sized && !variant) {
    res.status(400).json({ ok: false, error: "size_required" });
    return;
  }
  if (!sized && size) {
    res.status(400).json({ ok: false, error: "size_not_offered" });
    return;
  }
  const unitCents = item.priceCents + (variant ? Number(variant.upchargeCents || 0) : 0);
  const displayName = variant ? `${item.name} (${variant.size})` : item.name;

  const form = new URLSearchParams();
  form.append("mode", "payment");
  form.append("success_url", `${SITE}/?order=thanks`);
  form.append("cancel_url", `${SITE}/#shop`);
  form.append("shipping_address_collection[allowed_countries][0]", "US");
  form.append("line_items[0][quantity]", String(qty));
  form.append("line_items[0][price_data][currency]", "usd");
  form.append("line_items[0][price_data][unit_amount]", String(unitCents));
  form.append("line_items[0][price_data][product_data][name]", displayName);
  form.append("metadata[sku]", item.sku);
  form.append("metadata[quantity]", String(qty));
  if (variant) form.append("metadata[size]", variant.size);

  try {
    const r = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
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
