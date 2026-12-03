export const metadata = { title: "Integrasi WhatsApp bot" };
export default function WhatsAppIntegration() {
  return <article className="prose"><h1>Integrasi WhatsApp bot</h1><p className="lede">Contoh client CommonJS untuk bot-mu. Jalankan hanya ketika ada perintah dari pengguna.</p><h2>Client API</h2><pre className="code-block">{`// aomi-api.cjs
const axios = require("axios");
const api = axios.create({
  baseURL: process.env.AOMI_API_URL || "https://scraper.aznime.com/api/v1",
  timeout: 58000,
  headers: process.env.AOMI_API_KEY ? { "x-api-key": process.env.AOMI_API_KEY } : {},
});
async function request(path, params) {
  const { data } = await api.get(path, { params });
  if (!data.success) throw new Error(data.error?.message || "Request gagal");
  return data.data;
}
module.exports = {
  youtube: query => request("/s/youtube", { query }),
  gempa: () => request("/info/gempa"),
  chat: text => request("/ai/gpt", { text }),
};`}</pre><h2>Pemakaian di handler</h2><pre className="code-block">{`const api = require("./aomi-api.cjs");
async function onSearchCommand(keyword) {
  if (!keyword.trim()) return "Masukkan kata kunci.";
  try {
    const data = await api.youtube(keyword);
    return JSON.stringify(data, null, 2);
  } catch (error) {
    return "API belum bisa menjawab: " + error.message;
  }
}`}</pre><p>Sesuaikan hasil dengan struktur bot yang kamu gunakan. Batasi panjang pesan dan ikuti rate limit API. Untuk gambar atau audio, gunakan endpoint yang sesuai dan baca respons sebagai berkas.</p></article>;
}
