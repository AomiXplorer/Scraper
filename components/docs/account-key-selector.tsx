"use client";

import Link from "next/link";
import type { useAccountKey } from "./use-account-key";

export function AccountKeySelector({ state, prefix = "play" }: { state: ReturnType<typeof useAccountKey>; prefix?: string }) {
  const { source, setSource, manualKey, setManualKey, userKeys, signedIn, needsPaste } = state;
  return <>
    <div className="play-field">
      <label htmlFor={`${prefix}-source`}>API key</label>
      <select id={`${prefix}-source`} value={source} onChange={event => setSource(event.target.value)} disabled={!signedIn}>
        {userKeys.map(key => <option key={key.id} value={key.id}>{key.masked} · {key.type}{key.status !== "active" ? ` · ${key.status}` : ""}</option>)}
        <option value="manual">{signedIn ? "Tempel API key" : "Masuk untuk memakai key akun"}</option>
      </select>
      <p className="play-hint">{signedIn ? "Key dari sesi ini terisi otomatis. Untuk key dari sesi lain, tempel secret-nya." : <><Link href="/login">Masuk</Link> untuk memakai API key akunmu.</>}</p>
    </div>
    {signedIn && (source === "manual" || needsPaste) ? <div className="play-field">
      <label htmlFor={`${prefix}-manual-key`}>Secret API key</label>
      <input id={`${prefix}-manual-key`} type="password" autoComplete="off" autoCapitalize="none" spellCheck={false} value={manualKey} onChange={event => setManualKey(event.target.value)} placeholder="API key kamu" maxLength={200} />
    </div> : null}
  </>;
}
