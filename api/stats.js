// Live channel-level stats from Upload-Post for profile "radsaturday".
// Returns counts only (no audience demographics). Cached 1 hour at the edge.
const PROFILE = process.env.UPLOAD_POST_PROFILE || "radsaturday";
const PLATFORMS = ["youtube", "instagram", "tiktok"];

export default async function handler(req, res) {
  const key = process.env.UPLOAD_POST_API_KEY;
  if (!key) {
    res.status(503).json({ ok: false, error: "not_configured" });
    return;
  }
  try {
    const url = `https://api.upload-post.com/api/analytics/${encodeURIComponent(PROFILE)}?platforms=${PLATFORMS.join(",")}`;
    const r = await fetch(url, { headers: { Authorization: `Apikey ${key}` } });
    if (!r.ok) throw new Error(`upstream ${r.status}`);
    const data = await r.json();
    const platforms = PLATFORMS.map((p) => {
      const d = data[p] || {};
      const ok = typeof d.followers === "number" && d.success !== false;
      return {
        platform: p,
        ok,
        followers: ok ? d.followers : 0,
        views: d.impressions ?? d.views ?? 0,
        likes: d.likes ?? 0,
        comments: d.comments ?? 0,
      };
    });
    res.setHeader("Cache-Control", "s-maxage=3600, stale-while-revalidate=86400");
    res.status(200).json({ ok: true, asOf: new Date().toISOString(), platforms });
  } catch (err) {
    res.status(502).json({ ok: false, error: "upstream_error" });
  }
}
