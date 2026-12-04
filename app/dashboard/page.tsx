import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AccountDashboard } from "@/components/dashboard/account-dashboard";
import { apiKeys, usage, whitelist } from "@/lib/accounts/store";
import { currentSession } from "@/lib/accounts/session";
import { publicUser, viewKey } from "@/lib/accounts/types";
import "./dashboard.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Dashboard — Aomi API", robots: { index: false, follow: false } };

export default async function DashboardPage() {
  const active = await currentSession().catch(() => null);
  if (!active) redirect("/login?next=/dashboard");

  const { user } = active;
  const [keys, quota, ips, whitelistOn] = await Promise.all([
    apiKeys.listForUser(user.id).catch(() => []),
    usage.peek(user.id, user.quota_limit).catch(() => ({ limit: user.quota_limit, used: 0, remaining: user.quota_limit, reset_at: new Date().toISOString() })),
    whitelist.list(user.id).catch(() => []),
    whitelist.enabled(user.id).catch(() => false),
  ]);

  return (
    <main id="main">
      <AccountDashboard
        initial={{
          ok: true,
          user: publicUser(user),
          quota,
          keys: keys.map((record) => viewKey(record)),
          whitelist: { enabled: whitelistOn, ips },
          isAdmin: user.role === "admin",
        }}
      />
    </main>
  );
}
