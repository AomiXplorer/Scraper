import "server-only";
import { scraperPlatform } from "@/lib/rest-api/scraper-support";
import { restRequestSignal } from "@/lib/rest-api/network";
import { withScraperTransport } from "./scrapr-transport";
// scrapr (@coflyn/scrapr, MIT) — scraper mandiri multi-provider.
// Dipakai sebagai jalur terakhir ketika semua node upstream utama down (5xx),
// sehingga endpoint downloader tetap bisa melayani lewat provider scrape publik.
// Deep-import per provider — index root menarik provider berbasis browser
// (savetik/snapinsta/fdown → puppeteer, optional dep yang tidak dipasang).
import snaptikMod from "@coflyn/scrapr/lib/tiktok/snaptik";
import ssstikMod from "@coflyn/scrapr/lib/tiktok/ssstik";
import tiktokioMod from "@coflyn/scrapr/lib/tiktok/tiktokio";
import tikdownloaderMod from "@coflyn/scrapr/lib/tiktok/tikdownloader";
import twitterDirectMod from "@coflyn/scrapr/lib/twitter/direct";
import tweeloadMod from "@coflyn/scrapr/lib/twitter/tweeload";
import tvdMod from "@coflyn/scrapr/lib/twitter/tvd";
import savetwtMod from "@coflyn/scrapr/lib/twitter/savetwt";
import igDirectMod from "@coflyn/scrapr/lib/instagram/direct";
import indownMod from "@coflyn/scrapr/lib/instagram/indown";
import igSnapsaveMod from "@coflyn/scrapr/lib/instagram/snapsave";
import klickaudMod from "@coflyn/scrapr/lib/soundcloud/klickaud";
import spotidownMod from "@coflyn/scrapr/lib/spotify/spotidown";
import soundloadersMod from "@coflyn/scrapr/lib/spotify/soundloaders";
import spotmateMod from "@coflyn/scrapr/lib/spotify/spotmate";
import spotisaverMod from "@coflyn/scrapr/lib/spotify/spotisaver";
import douyinDirectMod from "@coflyn/scrapr/lib/douyin/direct";
import fbSnapsaveMod from "@coflyn/scrapr/lib/facebook/snapsave";
import rednoteDirectMod from "@coflyn/scrapr/lib/rednote/direct";
import gdriveMod from "@coflyn/scrapr/lib/resolver/gdrive";

import ytmp3Mod from "@coflyn/scrapr/lib/youtube/ytmp3";
import ytmp3ggMod from "@coflyn/scrapr/lib/youtube/ytmp3gg";
import pinDirectMod from "@coflyn/scrapr/lib/pinterest/direct";
import pinDownMod from "@coflyn/scrapr/lib/pinterest/pindown";
import teraMod from "@coflyn/scrapr/lib/terabox/sechno";

const snaptik = snaptikMod.scrape;
const ssstik = ssstikMod.scrape;
const tiktokio = tiktokioMod.scrape;
const tikdownloader = tikdownloaderMod.scrape;
const twitterDirect = twitterDirectMod.scrape;
const tweeload = tweeloadMod.scrape;
const tvd = tvdMod.scrape;
const savetwt = savetwtMod.scrape;
const igDirect = igDirectMod.scrape;
const indown = indownMod.scrape;
const igSnapsave = igSnapsaveMod.scrape;
const klickaud = klickaudMod.scrape;
const spotidown = spotidownMod.scrape;
const soundloaders = soundloadersMod.scrape;
const spotmate = spotmateMod.scrape;
const spotisaver = spotisaverMod.scrape;
const douyinDirect = douyinDirectMod.scrape;
const fbSnapsave = fbSnapsaveMod.scrape;
const rednoteDirect = rednoteDirectMod.scrape;
const gdriveResolve = gdriveMod.scrape;

interface Provider {
  name: string;
  fn: (url: string) => Promise<{ status?: boolean; result?: unknown; message?: string }>;
}

/** Chain provider scrapr per jalur endpoint. */
const SCRAPR_CHAINS: Record<string, Provider[]> = {
  "/api/d/tiktok": [
    { name: "snaptik", fn: snaptik },
    { name: "ssstik", fn: ssstik },
    { name: "tiktokio", fn: tiktokio },
    { name: "tikdownloader", fn: tikdownloader },
  ],
  "/api/d/twitter": [
    { name: "twitter-direct", fn: twitterDirect },
    { name: "tweeload", fn: tweeload },
    { name: "tvd", fn: tvd },
    { name: "savetwt", fn: savetwt },
  ],
  "/api/d/ssstwiter": [
    { name: "twitter-direct", fn: twitterDirect },
    { name: "tweeload", fn: tweeload },
    { name: "tvd", fn: tvd },
    { name: "savetwt", fn: savetwt },
  ],
  "/api/d/igram": [
    { name: "ig-direct", fn: igDirect },
    { name: "indown", fn: indown },
    { name: "snapsave", fn: igSnapsave },
  ],
  "/api/d/sssinstagram": [
    { name: "ig-direct", fn: igDirect },
    { name: "indown", fn: indown },
    { name: "snapsave", fn: igSnapsave },
  ],
  "/api/d/soundcloud": [{ name: "klickaud", fn: klickaud }],
  "/api/d/spotify": [
    { name: "spotidown", fn: spotidown },
    { name: "soundloaders", fn: soundloaders },
    { name: "spotmate", fn: spotmate },
    { name: "spotisaver", fn: spotisaver },
  ],
  "/api/d/spotifyv2": [
    { name: "spotidown", fn: spotidown },
    { name: "soundloaders", fn: soundloaders },
    { name: "spotmate", fn: spotmate },
    { name: "spotisaver", fn: spotisaver },
  ],
  "/api/d/douyin": [{ name: "douyin-direct", fn: douyinDirect }],
  "/api/d/facebook": [
    { name: "fb-snapsave", fn: fbSnapsave },
  ],
  "/api/d/rednote": [{ name: "rednote-direct", fn: rednoteDirect }],
  "/api/d/gdrive": [{ name: "gdrive-resolver", fn: gdriveResolve }],
};

SCRAPR_CHAINS["/api/d/ytmp3"] = [
  { name: "ytmp3", fn: url => ytmp3Mod.scrape(url, "mp3") },
  { name: "ytmp3gg", fn: url => ytmp3ggMod.scrape(url, { format: "mp3" }) },
];
SCRAPR_CHAINS["/api/d/ytmp4"] = [
  { name: "ytmp3", fn: url => ytmp3Mod.scrape(url, "mp4") },
  { name: "ytmp3gg", fn: url => ytmp3ggMod.scrape(url, { format: "mp4" }) },
];
SCRAPR_CHAINS["/api/d/pinterest"] = [{ name: "pinterest-direct", fn: pinDirectMod.scrape }, { name: "pindown", fn: pinDownMod.scrape }];
SCRAPR_CHAINS["/api/d/terabox"] = [{ name: "terabox-sechno", fn: teraMod.scrape }];
const CHAIN_PATHS = { tiktok: "/api/d/tiktok", twitter: "/api/d/twitter", instagram: "/api/d/igram", soundcloud: "/api/d/soundcloud", spotify: "/api/d/spotify", douyin: "/api/d/douyin", facebook: "/api/d/facebook", rednote: "/api/d/rednote", gdrive: "/api/d/gdrive", "youtube-mp3": "/api/d/ytmp3", "youtube-mp4": "/api/d/ytmp4", pinterest: "/api/d/pinterest", terabox: "/api/d/terabox" };

export interface ScraprOutcome {
  ok: boolean;
  /** Nama provider yang berhasil (untuk transparansi di response). */
  provider?: string;
  data?: unknown;
  message?: string;
}

/** Each candidate is cancellable, including its Axios requests and subsequent polling. */
const PROVIDER_TIMEOUT_MS = 8000;
async function runProvider(provider: Provider, url: string, milliseconds: number) {
  const controller = new AbortController();
  const parent = restRequestSignal();
  const signal = AbortSignal.any([controller.signal, ...(parent ? [parent] : [])]);
  let listener: (() => void) | undefined;
  const stopped = new Promise<never>((_, reject) => {
    listener = () => reject(signal.reason || new Error("Scraper request aborted"));
    signal.addEventListener("abort", listener, { once: true });
  });
  const timer = setTimeout(() => controller.abort(new Error("Scraper candidate timed out")), milliseconds);
  try {
    signal.throwIfAborted();
    return await Promise.race([withScraperTransport(signal, () => provider.fn(url)), stopped]);
  } finally {
    clearTimeout(timer); if (listener) signal.removeEventListener("abort", listener);
    controller.abort();
  }
}

/** Fallback is internal to REST dispatch, separate from the public uploaded-scraper registry. */
export async function scrapeFallback(upstreamPath: string, values: Record<string, string>, deadlineAt = Date.now() + 24000): Promise<ScraprOutcome | null> {
  const url = values.url ?? values.link;
  const platform = url && scraperPlatform(upstreamPath, url);
  if (!platform) return null;
  const chain = SCRAPR_CHAINS[CHAIN_PATHS[platform]];
  for (const provider of chain) {
    const remaining = deadlineAt - Date.now();
    if (remaining < 250 || restRequestSignal()?.aborted) break;
    try {
      const response = await runProvider(provider, url, Math.min(PROVIDER_TIMEOUT_MS, remaining));
      const data = response?.result;
      if (response?.status !== true || data === null || data === undefined) continue;
      if (typeof data === "object" && (!Object.keys(data).length || ("downloads" in data && Array.isArray(data.downloads) && data.downloads.length === 0))) continue;
      if (typeof data === "string" && !data.trim()) continue;
      if (typeof data !== "object" && typeof data !== "string") continue;
      return { ok: true, provider: provider.name, data: { ...(typeof data === "object" && !Array.isArray(data) ? data : { result: data }), source: "scrapr", provider: provider.name } };
    } catch {
      // Independent public sources may fail; preserve failure if every candidate fails.
    }
  }
  return { ok: false, message: "Semua provider scrape gagal." };
}
