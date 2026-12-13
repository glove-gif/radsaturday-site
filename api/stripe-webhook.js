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

async function placePrintfulOrder(session, item, variantId, key) {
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
        variant_id: variantId,
        quantity: Number(session.metadata?.quantity || 1),
        files: [
          item.printfulPosition
            ? { type: item.printfulPlacement || "front", url: item.printfulFileUrl, position: item.printfulPosition }
            : { url: item.printfulFileUrl },
        ],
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
  // Sized items map the chosen size to its Printful variant; other items use their single variant.
  const size = session.metadata?.size || "";
  const variant = size ? (item?.variants || []).find((v) => v.size === size) : null;
  const variantId = size ? variant?.variantId : item?.printfulVariantId;
  if (!item || !variantId || !item.printfulFileUrl) {
    // Paid, but this product is not wired to Printful yet. Return 500 so Stripe retries and we see it.
    res.status(500).json({ ok: false, error: "product_not_wired", sku, size });
    return;
  }

  try {
    const order = await placePrintfulOrder(session, item, variantId, printKey);
    res.status(200).json({ ok: true, printfulOrderId: order?.result?.id || null });
  } catch {
    res.status(502).json({ ok: false, error: "printful_error" });
  }
}
