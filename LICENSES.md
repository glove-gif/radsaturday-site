# Licenses

| Asset | Source | License | Commercial use |
|---|---|---|---|
| Site fonts | System font stacks only (Arial Black, Trebuchet MS, Verdana, Courier New). No web fonts are loaded yet. | OS-provided | Confirm before adding any web font |
| Video thumbnails | YouTube (i.ytimg.com), via the video's own thumbnail | YouTube Terms | Used for linking to the video only |
| Mug and poster print files: `public/img/merch/rs-dN-mug.png` (2700×1050 px) and `rs-dN-poster.png` (2400×3000 px) | Built from the approved designs above. Mugs place the existing art at native resolution. Posters are the approved art enlarged about 1.75–1.9× with Lanczos resampling, so print detail is softer than a native 300 DPI file | OpenAI terms of use (user owns output). Aaron approved the designs in chat | Yes for these designs. The poster enlargement is disclosed; a native 300 DPI original would print sharper |
| Product art: `public/img/merch/rs-d1-saturday-mornings.png`, `rs-d2-continue.png`, `rs-d3-rewind.png`, `rs-d4-turn-it-up.png`, `rs-d4-turn-it-up-square.png` | Original designs made by Aaron in ChatGPT (no third-party characters, logos or names) | OpenAI terms of use: user owns output (CLAUDE.md §0 rule 7). Aaron approved each design in chat before it was marked live | Yes for the stickers and the Saturday Mornings, Continue, Rewind and Turn It Up tees and hoodies. Mugs and posters need new 300 DPI art. IP attorney review of the brand name and logo still pending (§0 rule 10) |
| Game Night text (quiz questions, prompts, fill-in facts, drawing words) | Written for Rad Saturday in this repo (`public/night/content.js`). No third-party text. | Original, owned by Rad Saturday | Yes |
| Game Night UI and code | Written for this repo; uses the vendored Supabase JS client | Supabase JS: MIT (`public/vendor/supabase-js.LICENSE`) | Yes |
| Game Night background music (Suno) | None in the repo yet. Planned: Suno songs made on Aaron's paid Suno plan | Suno paid-plan terms; confirm commercial use and attribution on the day each track is downloaded | Pending: log each track's Suno ID and plan here before it ships |
| Game Night host voice (ElevenLabs) | None in the repo yet. Planned: an ElevenLabs voice on a commercial-use plan | ElevenLabs plan terms; keep the voice ID and plan in this row | Pending: confirm the plan allows commercial use before any voice clip ships |
| Game Night art (ChatGPT) | None in the repo yet. Planned: art made in ChatGPT per CLAUDE.md §7 | OpenAI terms of use (user owns output); see CLAUDE.md §0 rule 7 | Pending: check the art against §7 and log each file here |

## Product mockups (generated at build)

- **Source:** Printful's mockup generator (Printful account, front placement, Black tee and hoodie), saved by `scripts/fetch-mockups.mjs` at build time to `public/img/mockups/`.
- **License:** Printful's terms let the store show generated mockups of the products it sells. Printful's own product photos are not used.
- **Not produced:** no mockups exist until the build has `PRINTFUL_API_KEY`. Products without one show the print art.
