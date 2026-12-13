// Purchase gate for the TV host. The games unlock only with a Game Volume 1 code.
// A code comes from Stripe Checkout (the success page returns here with ?unlock=...)
// or is typed in. The server checks codes; the browser only stores them.
(function () {
  const KEY = "rsGameCode";
  const $ = (id) => document.getElementById(id);
  const buttons = () => Array.from(document.querySelectorAll("[data-game]"));
  window.RS_UNLOCKED = false;

  function setUnlocked(on) {
    window.RS_UNLOCKED = on;
    buttons().forEach((b) => { b.disabled = !on; });
    $("gate").hidden = on;
    $("gateOk").hidden = !on;
  }
  function warn(msg) { $("gateMsg").textContent = msg || ""; }

  async function verify(code) {
    const r = await fetch("/api/game-verify", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: code }),
    });
    const j = await r.json().catch(() => ({}));
    return !!j.ok;
  }

  async function redeemSession(sessionId) {
    const r = await fetch("/api/game-unlock?session_id=" + encodeURIComponent(sessionId));
    const j = await r.json().catch(() => ({}));
    return j.ok ? j.code : null;
  }

  async function accept(code) {
    if (!code) return false;
    if (await verify(code)) {
      localStorage.setItem(KEY, code.trim());
      setUnlocked(true);
      warn("");
      return true;
    }
    return false;
  }

  async function init() {
    setUnlocked(false);
    const params = new URLSearchParams(location.search);
    const session = params.get("unlock");
    if (session) {
      const code = await redeemSession(session).catch(() => null);
      history.replaceState(null, "", location.pathname);
      if (code && (await accept(code))) return;
      warn("We could not confirm that purchase yet. If you just paid, wait a moment and reload, or enter your code below.");
    }
    const saved = localStorage.getItem(KEY);
    if (saved && (await accept(saved))) return;
    localStorage.removeItem(KEY);
  }

  $("buy").addEventListener("click", async () => {
    $("buy").disabled = true;
    const r = await fetch("/api/game-checkout", { method: "POST" }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (j.ok && j.url) { location.href = j.url; return; }
    $("buy").disabled = false;
    warn("Checkout is not available right now. Try again in a little while.");
  });
  $("redeem").addEventListener("click", async () => {
    const code = $("code").value.trim();
    if (!(await accept(code))) warn("That code did not match. Check it and try again.");
  });

  init();
})();
