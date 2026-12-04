/** Deklarasi tipe minimal untuk deep-import @coflyn/scrapr (CJS, tanpa tipe bawaan). */
type ScraprScrape = (url: string) => Promise<{ status?: boolean; result?: unknown; message?: string }>;
declare module "@coflyn/scrapr/lib/tiktok/snaptik" {
  const mod: { scrape: ScraprScrape };
  export default mod;
}
declare module "@coflyn/scrapr/lib/tiktok/ssstik" {
  const mod: { scrape: ScraprScrape };
  export default mod;
}
declare module "@coflyn/scrapr/lib/tiktok/tiktokio" {
  const mod: { scrape: ScraprScrape };
  export default mod;
}
declare module "@coflyn/scrapr/lib/tiktok/tikdownloader" {
  const mod: { scrape: ScraprScrape };
  export default mod;
}
declare module "@coflyn/scrapr/lib/twitter/direct" {
  const mod: { scrape: ScraprScrape };
  export default mod;
}
declare module "@coflyn/scrapr/lib/twitter/tweeload" {
  const mod: { scrape: ScraprScrape };
  export default mod;
}
declare module "@coflyn/scrapr/lib/twitter/tvd" {
  const mod: { scrape: ScraprScrape };
  export default mod;
}
declare module "@coflyn/scrapr/lib/twitter/savetwt" {
  const mod: { scrape: ScraprScrape };
  export default mod;
}
declare module "@coflyn/scrapr/lib/instagram/direct" {
  const mod: { scrape: ScraprScrape };
  export default mod;
}
declare module "@coflyn/scrapr/lib/instagram/indown" {
  const mod: { scrape: ScraprScrape };
  export default mod;
}
declare module "@coflyn/scrapr/lib/instagram/snapsave" {
  const mod: { scrape: ScraprScrape };
  export default mod;
}
declare module "@coflyn/scrapr/lib/soundcloud/klickaud" {
  const mod: { scrape: ScraprScrape };
  export default mod;
}
declare module "@coflyn/scrapr/lib/spotify/spotidown" {
  const mod: { scrape: ScraprScrape };
  export default mod;
}
declare module "@coflyn/scrapr/lib/spotify/soundloaders" {
  const mod: { scrape: ScraprScrape };
  export default mod;
}
declare module "@coflyn/scrapr/lib/spotify/spotmate" {
  const mod: { scrape: ScraprScrape };
  export default mod;
}
declare module "@coflyn/scrapr/lib/spotify/spotisaver" {
  const mod: { scrape: ScraprScrape };
  export default mod;
}
declare module "@coflyn/scrapr/lib/douyin/direct" {
  const mod: { scrape: ScraprScrape };
  export default mod;
}
declare module "@coflyn/scrapr/lib/facebook/snapsave" {
  const mod: { scrape: ScraprScrape };
  export default mod;
}
declare module "@coflyn/scrapr/lib/rednote/direct" {
  const mod: { scrape: ScraprScrape };
  export default mod;
}
declare module "@coflyn/scrapr/lib/resolver/gdrive" {
  const mod: { scrape: ScraprScrape };
  export default mod;
}

declare module "@coflyn/scrapr/lib/youtube/ytmp3" { const mod: { scrape: (url: string, format?: string) => ReturnType<ScraprScrape> }; export default mod; }
declare module "@coflyn/scrapr/lib/youtube/ytmp3gg" { const mod: { scrape: (url: string, options?: { format: string }) => ReturnType<ScraprScrape> }; export default mod; }
declare module "@coflyn/scrapr/lib/pinterest/direct" { const mod: { scrape: ScraprScrape }; export default mod; }
declare module "@coflyn/scrapr/lib/pinterest/pindown" { const mod: { scrape: ScraprScrape }; export default mod; }
declare module "@coflyn/scrapr/lib/terabox/sechno" { const mod: { scrape: ScraprScrape }; export default mod; }
