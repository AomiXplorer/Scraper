import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "scraper-security-"));
const probe = join(dir, "probe.mjs");

writeFileSync(
  probe,
  `
process.env.SUPABASE_SERVICE_ROLE_KEY = "sentinel-value";
const { loadModuleFromSource } = await import(process.env.APP_ROOT + "/lib/scraper/sandbox.ts");
const { createGuardedFetch } = await import(process.env.APP_ROOT + "/lib/net/guard.ts");

const source = \`
export const meta = { name: "Probe", slug: "probe", version: "v1", description: "probe" };
export const endpoints = [{ id: "probe", path: "/probe", title: "probe", params: [] }];
export const handlers = {
  async probe() {
    const out = {
      process: typeof process,
      require: typeof require,
      env: (() => { try { return process.env.SUPABASE_SERVICE_ROLE_KEY ? "leaked" : "blocked"; } catch (e) { return "blocked"; } })(),
    };
    try { out.dynamicImport = typeof (await import("node:fs")).readFileSync; } catch (e) { out.dynamicImport = "blocked"; }
    return out;
  },
};
\`;

const checks = [];
const mod = await loadModuleFromSource({ source, label: "probe" });
const result = await mod.handlers.probe();
checks.push(["scraper sees no process", result.process === "undefined"]);
checks.push(["scraper sees no require", result.require === "undefined"]);
checks.push(["scraper cannot read env", result.env === "blocked"]);
checks.push(["scraper cannot import node:fs", result.dynamicImport === "blocked"]);

const guarded = createGuardedFetch(new AbortController().signal);
const blocked = [
  "http://127.0.0.1/",
  "http://169.254.169.254/latest/meta-data/",
  "http://10.0.0.5/",
  "http://localhost/",
  "file:///etc/passwd",
  "https://user:pass@example.com/",
];
for (const url of blocked) {
  let allowed = false;
  try { await guarded(url); allowed = true; } catch {}
  checks.push(["blocked " + url, !allowed]);
}

let failed = 0;
for (const [name, pass] of checks) {
  console.log(pass ? "  ok  " : "  FAIL", name);
  if (!pass) failed += 1;
}
console.log(failed === 0 ? "security checks passed" : failed + " security checks failed");
process.exit(failed === 0 ? 0 : 1);
`,
  "utf8"
);

try {
  execFileSync(process.execPath, ["--import", "tsx", probe], {
    stdio: "inherit",
    env: { ...process.env, APP_ROOT: process.cwd() },
  });
} catch {
  process.exitCode = 1;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
