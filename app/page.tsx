import Link from "next/link";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { TypeGarden } from "@/components/type-garden";
import { LandingMotion } from "@/components/landing-motion";
import { KineticCore } from "@/components/kinetic-core";
import { Playfair_Display } from "next/font/google";
import "./landing/landing.css";

import { CopyButton } from "@/components/copy-button";
import { JsonView } from "@/components/json-view";
import { Screens } from "@/components/screens";
import referenceShot from "@/public/shots/reference.png";
import playgroundShot from "@/public/shots/playground.png";
import adminShot from "@/public/shots/admin.png";
import { getActiveScrapers, getScraper } from "@/lib/registry";
import { matchEndpoint, runEndpoint } from "@/lib/runner";
import { success as successEnvelope } from "@/lib/http/envelope";
import type { RegisteredScraper } from "@/lib/scraper/types";

const gardenFont = Playfair_Display({ subsets: ["latin"], weight: "700", variable: "--font-garden-face", display: "swap" });

export const dynamic = "force-dynamic";

export const revalidate = 0;

const SCRAPER_FILE = `export const meta = { name, slug, version };
export const endpoints = [{ id: "home", path: "/home" }];
export const handlers = {
  home: async (ctx) => ({ titles: await read(ctx) }),
};`;

const BOT_SNIPPET = `const axios = require("axios");

const api = axios.create({
  baseURL: "https://scraper.aznime.com",
  headers: { "x-api-key": process.env.SCRAPER_API_KEY },
});

const { data } = await api.get("/anilist/v1/home");
if (!data.success) throw new Error(data.error.code);
console.log(data.data.trending[0].title.romaji)`;

async function heroResponse() {
  const scraper = await getScraper("anilist", "v1");
  if (!scraper) return null;
  const match = matchEndpoint(scraper, ["home"]);
  if (!match) return null;

  try {
    const result = await runEndpoint(scraper, match.endpoint, {});
    const data = result.data as {
      seasonLabel?: string;
      trending?: { id: number; title?: { romaji?: string; english?: string }; seasonYear?: number; averageScore?: number }[];
    };
    return {
      path: "/anilist/v1/home",
      ok: true as const,
      tookMs: result.tookMs,
      cached: result.cached,
      body: {
        ...successEnvelope("anilist", "v1", "home", {
          seasonLabel: data.seasonLabel,
          trending: (data.trending ?? []).slice(0, 2).map((item) => ({
            id: item.id,
            title: item.title?.romaji ?? item.title?.english,
            seasonYear: item.seasonYear,
            averageScore: item.averageScore,
          })),
        }, { cached: result.cached, tookMs: result.tookMs }),
        note: `2 of ${data.trending?.length ?? 0} titles, four fields each`,
      },
    };
  } catch (error) {
    return {
      path: "/anilist/v1/home",
      ok: false as const,
      tookMs: 0,
      cached: false,
      body: { success: false, error: { code: "SOURCE_ERROR", message: (error as Error).message } },
    };
  }
}

export default async function HomePage() {
  const [scrapers, hero] = await Promise.all([getActiveScrapers(), heroResponse()]);

  const endpoints = scrapers.flatMap((scraper: RegisteredScraper) =>
    scraper.endpoints.map((endpoint) => ({
      key: `${scraper.slug}-${endpoint.id}`,
      path: `/${scraper.slug}/${scraper.version}${endpoint.path}`,
      title: endpoint.title,
      cache: endpoint.cacheSeconds ?? 60,
    }))
  );

  return (
    <div className={`landing ${gardenFont.variable}`} data-motion="running">
      <SiteNav current="home" />
      <main id="main">
        <section className="hero motion-story">
          <div className="hero__pin">
            <KineticCore />
            <div className="container hero__layout">
              <div className="hero__text">
                <div className="hero__headings">
                  <h1>From .mjs file<br />to REST <br />endpoint.</h1>
                  <div className="hero__chapter" aria-hidden="true">One file in.<br />JSON out.</div>
                </div>
                <p className="lede hero__lede">Register a scraper once; it gets routes, docs and a playground.</p>
                <div className="hero__actions">
                  <Link href="/playground" className="key key--primary">Open the playground</Link>
                  <Link href="#registry" className="key key--ghost">Endpoint index</Link>
                </div>
              </div>
              <div className="hero__bottom"><code>GET /anilist/v1/home</code><LandingMotion /></div>
            </div>
          </div>
        </section>

        <section className="section garden-section" id="type-garden">
          <div className="container">
            <div className="head-block garden-section__heading"><h2>Type Garden</h2><p className="lede">Your words, in bloom.</p></div>
            <div className="garden-section__grid">
              <TypeGarden />
              <div className="live-response">
                {hero ? (
                  <figure className="console" style={{ margin: 0 }}>
                    <div className="console__bar">
                      <span className="console__method">GET</span>
                      <span className="console__path">{hero.path}</span>
                    </div>
                    <div className="console__body" tabIndex={0} role="region" aria-label="API response">
                      <JsonView value={hero.body} />
                    </div>
                    <figcaption className="console__foot">
                      <span>
                        {hero.ok ? "200" : "error"} / {hero.tookMs} ms
                      </span>
                      <span>{hero.cached ? "cached" : "live"}</span>
                    </figcaption>
                  </figure>
                ) : (
                  <div className="console">
                    <div className="console__bar">
                      <span className="console__method">GET</span>
                      <span className="console__path">/anilist/v1/home</span>
                    </div>
                    <div className="console__body" tabIndex={0} role="region" aria-label="API response">
                      <p className="json">No scraper is active on this deployment yet.</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        <section className="section" id="registry">
          <div className="container">
            <div className="head-block">
              <h2>The registry, as it stands</h2>
              <p className="lede">Two scrapers, one contract.</p>
            </div>
            <div className="bento depth-surface">
              <article className="tile bento__lead">
                <h3>One file in, JSON out</h3>
                <div className="mapping">
                  <div className="mapping__pane">
                    <p className="mapping__head">scrapers/example/v1/index.mjs</p>
                    <pre className="code-block mapping__code">{SCRAPER_FILE}</pre>
                  </div>
                  <div className="mapping__join" aria-hidden="true" />
                  <div className="mapping__pane">
                    <p className="mapping__head">GET /example/v1/home</p>
                    <pre className="code-block mapping__code">{`{
  "success": true,
  "source": "example",
  "data": { "titles": [] }
}`}</pre>
                  </div>
                </div>
              </article>

              <article className="tile bento__side">
                <h3>Every endpoint</h3>
                <ul className="index">
                  {endpoints.slice(0, 4).map((endpoint) => (
                    <li key={endpoint.key} className="index__row">
                      <Link href={`/docs/${endpoint.path.split("/")[1]}`} className="index__path">
                        {endpoint.path}
                      </Link>
                      <span className="index__meta">{endpoint.cache}s</span>
                    </li>
                  ))}
                </ul>
                <p className="small tile__body">{endpoints.length} endpoints.</p>
              </article>

              <article className="tile tile--graphite bento__half">
                <h3>The envelope</h3>
                <pre className="code-block code-block--flush">{`{
  "success": true,
  "data": {},
  "meta": { "cached": false, "tookMs": 312 }
}`}</pre>
              </article>

              <article className="tile bento__half">
                <h3>No build step</h3>
                <pre className="code-block">{`handlers: { home: async (ctx) => ({}) }`}</pre>
              </article>

            </div>
          </div>
        </section>

        <section className="section rule-top">
          <div className="container">
            <div className="head-block">
              <h2>Three screens, one registry</h2>
            </div>
            <Screens
              screens={[
                {
                  id: "reference",
                  label: "Reference",
                  title: "Generated from the file",
                  line: "Every endpoint, its parameters and its response shape, read from the scraper itself.",
                  image: referenceShot,
                  alt: "The AniList reference page listing endpoints with parameter tables and copyable examples",
                },
                {
                  id: "playground",
                  label: "Playground",
                  title: "A real call, not a sample",
                  line: "Status, time, cache state and the JSON that came back, for the endpoint you picked.",
                  image: playgroundShot,
                  alt: "The playground after running an endpoint, showing status 200, the elapsed time and the JSON response",
                },
                {
                  id: "admin",
                  label: "Admin",
                  title: "Keys, traffic, errors",
                  line: "Register a scraper, issue a key, read what failed and why.",
                  image: adminShot,
                  alt: "The admin sign in screen",
                },
              ]}
            />
          </div>
        </section>

        <section className="section rule-top">
          <div className="container">
            <div className="split">
              <div>
                <h2>What it runs on</h2>
                <p className="lede" style={{ marginTop: "var(--space-md)" }}>
                  Route handlers on the Node runtime, deployed to Vercel.
                </p>
              </div>
              <div className="rows">
                <div className="row">
                  <p className="row__title">Execution</p>
                  <p className="row__body">Node runtime, one handler per call.</p>
                </div>
                <div className="row">
                  <p className="row__title">Registry</p>
                  <p className="row__body">Bundled, or loaded from storage.</p>
                </div>
                <div className="row">
                  <p className="row__title">Data</p>
                  <p className="row__body">Redis for keys, logs, counters.</p>
                </div>
                <div className="row">
                  <p className="row__title">Cache</p>
                  <p className="row__body">60 seconds to one hour.</p>
                </div>
                <div className="row">
                  <p className="row__title">Access</p>
                  <p className="row__body">Open reads, rate limited.</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="section rule-top">
          <div className="container">
            <div className="split split--reverse depth-surface">
              <div>
                <h2>Call it from the bot</h2>
                <p className="lede" style={{ marginTop: "var(--space-md)" }}>
                  The bot stays its own project and asks this API for data.
                </p>
                <p style={{ marginTop: "var(--space-lg)" }}>
                  <Link href="/docs/integration/whatsapp" className="key key--ghost key--s">
                    Read the bot integration
                  </Link>
                </p>
              </div>
              <div>
                <div className="code-head">
                  <span className="label">bot/index.cjs</span>
                  <CopyButton value={BOT_SNIPPET} label="Copy code" />
                </div>
                <pre className="code-block">{BOT_SNIPPET}</pre>
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter scrapers={scrapers} />
    </div>
  );
}
