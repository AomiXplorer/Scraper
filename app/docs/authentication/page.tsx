import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Authentication" };

export default function AuthenticationPage() {
  return (
    <article className="prose">
      <h1 style={{ fontSize: "var(--text-display-s)" }}>Authentication</h1>
      <p className="lede" style={{ marginTop: "var(--space-md)" }}>
        Reads are open by default and rate limited by address. A key raises the ceiling and identifies
        your traffic in the logs.
      </p>

      <h2>Sending a key</h2>
      <p>
        The key goes in <code>x-api-key</code>. An <code>Authorization: Bearer</code> header is accepted
        as well, for clients that only expose that field.
      </p>
      <pre className="code-block">{`curl https://scraper.aznime.com/api/v1/s/youtube?query=anime \\
  -H "x-api-key: sk_scr_xxxxxxxxxxxxxxxxxxxxxxxx"`}</pre>

      <h2>Getting a key</h2>
      <p>
        Keys are issued from the admin dashboard. Each one has a name, a prefix you can recognise in
        logs, its own per minute limit, and an on or off switch. The full key is shown once, when it is
        created; only its hash is stored.
      </p>
      <p>
        If the deployment sets <code>REQUIRE_API_KEY=true</code>, every request without a valid key is
        answered with <code>401 UNAUTHORIZED</code>.
      </p>

      <h2>Rate limits</h2>
      <table className="table">
        <thead>
          <tr>
            <th>Caller</th>
            <th>Default limit</th>
            <th>Headers</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>No key</td>
            <td>40 requests per minute per address</td>
            <td rowSpan={2}>
              <code>x-ratelimit-limit</code>, <code>x-ratelimit-remaining</code>
            </td>
          </tr>
          <tr>
            <td>Key</td>
            <td>240 requests per minute, set per key</td>
          </tr>
        </tbody>
      </table>
      <p>
        A request over the limit returns <code>429 RATE_LIMITED</code> with the window reset time in the
        hint. Counters live in the function instance, so a burst spread across several instances can
        briefly exceed the nominal number.
      </p>

      <h2>Handling a rejection</h2>
      <pre className="code-block">{`const response = await fetch(url, { headers: { "x-api-key": key } });
if (response.status === 401) {
  // the key is wrong or revoked: stop retrying
}
if (response.status === 429) {
  // back off until the reset time in the hint
}`}</pre>

      <p>
        See <Link href="/docs/errors">Errors</Link> for the full list, or{" "}
        <Link href="/playground">try a request</Link> without a key.
      </p>
    </article>
  );
}
