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
  // ---------- product view: art, zoom, sizes and buy ----------
  var pdpEl = document.getElementById("pdp");
  var pdpDataEl = document.getElementById("pdp-data");
  var PDP = [];
  try { PDP = pdpDataEl ? JSON.parse(pdpDataEl.textContent) : []; } catch (err) { PDP = []; }
  var pdpSel = null; // currently shown product
  function findPdp(sku) {
    for (var i = 0; i < PDP.length; i++) { if (PDP[i].sku === sku) return PDP[i]; }
    return null;
  }
  function money(cents) { return "$" + (cents / 100).toFixed(2); }
  function renderChart(chart) {
    var box = document.getElementById("pdpChart");
    box.innerHTML = "";
    if (!chart || !chart.rows || !chart.rows.length) { box.hidden = true; return; }
    var cap = document.createElement("p");
    cap.className = "small";
    cap.textContent = "Size guide (" + (chart.unit === "in" ? "inches" : chart.unit) + "). " + chart.source;
    var table = document.createElement("table");
    var head = document.createElement("tr");
    chart.columns.forEach(function (c) { var th = document.createElement("th"); th.scope = "col"; th.textContent = c; head.appendChild(th); });
    var thead = document.createElement("thead"); thead.appendChild(head); table.appendChild(thead);
    var tbody = document.createElement("tbody");
    chart.rows.forEach(function (r) {
      var tr = document.createElement("tr");
      r.forEach(function (cell) { var td = document.createElement("td"); td.textContent = cell; tr.appendChild(td); });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    var wrap = document.createElement("div");
    wrap.className = "chart-scroll";
    wrap.appendChild(table);
    box.appendChild(cap); box.appendChild(wrap);
    box.hidden = false;
  }
  function showPdpPicture(mode) {
    var p = pdpSel;
    var img = document.getElementById("pdpImg");
    var useMock = mode === "mock" && p.mockup;
    var src = useMock ? p.mockup : p.img;
    img.src = src.src; img.alt = src.alt || "";
    img.width = src.width; img.height = src.height;
    document.getElementById("pdpCap").textContent = useMock
      ? "Flat shirt mockup, not a photo. Tap to zoom."
      : "Print art. Tap to zoom.";
    document.getElementById("pdpShowMock").hidden = !p.mockup;
    document.getElementById("pdpShowMock").className = useMock ? "on" : "";
    document.getElementById("pdpShowMock").setAttribute("aria-pressed", useMock ? "true" : "false");
    document.getElementById("pdpShowArt").className = useMock ? "" : "on";
    document.getElementById("pdpShowArt").setAttribute("aria-pressed", useMock ? "false" : "true");
    document.getElementById("pdpArt").classList.remove("zoomed");
  }
  document.getElementById("pdpShowMock").addEventListener("click", function () { showPdpPicture("mock"); });
  document.getElementById("pdpShowArt").addEventListener("click", function () { showPdpPicture("art"); });
  function openPdp(p) {
    pdpSel = p;
    showPdpPicture(p.mockup ? "mock" : "art");
    document.getElementById("pdpTitle").textContent = p.name;
    document.getElementById("pdpBlurb").textContent = p.blurb;
    document.getElementById("pdpPrice").textContent = p.price;
    document.getElementById("pdpArt").classList.remove("zoomed");
    var row = document.getElementById("pdpSizes");
    row.innerHTML = "";
    var sized = p.variants && p.variants.length > 0;
    document.querySelector("#pdp .sizes").hidden = !sized;
    renderChart(p.sizeChart);
    if (sized) {
      p.variants.forEach(function (v, i) {
        var id = "pdp-size-" + i;
        var input = document.createElement("input");
        input.type = "radio"; input.name = "pdp-size"; input.id = id; input.value = v.size;
        if (p.variants.length === 1) input.checked = true;
        var label = document.createElement("label");
        label.setAttribute("for", id);
        label.appendChild(document.createTextNode(v.size));
        var small = document.createElement("small");
        small.textContent = money(p.priceCents + v.upchargeCents);
        label.appendChild(small);
        row.appendChild(input); row.appendChild(label);
      });
    }
    document.getElementById("pdpErr").hidden = true;
    document.getElementById("pdpBuy").disabled = false;
    if (pdpEl.showModal) pdpEl.showModal(); else pdpEl.setAttribute("open", "");
  }
  document.addEventListener("click", function (e) {
    var v = e.target.closest && e.target.closest("[data-view]");
    if (!v) return;
    var p = findPdp(v.getAttribute("data-view"));
    if (p) openPdp(p);
  });
  if (pdpEl) {
    document.getElementById("pdpClose").addEventListener("click", function () {
      if (pdpEl.close) pdpEl.close(); else pdpEl.removeAttribute("open");
    });
    document.getElementById("pdpArt").addEventListener("click", function () {
      this.classList.toggle("zoomed");
    });
    document.getElementById("pdpBuy").addEventListener("click", function () {
      if (!pdpSel) return;
      var err = document.getElementById("pdpErr");
      var checked = document.querySelector("#pdpSizes input:checked");
      var size = checked ? checked.value : "";
      if (pdpSel.variants && pdpSel.variants.length && !size) {
        err.textContent = "Pick a size first."; err.hidden = false; return;
      }
      var btn = this;
      btn.disabled = true; err.hidden = true;
      fetch("/api/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sku: pdpSel.sku, size: size, quantity: 1 }) })
        .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
        .then(function (res) {
          if (res.ok && res.d.url) { window.location.href = res.d.url; return; }
          throw new Error("unavailable");
        })
        .catch(function () {
          btn.disabled = false;
          err.textContent = "Checkout is not open yet. Please try again soon."; err.hidden = false;
        });
    });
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
