// Rad Saturday front end: video player, library filter, feed filter, 
(function () {
  "use strict";
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var PAGE = window.matchMedia && window.matchMedia("(max-width: 520px)").matches ? 6 : 12;
  var BYID = window.RS_BYID || {};

  // ---------- player (YouTube privacy-enhanced embed inside a dialog) ----------
  var dlg = document.getElementById("player");
  var slot = document.getElementById("playerSlot");
  var titleEl = document.getElementById("playerTitle");
  var openEl = document.getElementById("playerOpen");

  function openVideo(id) {
    if (!dlg || !/^[A-Za-z0-9_-]{11}$/.test(id)) return;
    titleEl.textContent = BYID[id] || "";
    openEl.href = "https://www.youtube.com/watch?v=" + id;
    slot.innerHTML = "";
    var f = document.createElement("iframe");
    f.src = "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1&rel=0";
    f.allow = "autoplay; encrypted-media; picture-in-picture";
    f.allowFullscreen = true;
    f.title = BYID[id] || "Video";
    slot.appendChild(f);
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
  }
  function closeVideo() {
    if (!dlg) return;
    slot.innerHTML = ""; // removing the iframe stops audio
    if (dlg.close) dlg.close(); else dlg.removeAttribute("open");
  }
  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-video]");
    if (t) { e.preventDefault(); openVideo(t.getAttribute("data-video")); }
  });
  var closeBtn = document.getElementById("playerClose");
  if (closeBtn) closeBtn.addEventListener("click", closeVideo);
  if (dlg) {
    dlg.addEventListener("click", function (e) { if (e.target === dlg) closeVideo(); });
    dlg.addEventListener("close", function () { slot.innerHTML = ""; });
  }

  // ---------- library: filter tabs + show more ----------
  var libTabs = document.querySelectorAll("#library [data-filter]");
  var cells = Array.prototype.slice.call(document.querySelectorAll("#libGrid .cell"));
  var more = document.getElementById("libMore");
  var less = document.getElementById("libLess");
  var counter = document.getElementById("libCounter");
  var filter = "all";
  var shown = PAGE;

  function renderLib() {
    var matches = cells.filter(function (c) { return filter === "all" || c.getAttribute("data-cat") === filter; });
    cells.forEach(function (c) { c.hidden = true; });
    matches.slice(0, shown).forEach(function (c) { c.hidden = false; });
    if (counter) counter.textContent = "Showing " + Math.min(shown, matches.length) + " of " + matches.length;
    var remaining = matches.length - shown;
    if (more) {
      more.hidden = remaining <= 0;
      // never leave a single orphan: if only 1-2 remain, show them all
      var next = remaining <= 2 ? remaining : Math.min(PAGE, remaining);
      more.textContent = "Show " + next + " more";
      more.onclick = function () { shown += next; renderLib(); };
    }
    if (less) less.hidden = shown <= PAGE;
  }
  libTabs.forEach(function (tab) {
    tab.addEventListener("click", function () {
      filter = tab.getAttribute("data-filter");
      shown = PAGE;
      libTabs.forEach(function (t) { var on = t === tab; t.classList.toggle("on", on); t.setAttribute("aria-selected", on); });
      renderLib();
    });
  });
  if (less) less.addEventListener("click", function () { shown = PAGE; renderLib(); });
  if (cells.length) renderLib();

  // ---------- feed: platform filter ----------
  document.querySelectorAll("[data-pfilter]").forEach(function (tab) {
    tab.addEventListener("click", function () {
      var p = tab.getAttribute("data-pfilter");
      document.querySelectorAll("[data-pfilter]").forEach(function (t) { var on = t === tab; t.classList.toggle("on", on); t.setAttribute("aria-selected", on); });
      document.querySelectorAll("#feedRow .fcard").forEach(function (c) {
        c.hidden = !(p === "all" || c.getAttribute("data-platform") === p);
      });
    });
  });

  // ---------- feed: fetch the live feed when the API is configured ----------
  var feedRow = document.getElementById("feedRow");
  if (feedRow && window.fetch) {
    fetch("/api/feed", { headers: { accept: "application/json" } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (!data || !data.ok || !Array.isArray(data.items) || !data.items.length) return;
        feedRow.innerHTML = "";
        data.items.slice(0, 12).forEach(function (it) {
          var a = document.createElement("a");
          a.className = "fcard";
          a.href = it.url;
          a.target = "_blank";
          a.rel = "noopener";
          a.setAttribute("data-platform", it.platform);
          a.innerHTML = '<span class="fthumb">' + (it.thumbnail ? '<img src="' + it.thumbnail.replace(/"/g, "") + '" alt="" loading="lazy" width="320" height="180">' : '<span class="fph">' + (it.platform || "•").slice(0, 1).toUpperCase() + "</span>") + '</span><span class="fplat"></span><span class="vtitle"></span>';
          a.querySelector(".fplat").textContent = it.platformLabel || it.platform;
          a.querySelector(".vtitle").textContent = it.title || "";
          feedRow.appendChild(a);
        });
      })
      .catch(function () { /* keep the baked-in feed */ });
  }
  // ---------- buy: start Stripe Checkout for one item ----------
  document.addEventListener("click", function (e) {
    var btn = e.target.closest && e.target.closest("[data-buy]");
    if (!btn) return;
    var card = btn.closest(".product");
    var err = card && card.querySelector(".buy-error");
    var sizeSel = card && card.querySelector("[data-size]");
    var size = sizeSel ? sizeSel.value : "";
    if (sizeSel && !size) {
      if (err) { err.textContent = "Pick a size first."; err.hidden = false; }
      return;
    }
    btn.disabled = true;
    if (err) err.hidden = true;
    fetch("/api/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sku: btn.getAttribute("data-buy"), size: size, quantity: 1 }) })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        if (res.ok && res.d.url) { window.location.href = res.d.url; return; }
        throw new Error("unavailable");
      })
      .catch(function () {
        btn.disabled = false;
        if (err) { err.textContent = "Checkout is not open yet. Please try again soon."; err.hidden = false; }
      });
  });
})();
