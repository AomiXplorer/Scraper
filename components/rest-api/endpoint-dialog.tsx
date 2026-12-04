"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { RestEndpoint } from "./endpoint";
import { keepModalFocus } from "../modal-focus";
import type { PublicRestEndpoint } from "@/lib/rest-api/public-catalog";

export function EndpointDialog({ endpoint, items, base, onSelect, onClose }: { endpoint: PublicRestEndpoint; items: PublicRestEndpoint[]; base: string; onSelect: (id: string) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null), timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [closing, setClosing] = useState(false);
  const close = () => {
    if (closing) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { onClose(); return; }
    setClosing(true); timer.current = setTimeout(onClose, 180);
  };
  useEffect(() => {
    const element = dialog.current!;
    const overflow = document.body.style.overflowY, previous = document.activeElement as HTMLElement | null;
    element.showModal(); document.body.style.overflowY = "hidden";
    return () => { if (timer.current) clearTimeout(timer.current); element.close(); document.body.style.overflowY = overflow; if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  const position = items.findIndex(item => item.id === endpoint.id);
  return <dialog ref={dialog} onKeyDown={keepModalFocus} className="rest-dialog" data-closing={closing} aria-labelledby="rest-dialog-title" onCancel={event => { event.preventDefault(); close(); }} onClick={event => { if (event.target === event.currentTarget) { const box = event.currentTarget.getBoundingClientRect(); if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) close(); } }}>
    <header className="rest-dialog__top"><div><span className="rest-method">GET / POST</span><h2 id="rest-dialog-title">{endpoint.name}</h2></div><button type="button" className="rest-icon-button" autoFocus aria-label="Tutup detail endpoint" onClick={close}><svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.5" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg></button></header>
    <div className="rest-dialog__body"><div className="rest-dialog__description"><code>{endpoint.path}</code><p>{endpoint.description}</p><Link href={`/docs/rest/${endpoint.id}`}>Buka halaman referensi</Link></div><RestEndpoint key={endpoint.id} endpoint={endpoint} base={base} compact /></div>
    <footer className="rest-dialog__bottom"><button type="button" className="copy" disabled={position <= 0 || closing} onClick={() => onSelect(items[position - 1].id)}>Sebelumnya</button><span>{position + 1} dari {items.length}</span><button type="button" className="copy" disabled={position < 0 || position >= items.length - 1 || closing} onClick={() => onSelect(items[position + 1].id)}>Berikutnya</button></footer>
  </dialog>;
}
