import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth/auth-form";
import { currentUser } from "@/lib/accounts/session";
import "../auth.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Daftar — Aomi API", robots: { index: false, follow: false } };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const user = await currentUser().catch(() => null);
  if (user) redirect("/dashboard");
  const { next } = await searchParams;

  return (
    <main id="main" className="auth-shell">
      <div className="auth-wrap">
        <Link href="/" className="auth-brand">
          <span className="mark">A</span>
          <span>aomi<span className="dot">.</span></span>
        </Link>
        <AuthForm mode="register" next={next} />
        <p style={{ textAlign: "center", marginTop: 16, fontSize: 13 }}>
          <Link href="/docs">Lihat API Docs</Link>
        </p>
      </div>
    </main>
  );
}
