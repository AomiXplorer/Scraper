"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { PublicBillingOrder } from "@/lib/billing/types";
import { saveVaultKey } from "@/components/docs/key-vault";

const rupiah = (amount: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(amount);
export function PaymentCheckout({ order, onChange, onClose }: { order: PublicBillingOrder; onChange: (order: PublicBillingOrder) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [now, setNow] = useState(Date.now()), [copied, setCopied] = useState(false), [qrFailed, setQrFailed] = useState(false);
  const inFlight = useRef(false);
  const paidNotified = useRef(false);
  useEffect(() => { const node = dialog.current; const previous = document.body.style.overflow; document.body.style.overflow = "hidden"; node?.showModal(); return () => { node?.close(); document.body.style.overflow = previous; }; }, []);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  useEffect(() => {
    if (order.status !== "paid" || paidNotified.current) return;
    paidNotified.current = true;
    if (order.key && order.key_id) saveVaultKey({ id: order.key_id, name: `${order.plan_name} · pembayaran`, type: "premium", secret: order.key });
    router.refresh();
  }, [order, router]);

  const act = useCallback(async (action: "check" | "cancel") => {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setError("");
    try {
      const response = await fetch(`/api/billing/orders/${order.id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action }) });
      const body = await response.json();
      if (!response.ok || !body.ok) throw new Error(body.error || "Status belum dapat diperiksa.");
      onChange(body.order);
    } catch (problem) { setError(problem instanceof Error ? problem.message : "Tidak dapat menghubungi server."); }
    finally { inFlight.current = false; setBusy(false); }
  }, [order.id, onChange]);

  useEffect(() => {
    if (order.status !== "pending") return;
    // No background requests in hidden tabs. The next foreground check recovers automatically.
    const timer = setInterval(() => { if (document.visibilityState === "visible") void act("check"); }, 35000);
    return () => clearInterval(timer);
  }, [order.id, order.status, act]);

  const parsedExpiry = order.expired_at ? Date.parse(order.expired_at) : 0;
  const expiry = Number.isFinite(parsedExpiry) ? parsedExpiry : 0;
  const seconds = Math.max(0, Math.ceil((expiry - now) / 1000));
  const wait = Math.max(0, Math.ceil((order.next_check_at - now) / 1000));
  const pending = order.status === "pending";
  const paid = order.status === "paid";
  const activePaid = paid && (!order.package_expires_at || Date.parse(order.package_expires_at) > now);
  return <dialog className="payment-dialog" ref={dialog} onCancel={event => { event.preventDefault(); onClose(); }} aria-labelledby="payment-title">
    <header className="payment-head"><span className="pricing-eyebrow">VIERRA &amp; AOMI / CHECKOUT</span><button type="button" onClick={onClose} aria-label="Tutup checkout">×</button></header>
    <p className="payment-state" role="status" aria-live="polite" data-paid={paid}>{paid ? activePaid ? "PEMBAYARAN BERHASIL" : "PEMBAYARAN TERCATAT" : pending ? "MENUNGGU PEMBAYARAN" : order.status === "creating" ? "MENYIAPKAN QRIS" : "INVOICE SELESAI"}</p>
    <h2 id="payment-title">{paid ? activePaid ? "Siap membangun lagi." : "Masa paket sudah berakhir." : `Paket ${order.plan_name}`}</h2>
    <p className="payment-intro">{paid ? activePaid ? "Paket dan key Premium sudah aktif di akunmu." : "Pembayaran ini sudah tercatat. Pilih paket baru untuk melanjutkan akses berbayar." : pending ? "Scan QRIS dari aplikasi bank atau e-wallet. Bayar sesuai total yang tertera." : order.status === "creating" ? "Invoice sedang disiapkan. Tutup dan buka kembali checkout dalam beberapa saat." : order.status === "expired" ? "Gateway mengonfirmasi invoice ini kedaluwarsa. Buat invoice baru untuk melanjutkan." : order.status === "cancelled" ? "Invoice sudah dibatalkan. Kamu bisa memilih paket lagi." : "Invoice belum berhasil dibuat. Silakan coba lagi."}</p>
    <dl className="payment-summary"><div><dt>Paket</dt><dd>{order.plan_name}</dd></div><div><dt>Harga</dt><dd>{rupiah(order.amount)}</dd></div>{order.fee > 0 ? <div><dt>Biaya gateway</dt><dd>{rupiah(order.fee)}</dd></div> : null}<div className="payment-total"><dt>Total pembayaran</dt><dd>{rupiah(order.total_payment)}</dd></div></dl>
    {pending && order.qr_image && (!expiry || seconds > 0) ? <div className="payment-qr"><img src={order.qr_image} alt={`QRIS pembayaran paket ${order.plan_name}`} width="264" height="264" referrerPolicy="no-referrer" onError={() => setQrFailed(true)} /><p>QRIS · Tekan lama gambar untuk menyimpan</p></div> : null}
    {pending && (!order.qr_image || qrFailed) ? <p className="payment-error" role="alert">Invoice sudah tercatat, tetapi gambar QRIS belum dapat ditampilkan. Jangan membuat invoice baru; simpan nomor referensi di bawah dan hubungi admin.{order.qr_image?.startsWith("https://") ? <> <a href={order.qr_image} target="_blank" rel="noopener noreferrer">Buka gambar QRIS</a>.</> : null}</p> : null}
    {pending ? <><p className="payment-timer" role="timer">{!expiry ? "Status invoice dipantau otomatis." : seconds > 0 ? `QRIS berlaku ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : "Waktu QRIS selesai. Menunggu konfirmasi akhir gateway."}</p><p className="payment-note">Status diperiksa otomatis tiap 35 detik. Jika halaman ditutup, paket akan dicocokkan lagi saat kamu kembali ke akun atau memakai API.</p><div className="payment-actions"><button type="button" className="pricing-buy" disabled={busy || wait > 0} onClick={() => void act("check")}>{busy ? "Memeriksa…" : wait > 0 ? `Cek lagi ${wait} dtk` : "Cek pembayaran"}</button><button type="button" className="pricing-text-link" disabled={busy} onClick={() => void act("cancel")}>Batalkan invoice</button></div></> : null}
    {paid ? <div className="payment-receipt"><dl className="payment-summary"><div><dt>Kuota total</dt><dd>{order.request_limit === null ? "Unlimited" : order.request_limit.toLocaleString("id-ID") + " request"}</dd></div><div><dt>Masa aktif</dt><dd>{order.package_expires_at ? new Date(order.package_expires_at).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" }) : "Lifetime"}</dd></div></dl>{order.key && activePaid ? <><label htmlFor="payment-key">API key Premium</label><input id="payment-key" readOnly value={order.key} onFocus={event => event.currentTarget.select()} /><button type="button" className="pricing-text-link" onClick={async () => { try { await navigator.clipboard.writeText(order.key!); setCopied(true); } catch { setError("Pilih dan salin key dari kolom di atas."); } }}>{copied ? "Key tersalin" : "Salin API key"}</button><p className="payment-note">Simpan key secara pribadi. Jangan bagikan di chat atau repositori publik.</p></> : <p className="payment-note">Kelola atau regenerasi key melalui Dashboard.</p>}<Link className="pricing-buy" href="/dashboard" onClick={onClose}>Buka Dashboard <span aria-hidden="true">↗</span></Link></div> : null}
    {!pending && !paid ? <button type="button" className="pricing-buy" onClick={onClose}>Kembali ke pilihan paket</button> : null}
    {error ? <p className="payment-error" role="alert">{error}</p> : null}
    <p className="payment-reference">Invoice <code>{order.id}</code>{order.deposit_reference ? <><br />Referensi gateway <code>{order.deposit_reference}</code></> : null}</p>
  </dialog>;
}
