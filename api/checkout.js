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

  // Apparel needs a size from the product's own list; other items take none.
  const sizes = Array.isArray(item.sizes) ? item.sizes : [];
  const size = sizes.length ? String(body?.size || "") : "";
  if (sizes.length && !sizes.includes(size)) {
    res.status(400).json({ ok: false, error: "bad_size" });
    return;
  }

  const form = new URLSearchParams();
  form.append("mode", "payment");
  form.append("success_url", `${SITE}/?order=thanks`);
  form.append("cancel_url", `${SITE}/#shop`);
  form.append("shipping_address_collection[allowed_countries][0]", "US");
  form.append("line_items[0][quantity]", String(qty));
  form.append("line_items[0][price_data][currency]", "usd");
  form.append("line_items[0][price_data][unit_amount]", String(item.priceCents));
  form.append("line_items[0][price_data][product_data][name]", size ? `${item.name} (${size})` : item.name);
  form.append("metadata[sku]", item.sku);
  if (size) form.append("metadata[size]", size);
  form.append("metadata[quantity]", String(qty));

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
