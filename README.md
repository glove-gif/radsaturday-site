# Rad Saturday site

Static one-page site built by `node build.mjs` into `dist/`. Content lives in `content/*.json`.

- Edit content in Pages CMS (`.pages.yml`) or directly in the JSON files.
- Build locally: `node build.mjs`
- Live stats: `api/stats.js` needs `UPLOAD_POST_API_KEY` in the Vercel environment (never in the repo).
- Feed: `api/feed.js` is not active yet. The page shows `content/feed.json` until its endpoint is verified.
- Legal guardrails and the product workflow are in CLAUDE.md. Read them before adding any product.
