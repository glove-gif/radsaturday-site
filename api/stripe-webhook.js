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

async function placePrintfulOrder(session, item, variant, key) {
  // A variant can carry its own print file (mug sizes differ); otherwise the product's file is used.
  const spec = variant?.printfulFileUrl ? variant : item;
  // Newer Stripe API versions moved shipping under collected_information; read both.
  const shipping = session.collected_information?.shipping_details || session.shipping_details || {};
  const addr = shipping.address || session.customer_details?.address || {};
  const name = shipping.name || session.customer_details?.name || "";
  const body = {
    // Submit paid orders for fulfilment straight away (skip Printful's draft phase).
    confirm: true,
    // Printful limits external ids to 32 characters; the end of the Stripe session id stays unique.
    external_id: session.id.slice(-32),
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
        variant_id: variant.variantId || item.printfulVariantId,
        quantity: Number(session.metadata?.quantity || 1),
        files: [
          spec.printfulPosition
            ? { type: item.printfulPlacement || "front", url: spec.printfulFileUrl, position: spec.printfulPosition }
            : { url: spec.printfulFileUrl },
        ],
      },
    ],
  };
  const r = await fetch("https://api.printful.com/orders", {
    method: "POST",
    // Printful requires the store to be named on every order (store id is not a secret).
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "X-PF-Store-Id": process.env.PRINTFUL_STORE_ID || "19231644",
    },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    const detail = (await r.text()).slice(0, 500);
    throw new Error(`printful ${r.status}: ${detail}`);
  }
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
  // Test-mode events (sandbox checkouts) must never create real Printful orders.
  if (event.livemode === false) {
    res.status(200).json({ ok: true, ignored: "test_mode" });
    return;
  }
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
  const fileOk = (variant && variant.printfulFileUrl) || (item && item.printfulFileUrl);
  if (!item || !variantId || !fileOk) {
    // Paid, but this product is not wired to Printful yet. Return 500 so Stripe retries and we see it.
    res.status(500).json({ ok: false, error: "product_not_wired", sku, size });
    return;
  }

  try {
    const order = await placePrintfulOrder(session, item, size ? variant : { variantId: item.printfulVariantId }, printKey);
    res.status(200).json({ ok: true, printfulOrderId: order?.result?.id || null });
  } catch (err) {
    // Keep Printful's reason in the logs and in the Stripe delivery response so failures are visible.
    console.error("printful_order_failed", err.message);
    res.status(502).json({ ok: false, error: "printful_error", detail: String(err.message).slice(0, 500) });
  }
}
