"use client";

import { useEffect, useState } from "react";
import { readVault, type VaultKey } from "./key-vault";

export interface PlaygroundKey {
  id: string;
  name: string;
  type: "free" | "premium";
  status: "active" | "revoked" | "expired";
  masked: string;
}

export function useAccountKey(userKeys: PlaygroundKey[], signedIn: boolean, premium = false) {
  const [source, setSource] = useState(userKeys.find(key => key.status === "active" && (!premium || key.type === "premium"))?.id ?? "manual");
  const [manualKey, setManualKey] = useState("");
  const [vault, setVault] = useState<VaultKey[]>([]);
  useEffect(() => {
    const available = signedIn ? readVault().filter(entry => userKeys.some(key => key.id === entry.id && key.status === "active")) : [];
    setVault(available);
    const preferred = userKeys.find(key => key.status === "active" && available.some(entry => entry.id === key.id) && (!premium || key.type === "premium"));
    if (preferred) setSource(preferred.id);
  }, [premium, signedIn, userKeys]);
  const selectedKey = signedIn ? userKeys.find(key => key.id === source) ?? null : null;
  const vaultSecret = selectedKey?.status === "active" ? vault.find(entry => entry.id === selectedKey.id)?.secret ?? "" : "";
  const needsPaste = Boolean(selectedKey) && !vaultSecret;
  const activeKey = signedIn ? (source === "manual" ? manualKey : selectedKey?.status === "active" ? vaultSecret || manualKey : "") : "";
  return { userKeys, signedIn, source, setSource: (value: string) => { setSource(value); setManualKey(""); }, manualKey, setManualKey, vault, selectedKey, needsPaste, activeKey, keyType: selectedKey?.type ?? null };
}
