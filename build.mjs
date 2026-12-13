// Rad Saturday site build: reads content/*.json, validates it, writes dist/.
// Zero dependencies. Run: node build.mjs
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL(".", import.meta.url).pathname;
const DIST = join(ROOT, "dist");
const read = (f) => JSON.parse(readFileSync(join(ROOT, "content", f), "utf8"));

const settings = read("settings.json");
const home = read("home.json");
const stats = read("stats.json");
const videosFile = read("videos.json");
const feed = read("feed.json");
const merch = read("merch.json");
// Real Printful mockups, fetched by scripts/fetch-mockups.mjs at build time.
// A product gets a mockup only when its file exists; otherwise it shows its print art.
for (const p of merch.items || merch) {
  const rel = "/img/mockups/" + p.sku.toLowerCase() + ".jpg";
  if ((p.type === "tee" || p.type === "hoodie") && existsSync(join(ROOT, "public", rel))) {
    p.mockup = { src: rel, alt: p.name + ", shown on a black " + p.type + ". Printful mockup.", width: 1000, height: 1000 };
  }
}
const faqs = read("faqs.json");

// ---------- validation: stop the build with a plain list of problems ----------
const errors = [];
const need = (v, label) => { if (v === undefined || v === null || v === "") errors.push(`${label} is empty`); };
need(settings.name, "settings.json: name");
need(settings.url, "settings.json: url");
for (const [k, v] of Object.entries(settings.socials)) {
  if (v && !v.startsWith("https://")) errors.push(`settings.json: ${k} link must start with https://`);
}
if (settings.shopUrl && !settings.shopUrl.startsWith("https://")) errors.push("settings.json: shopUrl must start with https://");
const ytId = /^[A-Za-z0-9_-]{11}$/;
const seen = new Set();
for (const v of videosFile.videos) {
  if (!ytId.test(v.id)) errors.push(`videos.json: "${v.id}" does not look like a YouTube ID`);
  if (seen.has(v.id)) errors.push(`videos.json: duplicate video ID ${v.id}`);
  seen.add(v.id);
}
const videoIds = new Set(videosFile.videos.map((v) => v.id));
if (!videoIds.has(home.heroVideo)) errors.push("home.json: heroVideo must exist in videos.json");
for (const id of home.startHere) if (!videoIds.has(id)) errors.push(`home.json: startHere ${id} is not in videos.json`);
for (const it of feed.items) if (!String(it.url).startsWith("https://")) errors.push("feed.json: every feed url must start with https://");
for (const p of merch.items) {
  if (p.shopUrl && !p.shopUrl.startsWith("https://")) errors.push(`merch.json: ${p.sku} shopUrl must start with https://`);
  if (p.artChecked) {
    for (const img of p.images || []) {
      if (!existsSync(join(ROOT, "public", img.src))) errors.push(`merch.json: ${p.sku} image missing: ${img.src}`);
    }
    if (!(p.images || []).length) errors.push(`merch.json: ${p.sku} is artChecked but has no images`);
  }
  if (p.variants !== undefined) {
    const seen = new Set();
    if (!Array.isArray(p.variants) || !p.variants.length) errors.push(`merch.json: ${p.sku} variants must be a non-empty list`);
    else for (const v of p.variants) {
      if (!v.size || seen.has(v.size)) errors.push(`merch.json: ${p.sku} variant size missing or repeated: ${v.size}`);
      if (!Number.isInteger(v.variantId)) errors.push(`merch.json: ${p.sku} variant ${v.size} needs an integer variantId`);
      if (!Number.isInteger(v.upchargeCents) || v.upchargeCents < 0) errors.push(`merch.json: ${p.sku} variant ${v.size} needs upchargeCents of 0 or more`);
      seen.add(v.size);
    }
  }
  if (p.printfulPosition !== undefined) {
    const pos = p.printfulPosition;
    if (!(pos.width > 0 && pos.height > 0 && pos.width <= pos.area_width && pos.height <= pos.area_height))
      errors.push(`merch.json: ${p.sku} printfulPosition must fit inside its print area`);
    const img = (p.images || [])[0];
    // Printful positions are pixels at 150 DPI, so the art prints at >= 150 DPI only if it is at least as wide as the placement.
    if (img && pos.width > img.width) errors.push(`merch.json: ${p.sku} placed wider than its source art (would print below 150 DPI)`);
  }
}
if (errors.length) {
  console.error("\n✖ Build stopped. Fix these and rebuild:\n");
  for (const e of errors) console.error("  • " + e);
  console.error("\nThe live site was not changed.\n");
  process.exit(1);
}

// ---------- helpers ----------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n) => Number(n || 0).toLocaleString("en-US");
const short = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + "M" : n >= 1e3 ? (n / 1e3).toFixed(1) + "K" : String(n || 0));
const ytThumb = (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
const enabledVideos = videosFile.videos.filter((v) => v.enabled);
const byId = Object.fromEntries(videosFile.videos.map((v) => [v.id, v]));
const topVideos = [...enabledVideos].sort((a, b) => (b.views || 0) - (a.views || 0));
const platformLabel = { youtube: "YouTube", tiktok: "TikTok", instagram: "Instagram", facebook: "Facebook" };
const platformIcon = { youtube: "▶", tiktok: "♪", instagram: "◎", facebook: "f" };
const year = new Date().getFullYear();

const spark = (data) => {
  if (!data || data.length < 2) return "";
  const w = 120, h = 36, max = Math.max(...data, 1), step = w / (data.length - 1);
  const pts = data.map((v, i) => [i * step, h - (v / max) * (h - 4) - 2]);
  const line = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" aria-hidden="true" preserveAspectRatio="none"><path d="${line} L${w} ${h} L0 ${h}Z" class="spark-area"/><path d="${line}" class="spark-line" fill="none"/></svg>`;
};

// ---------- sections ----------
const nav = `
<header class="nav" id="top">
  <a class="brand" href="#top" aria-label="${esc(settings.name)} home"><span class="logo">RAD<span>SATURDAY</span></span></a>
  <nav class="links" aria-label="Main">
    <a href="#watch">Watch</a><a href="#shop">Shop</a><a href="#feed">Feed</a><a href="#faq">FAQ</a>
  </nav>
  <a class="btn btn-sm" href="${esc(settings.socials.youtube)}" target="_blank" rel="noopener">Subscribe</a>
</header>`;

const hero = `
<section class="hero">
  <div class="hero-copy">
    <p class="pill"><span class="dot"></span>${esc(home.badge)}</p>
    <h1><span>${esc(home.headline[0])}</span> <span class="grad">${esc(home.headline[1])}</span></h1>
    <p class="intro">${esc(home.intro)}</p>
    <div class="cta-row">
      <a class="btn" href="#shop">Shop the drop</a>
      <a class="btn btn-ghost" href="#watch">Watch the latest</a>
    </div>
    <div class="chips" aria-label="Start here">
      <span class="chip-label">Start here:</span>
      ${home.startHere.map((id) => `<button class="chip" data-video="${esc(id)}">${esc(byId[id]?.title || id)}</button>`).join("")}
    </div>
  </div>
  <div class="hero-media">
    <div class="tv">
      <div class="tv-screen">
        <div class="tv-badge">★ FEATURED</div>
        <button class="tv-play" data-video="${esc(home.heroVideo)}" aria-label="Play ${esc(byId[home.heroVideo]?.title || "featured video")}">
          <img src="${ytThumb(home.heroVideo)}" alt="" loading="eager" width="480" height="360" />
          <span class="play-btn">▶</span>
        </button>
      </div>
      <div class="now">
        <span class="now-label">NOW PLAYING</span>
        <strong>${esc(byId[home.heroVideo]?.title || "")}</strong>
      </div>
    </div>
  </div>
</section>`;

const socialBar = `
<section class="social-bar" aria-label="Follow Rad Saturday">
  <p class="social-lede">Get the new stuff first:</p>
  <div class="social-links">
    ${[["youtube","YouTube","Subscribe"],["tiktok","TikTok","Follow"],["instagram","Instagram","Follow"],["facebook","Facebook","Follow"]].filter(([k]) => settings.socials[k]).map(([k,n,cta]) => `<a class="social-btn social-${k}" href="${esc(settings.socials[k])}" target="_blank" rel="noopener"><span class="plat-icon">${platformIcon[k] || "•"}</span><span>${cta} on ${n}</span></a>`).join("")}
  </div>
</section>`;

const videoCard = (v, extra = "") => `
<button class="vcard ${extra}" data-video="${esc(v.id)}" aria-label="Play ${esc(v.title)}">
  <span class="vthumb"><img src="${ytThumb(v.id)}" alt="" loading="lazy" width="480" height="360" /><span class="play-btn sm">▶</span></span>
  <span class="vtitle">${esc(v.title)}</span>
</button>`;

const mostWatched = `
<section class="section" id="watch">
  <p class="eyebrow">${esc(home.sections.mostWatched.eyebrow)}</p>
  <h2>${esc(home.sections.mostWatched.heading)}</h2>
  <div class="row" role="list">${topVideos.slice(0, 8).map((v) => `<div role="listitem">${videoCard(v)}</div>`).join("")}</div>
</section>`;

const library = `
<section class="section" id="library">
  <p class="eyebrow">${esc(home.sections.library.eyebrow)}</p>
  <h2>${esc(home.sections.library.heading)}</h2>
  <div class="tabs" role="tablist">
    ${home.libraryFilters.map((f, i) => `<button role="tab" class="tab${i === 0 ? " on" : ""}" data-filter="${esc(f.id)}" aria-selected="${i === 0}">${esc(f.label)}</button>`).join("")}
  </div>
  <div class="grid" id="libGrid">
    ${enabledVideos.map((v) => `<div class="cell" data-cat="${esc(v.category)}">${videoCard(v)}</div>`).join("")}
  </div>
  <div class="more-row">
    <p class="counter" id="libCounter"></p>
    <button class="btn btn-ghost" id="libMore">Show 12 more</button>
    <button class="btn btn-ghost" id="libLess" hidden>Show less</button>
  </div>
</section>`;

const feedSection = `
<section class="section" id="feed">
  <p class="eyebrow">${esc(home.sections.feed.eyebrow)}</p>
  <h2>${esc(home.sections.feed.heading)}</h2>
  <p class="lede">${esc(home.sections.feed.text)}</p>
  <div class="tabs" role="tablist">
    <button role="tab" class="tab on" data-pfilter="all" aria-selected="true">All</button>
    ${["tiktok","youtube","instagram","facebook"].map((p) => `<button role="tab" class="tab" data-pfilter="${p}" aria-selected="false">${platformLabel[p]}</button>`).join("")}
  </div>
  <div class="row feed-row" id="feedRow" data-feed-updated="${esc(feed.updated)}">
    ${feed.items.map((it) => `
    <a class="fcard" data-platform="${esc(it.platform)}" href="${esc(it.url)}" target="_blank" rel="noopener">
      <span class="fthumb">${it.thumbnail ? `<img src="${esc(it.thumbnail)}" alt="" loading="lazy" width="320" height="180" />` : `<span class="fph">${platformIcon[it.platform]}</span>`}</span>
      <span class="fplat">${esc(platformLabel[it.platform])}</span>
      <span class="vtitle">${esc(it.title)}</span>
    </a>`).join("")}
  </div>
</section>`;

const shopSection = (() => {
  const products = merch.items;
  const body = products.length
    ? `<div class="grid shop-grid">${products.map((p) => `
      <article class="product ${p.status === "live" && (p.shopUrl || (p.priceCents && p.artChecked)) ? "" : "locked"}">
        <div class="pimg">${p.mockup ? `<img src="${esc(p.mockup.src)}" alt="${esc(p.mockup.alt)}" width="${p.mockup.width}" height="${p.mockup.height}" loading="lazy" />` : p.images?.[0] ? `<img src="${esc(p.images[0].src)}" alt="${esc(p.images[0].alt)}" width="${p.images[0].width}" height="${p.images[0].height}" loading="lazy" />` : `<span class="fph">★</span>`}</div>
        <h3>${esc(p.name)}</h3>
        <p>${esc(p.blurb || "")}</p>
        ${p.status === "live" && p.priceCents && p.artChecked && p.variants ? `<label class="size-pick">Size <select data-size>${p.variants.map((v) => `<option value="${esc(v.size)}">${esc(v.size)}${v.upchargeCents ? ` (+$${(v.upchargeCents/100).toFixed(2)})` : ""}</option>`).join("")}</select></label>` : ""}
        <div class="pfoot"><strong>${esc(p.price || "")}</strong>
          ${p.status === "live" && p.priceCents && p.artChecked ? `<button class="btn btn-ghost btn-sm" data-view="${esc(p.sku)}" aria-haspopup="dialog">View</button><button class="btn btn-sm" data-buy="${esc(p.sku)}">Buy · ${(p.priceCents/100).toFixed(2)}</button><p class="buy-error" role="status" hidden></p>` : p.status === "live" && p.shopUrl ? `<a class="btn btn-sm" href="${esc(p.shopUrl)}" target="_blank" rel="noopener">Buy on Artist Shop</a>` : `<span class="soon">Coming soon</span>`}
        </div>
      </article>`).join("")}</div>`
    : `<div class="merch-soon"><span class="badge">${esc(merch.badge)}</span><p>${esc(home.shopEmpty)}</p>
       ${merch.progress.show ? `<div class="progress"><span style="width:${Number(merch.progress.percent) || 0}%"></span></div><small>${esc(merch.progress.label)} · ${Number(merch.progress.percent) || 0}% loaded</small>` : ""}
       <div class="locked-row">${[1,2,3,4].map(() => `<div class="product locked"><div class="pimg"><span class="fph">★</span></div><h3>Coming soon</h3></div>`).join("")}</div></div>`;
  const shopBtn = settings.shopUrl
    ? `<a class="btn" href="${esc(settings.shopUrl)}" target="_blank" rel="noopener">Shop the store</a>`
    : "";
  return `
<section class="section" id="shop">
  <p class="eyebrow">${esc(home.sections.shop.eyebrow)}</p>
  <h2>${esc(home.sections.shop.heading)}</h2>
  <p class="lede">${esc(home.sections.shop.text)}</p>
  <p class="lede small">${esc(merch.copy)}</p>
  ${body}
  <div class="cta-row">${shopBtn}</div>
  <p class="fine">Orders are placed on the Artist Shop page. Rad Saturday is an independent creator and is not affiliated with any brand mentioned in its content.</p>
</section>`;
})();

const follow = `
<section class="section" id="follow">
  <p class="eyebrow">${esc(home.sections.follow.eyebrow)}</p>
  <h2>${esc(home.sections.follow.heading)}</h2>
  <div class="follow-grid">
    ${Object.entries(settings.socials).filter(([, u]) => u).map(([k, u]) => `
    <a class="follow-card" href="${esc(u)}" target="_blank" rel="noopener">
      <span class="plat-icon">${platformIcon[k] || "•"}</span>
      <strong>${esc(platformLabel[k] || k)}</strong>
      <span class="btn btn-sm">${k === "youtube" ? "Subscribe" : "Follow"}</span>
    </a>`).join("")}
  </div>
</section>`;

const how = `
<section class="section" id="how">
  <p class="eyebrow">${esc(home.sections.how.eyebrow)}</p>
  <h2>${esc(home.sections.how.heading)}</h2>
  <ol class="steps">${home.howSteps.map((s, i) => `<li><span class="num">${i + 1}</span><div><strong>${esc(s.title)}</strong><p>${esc(s.text)}</p></div></li>`).join("")}</ol>
</section>`;

const faq = `
<section class="section" id="faq">
  <p class="eyebrow">Questions</p>
  <h2>FAQ</h2>
  <div class="faq">${faqs.items.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("")}</div>
</section>`;

const finalCta = `
<section class="final">
  <h2>${esc(home.finalCta.headline[0])}<br /><span class="grad">${esc(home.finalCta.headline[1])}</span></h2>
  <p>${esc(home.finalCta.text)}</p>
  <a class="btn" href="${esc(settings.socials.youtube)}" target="_blank" rel="noopener">${esc(home.finalCta.button)}</a>
</section>`;

const marquee = `<div class="marquee" aria-hidden="true"><div class="track">${[0,1].map(() => home.marquee.map((w) => `<span>${esc(w)}</span>`).join("")).join("")}</div></div>`;

const footer = `
<footer class="foot">
  <div class="foot-grid">
    <div><span class="logo">RAD<span>SATURDAY</span></span><p>${esc(settings.tagline)}</p></div>
    <div><strong>Watch</strong><a href="${esc(settings.socials.youtube)}" target="_blank" rel="noopener">YouTube</a><a href="${esc(settings.socials.tiktok)}" target="_blank" rel="noopener">TikTok</a></div>
    <div><strong>Follow</strong><a href="${esc(settings.socials.instagram)}" target="_blank" rel="noopener">Instagram</a><a href="${esc(settings.socials.facebook)}" target="_blank" rel="noopener">Facebook</a></div>
    <div><strong>Shop</strong><a href="#shop">Merch</a><a href="#faq">FAQ</a></div>
  </div>
  <p class="copy">© ${year} ${esc(settings.name)}. ${esc(settings.footerCredit)}.</p>
  <p class="copy small">${esc(settings.notAffiliated)}</p>
</footer>`;

// Product view data: live, art-checked items only (same rule as the Buy button).
const pdpItems = merch.items
  .filter((p) => p.status === "live" && p.priceCents && p.artChecked && (p.images || []).length)
  .map((p) => ({
    sku: p.sku, name: p.name, blurb: p.blurb || "", price: p.price || "", priceCents: p.priceCents,
    img: p.images[0], variants: (p.variants || []).map((v) => ({ size: v.size, upchargeCents: v.upchargeCents || 0 })),
    sizeChart: p.sizeChart || null,
    mockup: p.mockup || null,
  }));
const pdpData = JSON.stringify(pdpItems).replace(/</g, "\\u003c");

const pdpDialog = `
<dialog id="pdp" class="pdp" aria-label="Product">
  <div class="player-bar"><span id="pdpTitle"></span><button class="x" id="pdpClose" aria-label="Close">✕</button></div>
  <div class="pdp-body">
    <div class="pdp-views" role="group" aria-label="Picture">
      <button type="button" id="pdpShowMock" class="on" aria-pressed="true">Shirt</button>
      <button type="button" id="pdpShowArt" aria-pressed="false">Print art</button>
    </div>
    <figure class="pdp-art" id="pdpArt">
      <img id="pdpImg" alt="" width="1" height="1" />
      <figcaption class="small" id="pdpCap">Flat shirt mockup. Tap to zoom.</figcaption>
    </figure>
    <div class="pdp-info">
      <p id="pdpBlurb"></p>
      <p class="pdp-price" id="pdpPrice"></p>
      <fieldset class="sizes"><legend>Size</legend><div id="pdpSizes" class="size-row"></div></fieldset>
      <div class="pdp-chart" id="pdpChart" hidden></div>
      <button class="btn" id="pdpBuy" type="button">Buy</button>
      <p class="buy-error" id="pdpErr" role="status" hidden></p>
      <p class="fine">Printed on demand and shipped to you. Rad Saturday is not affiliated with any brand mentioned in its content.</p>
    </div>
  </div>
</dialog>
<script type="application/json" id="pdp-data">${pdpData}</script>`;

const player = `
<dialog id="player" class="player" aria-label="Video player">
  <div class="player-bar"><span id="playerTitle"></span><button class="x" id="playerClose" aria-label="Close">✕</button></div>
  <div class="player-frame"><div id="playerSlot"></div></div>
  <a id="playerOpen" class="btn btn-sm" target="_blank" rel="noopener">Open on YouTube</a>
</dialog>`;

// JSON-LD
const ld = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", name: settings.name, url: settings.url },
    { "@type": "Organization", name: settings.name, url: settings.url, sameAs: Object.values(settings.socials).filter(Boolean) },
    { "@type": "FAQPage", mainEntity: faqs.items.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
  ],
};

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(settings.googleTitle)}</title>
<meta name="description" content="${esc(settings.googleDescription)}" />
<meta property="og:title" content="${esc(settings.googleTitle)}" />
<meta property="og:description" content="${esc(settings.googleDescription)}" />
<meta property="og:type" content="website" />
<meta property="og:url" content="${esc(settings.url)}" />
<meta name="twitter:card" content="summary" />
<link rel="canonical" href="${esc(settings.url)}/" />
<link rel="stylesheet" href="/styles.css" />
<script type="application/ld+json">${JSON.stringify(ld)}</script>
<script>window.va=window.va||function(){(window.vaq=window.vaq||[]).push(arguments)};</script>
<script defer src="/_vercel/insights/script.js"></script>
</head>
<body>
<a class="skip" href="#watch">Skip to content</a>
${nav}
<main>
${hero}
${socialBar}
${mostWatched}
${marquee}
${library}
${feedSection}
${shopSection}
${follow}
${how}
${faq}
${finalCta}
</main>
${footer}
${player}
${pdpDialog}
<script src="/data.js"></script>
<script src="/app.js" defer></script>
</body>
</html>
`;

// ---------- write dist ----------
rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });
cpSync(join(ROOT, "public"), DIST, { recursive: true });
writeFileSync(join(DIST, "index.html"), html);
writeFileSync(join(DIST, "data.js"),
  `window.RS_VIDEOS=${JSON.stringify(enabledVideos.map(({ id, title, views, published, category }) => ({ id, title, views, published, category })))};\n` +
  `window.RS_BYID=${JSON.stringify(Object.fromEntries(videosFile.videos.filter(v=>v.enabled).map((v) => [v.id, v.title])))};\n`);
writeFileSync(join(DIST, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${esc(settings.url)}/</loc></url></urlset>\n`);

console.log(`✔ Built ${enabledVideos.length} videos, ${merch.items.length} products, ${feed.items.length} feed items → dist/`);
