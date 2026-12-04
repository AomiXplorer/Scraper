"use client";
import { useEffect, useRef, useState } from "react";
import { keepModalFocus } from "./modal-focus";

type Target = { id?: string; slug: string; version: string; meta: { name: string } };
export function DeleteScraperDialog({ target, onClose, onDeleted }: { target: Target; onClose: () => void; onDeleted: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef<AbortController | null>(null), mounted = useRef(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  useEffect(() => {
    mounted.current = true;
    const element = dialog.current!, previous = document.activeElement as HTMLElement | null, overflow = document.body.style.overflowY;
    element.showModal(); document.body.style.overflowY = "hidden";
    return () => { mounted.current = false; request.current?.abort(); element.close(); document.body.style.overflowY = overflow; if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  async function remove() {
    if (busy || !target.id) return;
    setBusy(true); setError(null);
    const controller = new AbortController(); request.current = controller;
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(`/api/admin/scrapers/${encodeURIComponent(target.id)}`, { method: "DELETE", signal: controller.signal });
      const body = await response.json(); if (!response.ok || !body.ok) throw new Error(body.error || "Scraper belum berhasil dihapus.");
      if (mounted.current) onDeleted();
    } catch (problem) { if (mounted.current) { setError(controller.signal.aborted ? "Koneksi terputus. Muat ulang daftar untuk memeriksa hasil penghapusan." : problem instanceof Error ? problem.message : "Gagal menghapus scraper."); setBusy(false); } }
    finally { clearTimeout(timeout); if (request.current === controller) request.current = null; }
  }
  return <dialog ref={dialog} className="admin-delete-dialog" onKeyDown={keepModalFocus} aria-labelledby="delete-scraper-heading" aria-describedby="delete-scraper-description" onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <h2 id="delete-scraper-heading">Hapus {target.meta.name}?</h2><p id="delete-scraper-description">File unggahan dan endpoint <code>/{target.slug}/{target.version}</code> akan dihapus. Tindakan ini tidak dapat dibatalkan.</p>
    {error ? <p className="notice notice--error" role="alert">{error}</p> : null}
    <div className="admin-delete-dialog__actions"><button type="button" autoFocus className="key key--ghost" disabled={busy} onClick={onClose}>Batal</button><button type="button" className="key key--danger" disabled={busy} aria-busy={busy} onClick={remove}>{busy ? "Menghapus…" : "Hapus scraper"}</button></div>
  </dialog>;
}
