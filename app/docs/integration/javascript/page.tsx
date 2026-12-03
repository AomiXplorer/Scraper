export const metadata = { title: "Fetch dan Axios" };
export default function JavaScriptIntegration() {
  return <article className="prose"><h1>Fetch dan Axios</h1><p className="lede">Panggil REST API Aomi dari browser, Node.js, atau backend-mu.</p><h2>Fetch</h2><pre className="code-block">{`const params = new URLSearchParams({ query: "anime" });
const response = await fetch("https://scraper.aznime.com/api/v1/s/youtube?" + params);
const payload = await response.json();
if (!response.ok || !payload.success) {
  throw new Error(payload.error?.message || "Request gagal");
}
console.log(payload.data);`}</pre><h2>Axios (CommonJS)</h2><pre className="code-block">{`const axios = require("axios");
const { data } = await axios.get("https://scraper.aznime.com/api/v1/s/youtube", {
  params: { query: "anime" },
  timeout: 58000,
});
console.log(data.data);`}</pre><h2>POST JSON</h2><pre className="code-block">{`const response = await fetch("https://scraper.aznime.com/api/v1/s/youtube", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ query: "anime" }),
});`}</pre><h2>Respons gambar dan berkas</h2><p>Beberapa fitur Canvas, Maker, dan Random mengembalikan berkas langsung. Periksa header <code>content-type</code> sebelum memanggil <code>response.json()</code>. Gunakan <code>response.blob()</code> di browser atau <code>response.arrayBuffer()</code> di Node.js.</p><h2>Parameter dan error</h2><p>Nama parameter mengikuti dokumentasi setiap fitur. Parameter tidak dikenal atau nilai yang tidak valid mendapat <code>400 VALIDATION_ERROR</code>. Error dari sumber tetap dilaporkan sebagai error. Jika akses memakai key, tambahkan header <code>x-api-key</code>.</p><h2>Scraper mandiri</h2><p>Skrip yang diunggah menggunakan path <code>/nama-scraper/versi/endpoint</code>. Kontrak ini tetap tersedia di ruang Scraper.</p></article>;
}
