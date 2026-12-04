import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Authentication" };

export default function AuthenticationPage() {
  return (
    <article className="prose">
      <h1 style={{ fontSize: "var(--text-display-s)" }}>Authentication</h1>
      <p className="lede" style={{ marginTop: "var(--space-md)" }}>
        Setiap request ke REST API lewat satu jalur otorisasi. Hak akses melekat pada API key, kuota harian
        melekat pada akun.
      </p>

      <h2>Mengirim key</h2>
      <p>
        Kirim key di header <code>Authorization: Bearer</code>. Header <code>x-api-key</code> tetap diterima
        untuk kompatibilitas dengan bot lama. Key tidak pernah ditaruh di URL, log, atau pesan error.
      </p>
      <pre className="code-block">{`curl https://vierraapi.my.id/api/v1/s/youtube?query=anime \\
  -H "Authorization: Bearer aomix_xxxxxxxxxxxxxxxx"`}</pre>

      <h2>Mendapatkan key</h2>
      <p>
        Daftar di <Link href="/register">/register</Link>, lalu buat key di{" "}
        <Link href="/dashboard">dashboard</Link>. Setiap key berawalan <code>aomix_</code>. Akun gratis
        mendapat key acak 22 karakter yang dibuat otomatis oleh server. Akun <strong>Premium</strong> dan
        admin boleh memilih isi key-nya sendiri (8 sampai 40 huruf kecil, angka, <code>-</code> atau{" "}
        <code>_</code>) selama belum dipakai akun lain. Key yang dibuat sendiri selalu bertipe{" "}
        <strong>Free</strong>; secret ditampilkan satu kali dan server hanya menyimpan hash-nya.
      </p>
      <p>
        <strong>Premium API Key</strong> hanya diterbitkan admin dari panel admin, dengan masa berlaku
        (1/7/30/90/180/365 hari, tanggal khusus, atau lifetime). User tidak punya cara mengubah tipe,
        expiration, atau akses Premium miliknya sendiri. Paket premium dibeli lewat WhatsApp; lihat{" "}
        <Link href="/docs/pricing">Harga &amp; paket</Link>.
      </p>

      <h2>Scraper tanpa key</h2>
      <p>
        Endpoint scraper mandiri di <code>/:source/:version</code> terbuka tanpa API key. Request tanpa key
        dijawab dengan rate limit per IP, jadi halaman <Link href="/scraper">/scraper</Link> bisa dipakai
        langsung. API key hanya dipakai untuk menaikkan rate limit, dan wajib untuk semua endpoint{" "}
        <code>/api/v1</code>.
      </p>

      <h2>Tiga hal yang berbeda</h2>
      <table className="table">
        <thead>
          <tr>
            <th>Konsep</th>
            <th>Melekat pada</th>
            <th>Default</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Akses Free / Premium</td>
            <td>API key</td>
            <td>Key baru selalu Free</td>
          </tr>
          <tr>
            <td>Kuota harian</td>
            <td>Akun (semua key digabung)</td>
            <td>100 request per hari, reset 00:00 UTC</td>
          </tr>
          <tr>
            <td>Rate limit per menit</td>
            <td>API key</td>
            <td>240/menit per API key</td>
          </tr>
        </tbody>
      </table>
      <p>
        Premium tidak berarti unlimited. Kalau satu akun punya key Premium dan key Free, request dengan key
        Free tetap diperlakukan sebagai Free.
      </p>

      <h2>Kalau key bermasalah</h2>
      <ul>
        <li><code>401 INVALID_API_KEY</code> atau <code>API_KEY_REVOKED</code>: key salah atau sudah dicabut.</li>
        <li><code>410 API_KEY_EXPIRED</code>: minta admin memperpanjang atau buat key baru.</li>
        <li><code>403 PREMIUM_REQUIRED</code>: endpoint Premium, key Free.</li>
        <li><code>403 IP_NOT_ALLOWED</code>: whitelist aktif dan IP ini tidak terdaftar.</li>
        <li><code>429 DAILY_QUOTA_EXCEEDED</code>: kuota harian habis, body memuat waktu reset.</li>
      </ul>

      <h2>Header kuota</h2>
      <p>
        Setiap respons dari key yang terikat akun membawa <code>x-quota-limit</code>,{" "}
        <code>x-quota-used</code>, <code>x-quota-remaining</code>, dan <code>x-quota-reset</code>. Nilai
        <code>unlimited</code> berarti admin memberi kuota tanpa batas.
      </p>

      <h2>API key wajib</h2>
      <p>
        Setiap endpoint di <code>/api/v1</code> butuh API key, termasuk endpoint Free. Tanpa key, request
        dijawab <code>401 API_KEY_REQUIRED</code>. Buat akun gratis di <a href="/register">/register</a>,
        lalu buat key pertamamu di <a href="/dashboard">/dashboard</a>.
      </p>
      <p>
        Endpoint Premium tetap menolak key Free dengan <code>403 PREMIUM_REQUIRED</code>. Premium hanya
        diterbitkan admin, tidak bisa diaktifkan sendiri dari dashboard.
      </p>
    </article>
  );
}
