// Latest posts across TikTok, YouTube, Instagram and Facebook.
// Not active yet: the recent-posts endpoint has not been verified for this account.
// Until it is, the page shows the synced content/feed.json, and this returns 503.
export default async function handler(req, res) {
  res.status(503).json({ ok: false, error: "feed_not_configured" });
}
