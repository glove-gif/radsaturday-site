// Checks a Game Volume 1 unlock code without calling Stripe. POST { code }.
import { signFor, signSecret } from "./game-unlock.js";

export default function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ ok: false, error: "method_not_allowed" });
    return;
  }
  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = null; } }
  const code = String(body?.code || "").trim();
  if (code.length > 300 || !code.includes(".")) {
    res.status(200).json({ ok: false });
    return;
  }
  const i = code.lastIndexOf(".");
  const sessionId = code.slice(0, i);
  const sig = code.slice(i + 1);
  const good = Boolean(signSecret()) && /^cs_[A-Za-z0-9_]{5,200}$/.test(sessionId) && sig === signFor(sessionId);
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({ ok: good });
}
