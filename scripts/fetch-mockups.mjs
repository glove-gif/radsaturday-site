// Build step: generates real Printful mockups for each live tee and hoodie
// (Printful's own mockup generator, front placement, Black) and saves them to
// public/img/mockups/<sku>.jpg so the site serves them itself.
// Needs PRINTFUL_API_KEY in the build environment. Without it the step is skipped
// and the site shows the print art, as before. The key is never printed.
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(root, "public", "img", "mockups");
const KEY = process.env.PRINTFUL_API_KEY;
const API = "https://api.printful.com";
const PRODUCT = { tee: 71, hoodie: 146 }; // Printful catalog ids: Bella+Canvas 3001, Gildan 18500

if (!KEY) {
  console.log("fetch-mockups: PRINTFUL_API_KEY not set, skipping (site shows print art)");
  process.exit(0);
}

const doc = JSON.parse(fs.readFileSync(path.join(root, "content", "merch.json"), "utf8"));
const items = (doc.items || doc).filter((p) => (p.type === "tee" || p.type === "hoodie") && p.status === "live" && p.artChecked && p.color === "Black");

let STORE_ID = null;
async function pf(method, url, body, attempt = 0) {
  const headers = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
  if (STORE_ID) headers["X-PF-Store-Id"] = String(STORE_ID);
  const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  if (res.status === 429 && attempt < 8) {
    await new Promise((r) => setTimeout(r, 65000));
    return pf(method, url, body, attempt + 1);
  }
  if (!res.ok) throw new Error(`${method} ${url.replace(API, "")} -> ${res.status} ${json.error?.message || ""}`.trim());
  return json.result;
}

// The account has stores; mockups need the Rad Saturday store id.
async function findStore() {
  const stores = await pf("GET", `${API}/stores`);
  const list = Array.isArray(stores) ? stores : [];
  const rs = list.find((s) => /rad/i.test(s.name || "")) || list[0];
  if (!rs) throw new Error("no Printful store found on this account");
  return rs.id;
}

async function mockupFor(p) {
  const blackM = (p.variants || []).find((v) => v.size === "M");
  if (!blackM) throw new Error(`${p.sku}: no M variant`);
  const pos = p.printfulPosition;
  const created = await pf("POST", `${API}/mockup-generator/create-task/${PRODUCT[p.type]}`, {
    variant_ids: [blackM.variantId],
    format: "jpg",
    files: [{ placement: p.printfulPlacement || "front", image_url: p.printfulFileUrl, position: pos }],
  });
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 3000));
    const task = await pf("GET", `${API}/mockup-generator/task?task_key=${encodeURIComponent(created.task_key)}`);
    if (task.status === "failed") throw new Error(`${p.sku}: mockup task failed`);
    if (task.status === "completed") {
      const front = (task.mockups || []).find((m) => m.mockup_url);
      if (!front) throw new Error(`${p.sku}: no mockup returned`);
      return front.mockup_url;
    }
  }
  throw new Error(`${p.sku}: mockup timed out`);
}

fs.mkdirSync(OUT, { recursive: true });
STORE_ID = await findStore();
console.log("fetch-mockups: store found, products to render:", items.length);
let ok = 0;
for (const p of items) {
  await new Promise((r) => setTimeout(r, 4000));
  const file = path.join(OUT, `${p.sku.toLowerCase()}.jpg`);
  try {
    const url = await mockupFor(p);
    const bytes = Buffer.from(await (await fetch(url)).arrayBuffer());
    fs.writeFileSync(file, bytes);
    ok++;
    console.log(`fetch-mockups: ${p.sku} saved (${bytes.length} bytes)`);
  } catch (err) {
    // A failed mockup must not stop the deploy; that product falls back to the print art.
    console.warn(`fetch-mockups: ${err.message}`);
  }
}
console.log(`fetch-mockups: ${ok}/${items.length} mockups saved`);
