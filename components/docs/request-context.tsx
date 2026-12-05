"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { PublicRestEndpoint } from "@/lib/rest-api/public-catalog";
import { requestExample } from "@/lib/request-example";
import { useAccountKey, type PlaygroundKey } from "./use-account-key";
export type { PlaygroundKey } from "./use-account-key";

function useRequestState(endpoint: PublicRestEndpoint, userKeys: PlaygroundKey[], signedIn: boolean) {
  const [method, setMethod] = useState(endpoint.method === "POST" ? "POST" : "GET");
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(endpoint.params.map(param => [param.name, param.example ?? ""])));
  const account = useAccountKey(userKeys, signedIn, endpoint.access === "premium");
  const [origin, setOrigin] = useState("https://vierraapi.my.id");

  useEffect(() => setOrigin(window.location.origin), []);

  const example = requestExample(endpoint, method, values, origin, account.activeKey);

  return { endpoint, ...account, method, setMethod, values, setValues, url: example.path, body: example.body, curl: example.curl, shareUrl: example.shareUrl };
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
