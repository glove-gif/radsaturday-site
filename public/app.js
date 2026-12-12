// Rad Saturday front end: video player, library filter, feed filter, live stats.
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

  // ---------- count-up numbers ----------
  function countUp(el) {
    var target = Number(el.getAttribute("data-count")) || 0;
    if (reduce || !target) { el.textContent = target.toLocaleString("en-US"); return; }
    var start = null, dur = 900;
    function step(ts) {
      if (start === null) start = ts;
      var p = Math.min((ts - start) / dur, 1);
      el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3))).toLocaleString("en-US");
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  var counters = document.querySelectorAll("[data-count]");
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { countUp(en.target); io.unobserve(en.target); } });
    }, { threshold: 0.4 });
    counters.forEach(function (c) { io.observe(c); });
  } else {
    counters.forEach(countUp);
  }

  // ---------- live stats: swap in numbers only when every platform came back ----------
  function setLive(data) {
    if (!data || !data.ok || !Array.isArray(data.platforms)) return;
    var got = data.platforms.filter(function (p) { return p.ok; });
    if (got.length !== data.platforms.length) return; // all or nothing
    data.platforms.forEach(function (p) {
      if (!p.followers) return; // a zero count is a bad read: keep the old number
      document.querySelectorAll('[data-live-platform="' + p.platform + '"]').forEach(function (el) {
        el.setAttribute("data-count", String(p.followers));
        el.textContent = p.followers.toLocaleString("en-US");
      });
    });
    var up = document.getElementById("updated");
    if (up && data.asOf) up.textContent = "Live · updated " + new Date(data.asOf).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
    var pill = document.getElementById("updated");
    if (pill) pill.classList.add("live");
  }
  if (window.fetch) {
    fetch("/api/stats", { headers: { accept: "application/json" } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(setLive)
      .catch(function () { /* keep the baked-in numbers */ });
  }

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
})();
