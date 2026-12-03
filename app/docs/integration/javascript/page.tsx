import type { Metadata } from "next";

export const metadata: Metadata = { title: "Fetch and Axios" };

export default function JavaScriptPage() {
  return (
    <article className="prose">
      <h1 style={{ fontSize: "var(--text-display-s)" }}>Fetch and Axios</h1>
      <p className="lede" style={{ marginTop: "var(--space-md)" }}>
        The same two calls in a browser, a Node script or a serverless function.
      </p>

      <h2>Native fetch</h2>
      <pre className="code-block">{`const response = await fetch(
  "https://scraper.aznime.com/anilist/v1/search?q=naruto",
  { headers: { "x-api-key": process.env.SCRAPER_API_KEY } }
);

const payload = await response.json();

if (!payload.success) {
  throw new Error(payload.error.code + ": " + payload.error.message);
}

console.log(payload.data.results.length, "results");`}</pre>

      <h2>Axios</h2>
      <pre className="code-block">{`const axios = require("axios");

const { data } = await axios.get(
  "https://scraper.aznime.com/anilist/v1/anime/16498",
  {
    headers: { "x-api-key": process.env.SCRAPER_API_KEY },
    timeout: 12000,
  }
);

console.log(data.data.title.romaji);`}</pre>

      <h2>Path and query parameters</h2>
      <table className="table">
        <thead>
          <tr>
            <th>Kind</th>
            <th>Where it goes</th>
            <th>Example</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Path</td>
            <td>Declared in the endpoint path as <code>:name</code></td>
            <td className="mono">/anilist/v1/anime/16498</td>
          </tr>
          <tr>
            <td>Query</td>
            <td>After the endpoint path, encoded</td>
            <td className="mono">/anilist/v1/search?q=naruto&amp;page=2</td>
          </tr>
        </tbody>
      </table>
      <p>
        Unknown query parameters are ignored so a tracking suffix cannot break a call. A missing
        required parameter is a <code>422</code> with the name in the message.
      </p>

      <h2>Caching</h2>
      <p>
        Each endpoint declares its own window and the platform keeps that answer in memory, per
        instance. Responses are sent with <code>Cache-Control: no-store</code> so a CDN never serves
        a stale rate limit or a body without a log entry, and <code>x-cache</code> tells you whether
        the answer came from the store (<code>HIT</code>) or upstream (<code>MISS</code>).
      </p>
    </article>
  );
}
