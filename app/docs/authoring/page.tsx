import type { Metadata } from "next";

export const metadata: Metadata = { title: "Writing a scraper" };

const FILE = `export const meta = {
  name: "AnimeSail",
  slug: "animesail",
  version: "v1",
  description: "Catalogue, episodes and schedule from the source.",
  source: "https://example.com",
  tags: ["anime"],
};

export const endpoints = [
  {
    id: "search",
    title: "Search",
    description: "Search titles by keyword.",
    method: "GET",
    path: "/search",
    cacheSeconds: 120,
    params: [
      { name: "q", in: "query", required: true, type: "string",
        description: "Keyword", example: "naruto", maxLength: 120 },
    ],
  },
];

export const handlers = {
  async search(ctx, input) {
    const html = await ctx.text("https://example.com/?s=" + encodeURIComponent(input.q));
    const titles = [...html.matchAll(/<h2 class="title">(.+?)<\\/h2>/g)].map((match) => match[1]);
    return { query: input.q, count: titles.length, titles };
  },
};`;

export default function AuthoringPage() {
  return (
    <article className="prose">
      <h1 style={{ fontSize: "var(--text-display-s)" }}>Writing a scraper</h1>
      <p className="lede" style={{ marginTop: "var(--space-md)" }}>
        Unggah file .mjs, .js, atau .cjs. Client Node.js yang mengekspor fungsi dikenali otomatis;
        kontrak Aomi tetap tersedia untuk mengatur endpoint secara rinci.
      </p>

      <h2>Client Node.js otomatis</h2>
      <p>
        Fungsi ESM, object berisi fungsi, dan CommonJS didukung. Tidak perlu menambahkan
        <code>meta</code>, <code>endpoints</code>, atau <code>handlers</code> ke client sederhana.
      </p>
      <pre className="code-block">{`export async function search(query, { page = 1 } = {}) {
  const url = new URL("https://example.com/search");
  url.searchParams.set("q", query);
  url.searchParams.set("page", String(page));
  return (await fetch(url)).json();
}`}</pre>
      <p>
        Contoh ini menjadi <code>GET /nama-file/v1/search?query=demo&amp;page=2</code>.
        <code>getHome</code> menjadi <code>/home</code>, dan <code>getEpisode</code> menjadi
        <code>/episode</code>. Nama parameter mengikuti fungsi. Nilai bawaan angka dan boolean
        dipertahankan, termasuk di object options.
      </p>
      <p>
        Dashboard menampilkan endpoint yang dikenali sebelum file didaftarkan. Slug dan versi
        bisa diisi sendiri. Shebang dan blok CLI dengan penjaga <code>import.meta.url</code> /
        <code>process.argv</code> atau <code>require.main === module</code> tidak dijalankan.
        Parameter nested, rest arguments, dan instance class memerlukan kontrak eksplisit di bawah.
      </p>

      <h2>The contract</h2>
      <pre className="code-block">{FILE}</pre>

      <h3>meta</h3>
      <p>
        <code>name</code>, <code>slug</code> and <code>version</code> are required and become the URL.
        <code>description</code> is shown on the docs page and the index.
      </p>

      <h3>endpoints</h3>
      <p>
        One entry per handler. <code>path</code> may contain path parameters written as{" "}
        <code>:name</code>. <code>params</code> drives both validation and the documentation table.
        <code>cacheSeconds</code> sets how long a successful answer is reused, 0 to 3600.
      </p>

      <h3>handlers</h3>
      <p>
        The key is the endpoint <code>id</code>. Each handler receives the context and an object of
        validated parameters, and returns JSON-serialisable data.
      </p>

      <h2>The context</h2>
      <table className="table">
        <thead>
          <tr>
            <th>Member</th>
            <th>What it does</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>ctx.fetch(url, init)</code>
            </td>
            <td>
              A fetch that refuses private addresses, caps the body at 6 MB, follows three redirects
              and times out at 12 seconds.
            </td>
          </tr>
          <tr>
            <td>
              <code>ctx.text(url)</code>
            </td>
            <td>The same call, already read as text, throwing on a non 2xx status.</td>
          </tr>
          <tr>
            <td>
              <code>ctx.json(url, init)</code>
            </td>
            <td>The same call, parsed as JSON.</td>
          </tr>
          <tr>
            <td>
              <code>ctx.log(...)</code>
            </td>
            <td>Writes to the function log with the scraper and endpoint prefixed.</td>
          </tr>
          <tr>
            <td>
              <code>ctx.signal</code>
            </td>
            <td>Aborted when the request budget runs out. Pass it to your own work.</td>
          </tr>
        </tbody>
      </table>

      <h2>What a scraper may do</h2>
      <ul>
        <li>Use plain ESM syntax and export <code>meta</code>, <code>endpoints</code>, <code>handlers</code>.</li>
        <li>
          Gunakan <code>cheerio</code>, <code>axios</code>, <code>node:url</code>, atau <code>node:buffer</code>
          melalui import atau require literal. Fetch dan Axios memakai batas jaringan per request.
        </li>
        <li>Fetch public http and https hosts.</li>
        <li>Keep the response under 2 MB and finish inside 9 seconds.</li>
      </ul>
      <p>What it may not do:</p>
      <ul>
        <li>Read environment variables, the filesystem or the network stack directly.</li>
        <li>Import another scraper or share state with one.</li>
        <li>Return a response larger than the cap, or hold the request open with a timer.</li>
      </ul>
      <div className="notice">
        Uploaded files run in a separate context with no process, no arbitrary require and no filesystem, but
        they are not a hard security boundary: the platform trusts whoever registers a scraper. Only
        the admin can register one, and that is the boundary. Treat third party .mjs as code you have
        reviewed.
      </div>

      <h2>Registering it</h2>
      <h3>From the dashboard</h3>
      <p>
        Admin, Scrapers, Add scraper. The file is checked by loading it in the sandbox before anything
        is saved; a module that throws, has no supported exported functions or imports a module that is not allowed
        is rejected with the reason. The source and the metadata go to Redis, and the
        endpoint is live without a redeploy.
      </p>
      <h3>From the repository</h3>
      <p>
        Put the file at <code>scrapers/&lt;slug&gt;/&lt;version&gt;/index.mjs</code>, add an entry to{" "}
        <code>scrapers/manifest.json</code>, and run <code>npm run scrapers:sync</code>. The import map
        is generated at build, so the file is bundled with the deployment and needs no storage.
      </p>

      <h2>Versioning</h2>
      <p>
        A breaking change means a new version: <code>v2</code> beside <code>v1</code>. Both stay live,
        both keep their own docs page, and callers migrate on their own schedule.
      </p>
    </article>
  );
}
