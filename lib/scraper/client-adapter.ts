import { parseSource, type SyntaxNode } from "./source";
import type { EndpointSpec, HandlerInput, ParamSpec, ScraperMeta, ScraperModule } from "./types";

export type ModuleIdentity = Partial<Pick<ScraperMeta, "name" | "slug" | "version" | "description">>;
type ClientFunction = (...args: unknown[]) => unknown;
interface Field { name: string; type: "string" | "number" | "boolean"; }
type Argument = { kind: "value"; field: Field } | { kind: "object"; fields: Field[]; optional: boolean };

function signature(fn: ClientFunction): SyntaxNode[] {
  const text = Function.prototype.toString.call(fn);
  let expression: SyntaxNode;
  try {
    const statement = parseSource(`(${text})`).body![0];
    expression = statement.expression as SyntaxNode;
  } catch {
    try {
      const statement = parseSource(`({${text}})`).body![0];
      expression = (((statement.expression as SyntaxNode).properties as SyntaxNode[])[0].value) as SyntaxNode;
    } catch { throw new Error("Fungsi tidak dapat dibaca. Ekspor fungsi biasa atau gunakan meta, endpoints, handlers."); }
  }
  if (!Array.isArray(expression.params)) throw new Error("Ekspor instance class belum didukung. Ekspor fungsi atau object berisi fungsi.");
  return expression.params as SyntaxNode[];
}

function parameters(fn: ClientFunction): { params: ParamSpec[]; args: Argument[] } {
  const params: ParamSpec[] = [], args: Argument[] = [];
  const add = (pattern: SyntaxNode, optional: boolean, publicName?: string): Field => {
    const assignment = pattern.type === "AssignmentPattern";
    const id = (assignment ? pattern.left : pattern) as SyntaxNode;
    if (id.type !== "Identifier") throw new Error("Parameter nested/rest belum didukung otomatis. Gunakan kontrak meta, endpoints, handlers untuk fungsi ini.");
    const name = publicName ?? id.name!;
    if (params.some(param => param.name === name)) throw new Error(`Parameter "${name}" muncul dua kali; gunakan kontrak endpoint eksplisit.`);
    const fallback = assignment ? pattern.right as SyntaxNode : undefined;
    const value = fallback?.type === "Literal" ? fallback.value : undefined;
    const type = typeof value === "number" ? "number" : typeof value === "boolean" ? "boolean" : "string";
    params.push({ name, in: "query", required: !optional && !assignment, type, description: `Parameter ${name}.`, ...(value !== undefined && value !== null ? { default: String(value), example: String(value) } : {}) });
    return { name, type };
  };
  for (const parameter of signature(fn)) {
    const optional = parameter.type === "AssignmentPattern";
    const pattern = (optional ? parameter.left : parameter) as SyntaxNode;
    if (pattern.type === "ObjectPattern") {
      const fields = (pattern.properties as SyntaxNode[]).map(property => {
        if (property.type !== "Property" || property.computed) throw new Error("Options dengan rest/computed key perlu kontrak endpoint eksplisit.");
        const key = property.key as SyntaxNode;
        return add(property.value as SyntaxNode, optional, String(key.name ?? key.value));
      });
      args.push({ kind: "object", fields, optional });
    } else args.push({ kind: "value", field: add(parameter, false) });
  }
  return { params, args };
}

function read(field: Field, input: HandlerInput): unknown {
  const value = input[field.name];
  if (value === undefined || value === "") return undefined;
  if (field.type === "number") {
    const number = Number(value);
    if (!Number.isFinite(number)) throw new Error(`Parameter "${field.name}" harus berupa angka.`);
    return number;
  }
  if (field.type === "boolean") {
    if (value !== "true" && value !== "false") throw new Error(`Parameter "${field.name}" harus true atau false.`);
    return value === "true";
  }
  return value;
}

function fallbackName(label: string): string {
  return label.split("/").at(-1)!.replace(/\.(?:mjs|cjs|js)$/i, "").replace(/\s*\(\d+\)$/, "").replace(/[-_.](?:client|scraper|api)$/i, "") || "scraper";
}

export function adaptClientModule(value: unknown, label: string, identity: ModuleIdentity = {}): ScraperModule {
  const namespace = value as { named?: Record<string, unknown>; default?: unknown };
  const named = namespace.named ?? {};
  const functions: { name: string; fn: ClientFunction; owner: unknown }[] = [];
  const seen = new Set<unknown>();
  let containerName: string | undefined;
  const add = (name: string, fn: unknown, owner: unknown) => {
    if (typeof fn !== "function" || seen.has(fn)) return;
    seen.add(fn); functions.push({ name, fn: fn as ClientFunction, owner });
  };
  const object = (owner: unknown, name?: string) => {
    if (!owner || typeof owner !== "object") return;
    const entries = Object.entries(owner).filter(([, fn]) => typeof fn === "function");
    if (entries.length && name) containerName = name;
    for (const [key, fn] of entries) add(key, fn, owner);
  };
  if (typeof namespace.default === "function") add(namespace.default.name || "run", namespace.default, undefined);
  else object(namespace.default);
  for (const [name, fn] of Object.entries(named)) add(name, fn, undefined);
  for (const [name, owner] of Object.entries(named)) object(owner, name);
  if (!functions.length) throw new Error(`${label}: tidak ada fungsi yang diekspor. Gunakan export function, export default { fungsi }, atau module.exports.`);
  const name = identity.name || containerName || fallbackName(label);
  let slug = identity.slug || name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 31);
  if (slug.length < 2) slug = `scraper-${slug || "baru"}`;
  const endpoints: EndpointSpec[] = [];
  const handlers: ScraperModule["handlers"] = {};
  for (const { name: functionName, fn, owner } of functions) {
    const id = functionName.replace(/^get(?=[A-Z])/, "").replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "");
    if (!id || endpoints.some(endpoint => endpoint.id === id)) throw new Error(`Nama fungsi "${functionName}" menghasilkan endpoint ganda atau kosong; gunakan nama berbeda.`);
    const { params, args } = parameters(fn);
    endpoints.push({ id, method: "GET", path: `/${id}`, title: functionName, description: `Menjalankan ${functionName} dari client Node.js.`, params, cacheSeconds: 60 });
    handlers[id] = async (_ctx, input) => fn.apply(owner, args.map(argument => {
      if (argument.kind === "value") return read(argument.field, input);
      const entries = argument.fields.flatMap(field => { const value = read(field, input); return value === undefined ? [] : [[field.name, value]]; });
      return entries.length || !argument.optional ? Object.fromEntries(entries) : undefined;
    }));
  }
  return { meta: { name, slug, version: identity.version || "v1", description: identity.description || "REST API dari fungsi client Node.js." }, endpoints, handlers, format: "node-client" };
}
