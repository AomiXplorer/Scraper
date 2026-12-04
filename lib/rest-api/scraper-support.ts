/** Downloader capabilities shared by the server resolver and public catalogue. No network or secrets. */
export type ScraperPlatform = "tiktok" | "twitter" | "instagram" | "soundcloud" | "spotify" | "douyin" | "facebook" | "rednote" | "gdrive" | "youtube-mp3" | "youtube-mp4" | "pinterest" | "terabox";
const ROUTES: Record<string, ScraperPlatform> = {
  "/api/d/tiktok": "tiktok", "/api/d/tiktok/v2": "tiktok",
  "/api/d/twitter": "twitter", "/api/d/igram": "instagram", "/api/d/sssinstagram": "instagram", "/api/d/fastdl": "instagram",
  "/api/d/soundcloud": "soundcloud", "/api/d/spotify": "spotify", "/api/d/spotifyv2": "spotify",
  "/api/d/douyin": "douyin", "/api/d/facebook": "facebook", "/api/d/rednote": "rednote", "/api/d/gdrive": "gdrive",
  "/api/d/ytmp3": "youtube-mp3", "/api/d/ytmp4": "youtube-mp4", "/api/d/pinterest": "pinterest", "/api/d/terabox": "terabox",
};
const GENERIC = new Set(["/api/d/savefrom", "/api/d/ssstwiter"]);
const HOSTS: Record<ScraperPlatform, string[]> = {
  tiktok: ["tiktok.com", "tt.site"], twitter: ["twitter.com", "x.com", "t.co"],
  instagram: ["instagram.com", "instagr.am"], soundcloud: ["soundcloud.com"], spotify: ["spotify.com", "spotify.link", "spoti.fi"],
  douyin: ["douyin.com", "iesdouyin.com"], facebook: ["facebook.com", "fb.com", "fb.watch"],
  rednote: ["xiaohongshu.com", "xhslink.com", "rednote.com"], gdrive: ["drive.google.com", "docs.google.com"],
  "youtube-mp3": ["youtube.com", "youtu.be"], "youtube-mp4": ["youtube.com", "youtu.be"],
  pinterest: ["pinterest.com", "pin.it"], terabox: ["terabox.com", "teraboxapp.com", "1024terabox.com", "teraboxlink.com", "terasharelink.com", "dubox.com"],
};
export function scraperPlatform(path: string, url: string): ScraperPlatform | undefined {
  let parsed: URL; try { parsed = new URL(url); } catch { return; }
  if (!["https:", "http:"].includes(parsed.protocol) || parsed.username || parsed.password) return;
  const host = parsed.hostname.toLowerCase();
  const matches = (platform: ScraperPlatform) => HOSTS[platform].some(base => host === base || host.endsWith(`.${base}`));
  const explicit = ROUTES[path];
  if (explicit) return matches(explicit) ? explicit : undefined;
  if (GENERIC.has(path)) return (Object.keys(HOSTS) as ScraperPlatform[]).filter(p => p !== "youtube-mp3").find(matches);
}
export function hasScraperFallback(path: string, values?: Record<string, string>): boolean {
  return values ? Boolean(scraperPlatform(path, values.url ?? values.link ?? "")) : Boolean(ROUTES[path] || GENERIC.has(path));
}
