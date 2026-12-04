"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { PublicRestEndpoint } from "@/lib/rest-api/public-catalog";
import { requestExample } from "@/lib/request-example";
import { readVault, type VaultKey } from "./key-vault";

export interface PlaygroundKey {
  id: string;
  name: string;
  type: "free" | "premium";
  status: "active" | "revoked" | "expired";
  masked: string;
}

function useRequestState(endpoint: PublicRestEndpoint, userKeys: PlaygroundKey[], signedIn: boolean) {
  const [method, setMethod] = useState(endpoint.method === "POST" ? "POST" : "GET");
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(endpoint.params.map(param => [param.name, param.example ?? ""])));
  const [source, setSource] = useState(userKeys.find(key => key.status === "active" && (endpoint.access !== "premium" || key.type === "premium"))?.id ?? "manual");
  const [manualKey, setManualKey] = useState("");
  const [vault, setVault] = useState<VaultKey[]>([]);
  const [origin, setOrigin] = useState("https://vierraapi.my.id");

  useEffect(() => {
    setOrigin(window.location.origin);
    // Never use a secret left in the browser by a different account.
    const available = signedIn ? readVault().filter(entry => userKeys.some(key => key.id === entry.id && key.status === "active")) : [];
    setVault(available);
    const preferred = userKeys.find(key => key.status === "active" && available.some(entry => entry.id === key.id) && (endpoint.access !== "premium" || key.type === "premium"));
    if (preferred) setSource(preferred.id);
  }, [endpoint.access, signedIn, userKeys]);

  const selectedKey = signedIn ? userKeys.find(key => key.id === source) ?? null : null;
  const vaultSecret = selectedKey?.status === "active" ? vault.find(entry => entry.id === selectedKey.id)?.secret ?? "" : "";
  const needsPaste = Boolean(selectedKey) && !vaultSecret;
  const activeKey = signedIn ? (source === "manual" ? manualKey.trim() : selectedKey?.status === "active" ? vaultSecret || manualKey.trim() : "") : "";
  const example = requestExample(endpoint, method, values, origin, activeKey);

  function selectSource(value: string) {
    setSource(value);
    setManualKey("");
  }

  return { endpoint, userKeys, signedIn, method, setMethod, values, setValues, source, setSource: selectSource, manualKey, setManualKey, vault, selectedKey, needsPaste, activeKey, keyType: selectedKey?.type ?? null, url: example.path, body: example.body, curl: example.curl };
}

const RequestContext = createContext<ReturnType<typeof useRequestState> | null>(null);

export function RequestProvider({ endpoint, userKeys, signedIn, children }: { endpoint: PublicRestEndpoint; userKeys: PlaygroundKey[]; signedIn: boolean; children: ReactNode }) {
  const value = useRequestState(endpoint, userKeys, signedIn);
  return <RequestContext.Provider value={value}>{children}</RequestContext.Provider>;
}

export function useEndpointRequest() {
  const value = useContext(RequestContext);
  if (!value) throw new Error("RequestProvider is required");
  return value;
}
