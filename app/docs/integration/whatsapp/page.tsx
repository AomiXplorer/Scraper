import type { Metadata } from "next";
import { CopyButton } from "@/components/copy-button";

export const metadata: Metadata = { title: "WhatsApp bot integration" };

const CLIENT = `// bot/scraper-api.cjs
const axios = require("axios");

const api = axios.create({
  baseURL: process.env.SCRAPER_API_URL || "https://scraper.aznime.com",
  headers: { "x-api-key": process.env.SCRAPER_API_KEY },
  timeout: 12000,
  validateStatus: () => true,
});

async function call(path, params) {
  const { status, data } = await api.get(path, { params });

  if (status === 200 && data && data.success) {
    return data.data;
  }

  if (status === 429) {
    throw new Error("Scraper API is rate limited, try again in a minute");
  }

  const code = data && data.error ? data.error.code : "HTTP_" + status;
  const message = data && data.error ? data.error.message : "Unknown failure";
  const error = new Error(code + ": " + message);
  error.code = code;
  throw error;
}

module.exports = {
  home: () => call("/anilist/v1/home"),
  search: (q) => call("/anilist/v1/search", { q }),
  anime: (id) => call("/anilist/v1/anime/" + id),
  schedule: () => call("/anilist/v1/schedule", { limit: 10 }),
};`;

const HANDLER = `const scraperApi = require("./scraper-api.cjs");

async function animeHandler(message) {
  const keyword = message.body.trim();
  if (!keyword) return message.reply("Give me a title to look for.");

  try {
    const result = await scraperApi.search(keyword);
    if (!result.results.length) {
      return message.reply("Nothing found for " + keyword);
    }

    const top = result.results.slice(0, 5);
    const lines = top.map((anime, index) => {
      const title = anime.title.english || anime.title.romaji;
      return index + 1 + ". " + title + " (" + (anime.seasonYear || "-") + ")";
    });

    return message.reply(lines.join("\\n"));
  } catch (error) {
    console.error("[anime]", error.code, error.message);
    return message.reply("The catalogue is not answering right now.");
  }
}

module.exports = { animeHandler };`;

export default function WhatsAppPage() {
  return (
    <article className="prose">
      <h1 style={{ fontSize: "var(--text-display-s)" }}>WhatsApp bot integration</h1>
      <p className="lede" style={{ marginTop: "var(--space-md)" }}>
        The bot stays a separate CommonJS project. It never loads a scraper file; it calls this API and
        reads JSON.
      </p>

      <h2>One client module</h2>
      <p>
        Put every call behind one small module so the handlers never build URLs by hand. CommonJS
        works as is, with axios or with the global fetch.
      </p>
      <div className="code-head">
        <span className="label">bot/scraper-api.cjs</span>
        <CopyButton value={CLIENT} label="Copy code" />
      </div>
      <pre className="code-block">{CLIENT}</pre>

      <h2>Using it in a handler</h2>
      <div className="code-head">
        <span className="label">bot/handlers/anime.cjs</span>
        <CopyButton value={HANDLER} label="Copy code" />
      </div>
      <pre className="code-block">{HANDLER}</pre>

      <h2>Environment</h2>
      <pre className="code-block">{`SCRAPER_API_URL=https://scraper.aznime.com
SCRAPER_API_KEY=sk_scr_xxxxxxxxxxxxxxxxxxxxxxxx`}</pre>
      <p>
        Keep the key in the bot environment, not in the repository. The API never asks for a
        WhatsApp credential, and the bot never needs to know which site a scraper reads.
      </p>

      <h2>Rules that keep the bot healthy</h2>
      <ul>
        <li>
          Set a timeout on the client. The API gives up at 9 seconds; a bot that waits longer holds the
          chat hostage.
        </li>
        <li>
          Branch on <code>error.code</code>, not on the message text. <code>VALIDATION_ERROR</code> is a
          user mistake, <code>SOURCE_TIMEOUT</code> deserves one retry, <code>RATE_LIMITED</code>
          deserves a wait.
        </li>
        <li>Cache the boring calls in the bot for a minute; the API already caches, this saves a round trip.</li>
        <li>Do not send raw API JSON to a chat. Map it to a few lines.</li>
        <li>Keep the scraper runtime out of the bot process. One broken selector must not restart the bot.</li>
      </ul>

      <h2>CommonJS with fetch instead of axios</h2>
      <pre className="code-block">{`const response = await fetch(
  "https://scraper.aznime.com/anilist/v1/home",
  { headers: { "x-api-key": process.env.SCRAPER_API_KEY } }
);
const payload = await response.json();
if (!payload.success) throw new Error(payload.error.code);
console.log(payload.data.trending.length);`}</pre>
    </article>
  );
}
