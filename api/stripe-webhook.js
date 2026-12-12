// Receives Stripe events. On a paid checkout, places the matching order with Printful.
// Off (503) until STRIPE_WEBHOOK_SECRET and PRINTFUL_API_KEY are set in Vercel.
import { createHmac, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";

export const config = { api: { bodyParser: false } };

const TOLERANCE_SECONDS = 300;

function readRaw(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function verify(raw, header, secret) {
  const parts = Object.fromEntries(String(header || "").split(",").map((p) => p.split("=")));
  const t = Number(parts.t);
  const sig = parts.v1;
  if (!t || !sig) return false;
  if (Math.abs(Date.now() / 1000 - t) > TOLERANCE_SECONDS) return false;
  const expected = createHmac("sha256", secret).update(`${t}.${raw.toString("utf8")}`).digest("hex");
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(sig, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

function loadMerch() {
  return JSON.parse(readFileSync(new URL("../content/merch.json", import.meta.url), "utf8")).items || [];
}

// For apparel: find the Printful variant for this product, color and size,
// and the print file for that size. Stickers keep their fixed variant and file.
export async function resolveLine(item, size, key) {
  if (!Array.isArray(item.sizes) || !item.sizes.length) {
    return { variant_id: item.printfulVariantId, url: item.printfulFileUrl };
  }
  if (!item.sizes.includes(size)) throw new Error("bad_size");
  const file = (item.printfulFiles || []).find((f) => (f.sizes || []).includes(size));
  if (!file) throw new Error("no_print_file");
  const r = await fetch(`https://api.printful.com/products/${item.printfulProductId}`, {
    headers: { Authorization: `Bearer ${key}` },
  });
  if (!r.ok) throw new Error(`printful catalog ${r.status}`);
  const variants = (await r.json())?.result?.variants || [];
  const norm = (v) => String(v || "").trim().toLowerCase();
  const v = variants.find((x) => norm(x.size) === norm(size) && norm(x.color) === norm(item.color));
  if (!v) throw new Error("no_variant");
  return { variant_id: v.id, url: file.url };
}

async function placePrintfulOrder(session, item, key) {
  const line = await resolveLine(item, session.metadata?.size, key);
  const addr = session.shipping_details?.address || {};
  const name = session.shipping_details?.name || session.customer_details?.name || "";
  const body = {
    external_id: session.id,
    recipient: {
      name,
      address1: addr.line1 || "",
      address2: addr.line2 || "",
      city: addr.city || "",
      state_code: addr.state || "",
      country_code: addr.country || "US",
      zip: addr.postal_code || "",
      email: session.customer_details?.email || "",
    },
    items: [
      {
        variant_id: line.variant_id,
        quantity: Number(session.metadata?.quantity || 1),
        files: [{ url: line.url }],
      },
    ],
  };
  const r = await fetch("https://api.printful.com/orders", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`printful ${r.status}`);
  return r.json();
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).end();
    return;
  }
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const printKey = process.env.PRINTFUL_API_KEY;
  if (!secret || !printKey) {
    res.status(503).json({ ok: false, error: "not_configured" });
    return;
  }

  const raw = await readRaw(req);
  if (!verify(raw, req.headers["stripe-signature"], secret)) {
    res.status(400).json({ ok: false, error: "bad_signature" });
    return;
  }

  const event = JSON.parse(raw.toString("utf8"));
  if (event.type !== "checkout.session.completed") {
    res.status(200).json({ ok: true, ignored: event.type });
    return;
  }

  const session = event.data.object;
  const sku = session.metadata?.sku;
  const item = loadMerch().find((p) => p.sku === sku);
  const wired = item && (Array.isArray(item.sizes) && item.sizes.length
    ? Number.isInteger(item.printfulProductId) && item.color && (item.printfulFiles || []).length
    : item.printfulVariantId && item.printfulFileUrl);
  if (!wired) {
    // Paid, but this product is not wired to Printful yet. Return 500 so Stripe retries and we see it.
    res.status(500).json({ ok: false, error: "product_not_wired", sku });
    return;
  }

  try {
    const order = await placePrintfulOrder(session, item, printKey);
    res.status(200).json({ ok: true, printfulOrderId: order?.result?.id || null });
  } catch {
    res.status(502).json({ ok: false, error: "printful_error" });
  }
}
