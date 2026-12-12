# Rad Saturday website: build brief for Claude Code

Build a one-page retro lifestyle website for **Rad Saturday**, an 80s/90s pop culture brand (video games, cartoons, toys, Saturday mornings). The site has four jobs:

1. **Shop:** sell merchandise made from original designs. Products are sold through **Artist Shops** (Aaron is already logged in there).
2. **Feed:** show the latest posts and videos from TikTok, YouTube, Instagram and Facebook.
3. **Brand:** feel like a retro lifestyle label, not a YouTube channel page.
4. **Stats:** show live follower and view numbers, with a baked-in fallback.

This brief is based on the Diode Creative Media creator blueprint (`cjfastplay.com`). Reuse its structure: one static page, a Node build script, one serverless stats function, and Pages CMS for editing. Change the look, the shop and the feed as described below.

Do not invent facts about the brand, products, prices or numbers. If a value is missing, use the placeholder in `content/` and list it in the final report.

---

## 0. Legal guardrails (non-negotiable)

Everything on the site and in the shop must be legal to use and sell. Build to these rules, not around them.

1. **No third-party IP anywhere.** That includes characters, logos, names, slogans, show or game titles, character likenesses, music, fonts without a commercial license, and stock or web images without a commercial license. Artist Shops does not allow designs that contain third-party IP, and it does not allow trademarks you don't own to be used to refer to your artwork. (Source: [Artist Shops licensed properties guidelines](https://artistshopshelp.threadless.com/article/24-can-i-use-licensed-properties-in-my-artist-shop-designs).)
2. **Repeat violations can cost the shop.** Artist Shops can remove designs and may withhold payment or close a shop after repeat offenses. (Source: [Threadless abuse policy](https://support.threadless.com/article/1100-abuse-of-threadless-terms-conditions).) Treat any single violation as a shop-level risk.
3. **Product names, SKUs, tags, alt text, meta tags and product descriptions** must not use trademarked names (for example a game or cartoon title) to describe or promote a product. Use neutral descriptions ("retro 90s arcade tee", "pixel-art hoodie").
4. **Video titles, descriptions and on-screen text** that name brands or characters are a separate question. Flag any existing or planned title that names a third-party trademark for Aaron to review. Don't quietly change or remove existing content.
5. **Trademark clearance for the "Rad Saturday" name** should happen before merchandise goes on sale under that name. Run a USPTO search and ask an IP attorney to review the name and the logo. Claude Code should not declare the name cleared.
6. **Original art only**, made by Aaron in ChatGPT or Firefly (see §7). Don't use the original art from any other creator, a screenshot or a photo of a real person.
7. **AI-generated art and ownership.** OpenAI's terms say users own the output, and OpenAI assigns its rights in output to the user. (Source: [OpenAI Terms of Use](https://www.openai.com/policies/terms-of-use/).) But whether AI-made images get copyright protection is legally unsettled, so someone else could copy a design and copyright may not stop them. Because of this, treat the brand name and logo as the protected assets, and keep the designs themselves free of anything that could be mistaken for someone else's work. Check the ChatGPT terms again on the day you publish a design.
8. **No OpenAI or ChatGPT branding** on the site, the art or the product listings.
9. **Fonts, icons, music and sound effects** must have a license that covers commercial use and merchandise. Keep a `LICENSES.md` file with the source and license for each one. Only use fonts and sounds whose license allows commercial use.
10. **Not legal advice.** This brief is a checklist, not a legal opinion. Aaron should have an IP attorney review the brand name, logo and the first products before launch.

Claude Code must add the checks in §7 and §11 to the build. A product with unchecked art, or a missing license entry, must not be marked live.

---

## 1. Channels and accounts (known facts)

| Platform | Handle / URL | Notes |
|---|---|---|
| YouTube | Rad Saturday, @radsaturday | Brand account owned by boomsquadbuddies@gmail.com. Channel ID `UCrNEblUo__z17FFIrx7v6GQ`. |
| TikTok | @radsaturday | Connected to Upload-Post. Check the connected handle before any reconnect. |
| Instagram | @radsaturdayretro | @radsaturday is held by Instagram. |
| Facebook | facebook.com/radsaturday | Page ID `1561239240396119`. |
| Upload-Post | profile `radsaturday` | All four platforms connected. Used for live stats and the feed. |

Domain candidates, **not yet bought**: `radsaturday.com`, `radsaturday.tv`, `radrerun.com`. Set the domain in `content/settings.json`. Do not buy a domain without Aaron's approval.

Narration and video are made by a separate pipeline (not this repo). This site only reads the published results.

---

## 2. Brand system

Proposed palette. Confirm it with Aaron or pull it from the logo:

```css
:root{
  --bg:#14081f;        /* night-arcade purple-black */
  --bg-2:#1e0f2e;
  --card:#22103a;
  --ink:#fff4e0;       /* cream, like a 90s box insert */
  --mute:#d9c4f0;
  --pink:#ff2d95;      /* hot pink */
  --cyan:#00e5ff;      /* cyan */
  --sun:#ffd23f;       /* sunset yellow */
  --grad:linear-gradient(100deg,var(--pink),var(--sun));  /* the one action color */
  --display:"Bungee",Impact,system-ui,sans-serif;          /* chunky headlines */
  --pixel:"Press Start 2P",monospace;                       /* small labels only */
  --body:"Outfit",system-ui,sans-serif;
}
```

Retro signatures (use with restraint):
- Subtle scanline and CRT overlay on the hero. Turn it off under `prefers-reduced-motion`.
- Chunky drop shadows in pink and cyan on cards and buttons.
- Pixel-font section tags (for example `▶ NOW PLAYING`, `★ SHOP`).
- A "VHS tracking" flicker on the logo at most once per page load.
- Rounded "cassette" corners on product cards.

Fonts: self-host the `.woff2` files (from `@fontsource`). Do not load fonts from third-party CDNs.

---

## 3. Stack

Use the blueprint stack:

- `build.mjs`: plain Node, zero dependencies. Reads `content/*.json`, validates it and writes `dist/`.
- `public/`: `styles.css`, `app.js`, `404.html`, `robots.txt`, `sitemap.xml`, fonts, images and media.
- `api/stats.js`: Vercel serverless function. Reads Upload-Post analytics for profile `radsaturday` (YouTube, Instagram, TikTok, Facebook). Cached 1 hour.
- `api/feed.js`: Vercel serverless function. Returns the latest posts from each platform (see §5). Cached 1 hour.
- `vercel.json`: build command, output dir, security headers, caching.
- `.pages.yml`: Pages CMS config.
- Hosting: Vercel. Code: private GitHub repo `radsaturdaysite`. Analytics: Vercel Web Analytics.

Environment variables (set in Vercel, never in the repo):
- `UPLOAD_POST_API_KEY`
- `UPLOAD_POST_PROFILE=radsaturday`

---

## 4. Page sections (top to bottom)

| # | Section | Content |
|---|---|---|
| 1 | Nav | Logo, links (Watch, Shop, Feed, About, FAQ), **Shop** button. Collapse links at ≤920px. |
| 2 | Hero | Headline (second line in gradient). Intro line. Buttons: **Shop the drop** and **Watch the latest**. Right side: the most-watched Short loop in a retro TV frame. |
| 3 | Stat strip | Four count-up numbers from `api/stats` with a fallback. Example: followers across platforms, YouTube views, 30-day views. |
| 4 | Shop preview | Four product cards. Full shop is at #shop. |
| 5 | Latest from the channels | Feed cards from all four platforms (see §5). Filter tabs: All / TikTok / YouTube / Instagram / Facebook. |
| 6 | Video library | Filter tabs (All / Quick quizzes / Long-form / Shorts / Retro gaming). 12 items, then **Show 12 more**. Click opens the YouTube player (`youtube-nocookie.com`) in a `<dialog>`. |
| 7 | Marquee | Outline words: "GAMES · CARTOONS · TOYS · SATURDAY MORNINGS · 1989 · RAD". |
| 8 | Shop (`#shop`) | Full product grid from `content/merch.json` (see §6). |
| 9 | Follow | One card per platform with a Follow button. |
| 10 | About / "How it's made" | Three steps. Include the rule: "Original designs. No licensed characters." |
| 11 | FAQ | `<details>` accordions. Output FAQPage schema. Include shipping and returns, with real answers from Artist Shops. |
| 12 | Final CTA | Subscribe on YouTube, follow on TikTok. |
| 13 | Footer | Logo, links, "Retro lifestyle, made in the 90s spirit." © year, "Site designed by Diode Creative Media". |

Mobile rules:
- Hero: headline, then the video, then the buttons.
- Feed and shop rows swipe horizontally on phones.
- Check at 360×740, 390×844 and 768px. No horizontal scroll.

---

## 5. Feed (TikTok, YouTube, Instagram, Facebook)

Goal: visitors see the latest posts without leaving the site, and each card links to the original post.

- `api/feed.js` calls Upload-Post for profile `radsaturday` and returns up to 6 recent posts per platform: `{platform, title, thumbnail, url, publishedAt}`.
- **Check the Upload-Post docs for the recent-posts endpoint before writing this.** Use the history or media endpoint that returns published posts. If no endpoint returns thumbnails and URLs, fall back to a weekly sync into `content/feed.json`, the same way the blueprint syncs `videos.json`.
- Do not embed TikTok, Instagram or Facebook iframes. Their scripts conflict with the strict CSP. Show a thumbnail card that opens the original post in a new tab.
- YouTube videos can open in the in-page player (§4 section 6).
- Thumbnails from TikTok, Instagram and Facebook must load from an allowed host. Copy them to `public/img/feed/` during the weekly sync, or add the exact CDN hosts to `img-src`. Do not use `*`.
- Show a "Live" pill when the feed loads. If it fails, show the last synced `feed.json`. Never show an empty section.

---

## 6. Shop (Artist Shops)

**How the integration works, and its limits:** Artist Shops does not offer a full custom-storefront integration. Customers complete orders on the Artist Shop pages. The supported way to link is a button on your own site that goes to the shop, styled to match. The site therefore:

1. Shows each product as a card with its own image, name, short line and price (from `content/merch.json`).
2. Each card has a **Buy on Artist Shop** button. It opens the product's Artist Shop URL in a new tab.
3. The **Shop the drop** button in the hero and nav links to the Artist Shop storefront URL (set in `settings.json` as `shopUrl`).
4. Checkout is allowed only as a Stripe Checkout session started by api/checkout.js, with prices read from content/merch.json on the server. Stripe and Printful accounts, keys and payout details are set by Aaron in Vercel and their dashboards, never in the repo or in chat. Orders are fulfilled by Printful on its free plan. The site stores no card data and runs no cart beyond one item per session. Artist Shops is no longer used for Rad Saturday products.

If a product has no URL yet, show the card as **Coming soon** with a notify link, and keep the card visible so the grid does not shift.

Per product, `content/merch.json` holds:
- `sku`, `name`, `type` (tee, hoodie, sticker, cap, mug, poster), `price`, `shopUrl`, `status` (`live` | `coming-soon`)
- `images[]` (`public/img/merch/<sku>-1.webp`, with alt text)
- `specs`: the print-area and file requirements from the product's Artist Shop editor (see §7)

---

## 7. Design workflow (product art)

Aaron makes the art in **ChatGPT**, with Adobe Firefly as the backup. Claude Code does not generate art. It prepares the files and the spec checks.

**Before any art is made, for each product:**
1. Open the product in the Artist Shop editor (Aaron is logged in). Record the print area size, file type, colors and any transparency rule in `content/product-specs.json`.
2. Make the art to that spec. Use a transparent background if the product needs one.

**Prompt rules (to paste into ChatGPT):**
- Original retro-inspired design only. Describe the vibe and the shapes, not the characters.
- No licensed characters, logos or names, and no lookalikes of them. Do not name, describe or depict TMNT, Ghostbusters, Mario, Nintendo, Cabbage Patch, Furby, Game Boy, Tamagotchi or any other trademark, and do not describe a character in a way that points to one. Generic retro motifs are fine (cassettes, arcade cabinets, neon grids, boomboxes, a generic pixel sun). When in doubt, leave it out.
- No real people's faces or photos.
- Text on the art is short, original and checked for spelling.
- Set the aspect ratio to the spec. Use no watermarks.

**Files:** download from ChatGPT to `~/Downloads`, then stage the files. Save them as `public/img/merch/<sku>-<n>.webp` after a size check against the spec. If an image is too small for the print area, say so and do not upscale it silently.

**Before publishing any product:** check the art against the spec and the IP rules above. Record the check in `content/merch.json` as `artChecked: true`.

---

## 8. Content model

Every word, link, image and number comes from `content/*.json`. Nothing is hard-coded in the page.

| File | Holds |
|---|---|
| `settings.json` | name, handle, URL, shopUrl, Google title/description, social links, footer credit |
| `home.json` | hero, section headings, marquee words, FAQ intro, follow text, how-it's-made steps |
| `stats.json` | totals, per-platform cards, highlights, `updated` date. **Keep every `live` key.** |
| `videos.json` | id, title, views, published, seconds, category, thumbnail, enabled |
| `feed.json` | fallback feed items (see §5) |
| `merch.json` | products (see §6) |
| `product-specs.json` | print specs per product (see §7) |
| `faqs.json` | questions and answers |

Validation in `build.mjs`:
- Required fields are not empty. Shop and social links start with `https://`.
- Video IDs look like YouTube IDs, with no duplicates.
- Every `artChecked: true` product has at least one image file that exists.
- Any problem stops the build with a plain-English list. The live site stays as it was.

---

## 9. Live stats

`api/stats.js` mirrors the blueprint:
- Calls Upload-Post analytics for profile `radsaturday` (YouTube, Instagram, TikTok, Facebook).
- Returns channel-level counts only: followers, views, likes, comments, and a 14-day sparkline for complete days.
- Drops all audience demographics before the response reaches the page.
- Labels a new platform as "views, first N days" if it has under 30 days of history.
- Keeps the old number when a follower count comes back as zero (a bad read).
- Caches with `s-maxage=3600, stale-while-revalidate=86400`. Returns 503 without a key and 502 on upstream failure.
- The page swaps in live numbers only if all platforms return. Otherwise it keeps the baked-in numbers.

Weekly task (Mondays, about 6 AM Central):
1. Refresh `stats.json` from Upload-Post analytics. Keep every `live` key.
2. Sync `videos.json` from the YouTube catalog. Update views. Add new videos. Never remove any.
3. Refresh `feed.json` if the feed endpoint is not used.
4. `node build.mjs`, commit "Weekly refresh <date>", push, deploy, confirm READY.
5. Check `/api/stats` and `/api/feed`. Say in the report whether each one works.
6. Report followers per platform (week over week), 30-day views, new videos, and the deploy status. Show drops honestly. Never round up.

---

## 10. Analytics, security and performance

- **Vercel Web Analytics** on every page, including `404.html`. No cookies, so no banner.
- **Security headers** in `vercel.json`: HSTS (2 years, preload), `nosniff`, `X-Frame-Options: SAMEORIGIN`, `strict-origin-when-cross-origin`, and a Permissions-Policy that blocks camera, mic and geolocation.
- **CSP:**
  - `default-src 'self'`
  - `img-src 'self' data: https://i.ytimg.com` plus the exact image CDN hosts used for the feed
  - `media-src 'self'`
  - `font-src 'self'`
  - `frame-src https://www.youtube-nocookie.com`
  - `connect-src 'self'`
- Cache `/(img|media|fonts)/*` for one year, immutable. Rename files to bust the cache.
- Photos and product images have explicit `width`, `height` and `aspect-ratio`. No layout shift.
- Respect `prefers-reduced-motion`: turn off reveal, count-up, scanlines and autoplay.

---

## 11. Acceptance checks (before calling it done)

- [ ] `node build.mjs` prints `✔ Built`, and a bad content file stops it with a clear message.
- [ ] Every video plays in the dialog. Closing it stops the audio.
- [ ] Feed cards open the right post on all four platforms.
- [ ] Every "Buy on Artist Shop" button opens the correct product. Coming-soon cards show no button.
- [ ] No product image uses a licensed character, logo or real person (checked against §7). Each product's `artChecked` flag is set by a human check, not by code.
- [ ] No product name, SKU, tag, alt text or description uses a third-party trademark (§0 rule 3). A grep for the blocked-term list must return nothing.
- [ ] `LICENSES.md` lists every font, icon and sound used, with a license that allows commercial use.
- [ ] Footer and product pages say the site is not affiliated with any third-party brand, and link to a takedown contact (an email address Aaron provides).
- [ ] Video titles that name third-party brands are listed in the report for Aaron's review.
- [ ] Stat strip shows live numbers, or the baked-in ones if the key is missing.
- [ ] `/api/stats` and `/api/feed` return JSON.
- [ ] Layout check at 360, 390, 430 and 768px. No horizontal scroll (`scrollWidth === innerWidth`). Tap targets at least 44px.
- [ ] Share preview image (`og.jpg`, 1200×630) renders.
- [ ] Vercel Analytics script returns 200 on the live domain.
- [ ] Security headers present (check with curl -I on the live domain).

---

## 12. Open items for Aaron

These need Aaron's input. Leave the placeholder in the content file and report it.
1. Domain choice and purchase (approval needed).
2. Final palette and logo files.
3. Artist Shop storefront URL, and the URL for each product.
4. Print specs for each product (recorded from the Artist Shop editor).
5. Product list and prices.
6. Four to six FAQ answers (shipping, returns, sizing).
7. Confirm the feed endpoint result (§5) before going live.

---

*Build brief for Claude Code · Rad Saturday · based on the Diode Creative Media creator blueprint*
