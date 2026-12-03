import { parse, type Node } from "acorn";

export const ALLOWED_MODULES = new Set(["cheerio", "axios", "node:url", "url", "node:buffer", "buffer"]);

// Acorn supplies ESTree nodes. Only the fields used by the compiler are described here.
export interface SyntaxNode extends Node {
  [key: string]: unknown;
  name?: string;
  value?: unknown;
  body?: SyntaxNode[];
}

function walk(node: unknown, visit: (node: SyntaxNode) => void): void {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) { node.forEach(value => walk(value, visit)); return; }
  const record = node as SyntaxNode;
  if (typeof record.type !== "string") return;
  visit(record);
  for (const [key, value] of Object.entries(record)) if (key !== "loc") walk(value, visit);
}

function isCliGuard(node: SyntaxNode): boolean {
  if (node.type !== "IfStatement") return false;
  let argv = false, meta = false, main = false;
  walk(node.test, child => {
    if (child.type === "MetaProperty") meta = true;
    if (child.type !== "MemberExpression") return;
    const object = child.object as SyntaxNode, property = child.property as SyntaxNode;
    if (object?.name === "process" && property?.name === "argv") argv = true;
    if (object?.name === "require" && property?.name === "main") main = true;
  });
  return (argv && meta) || main;
}

export function parseSource(source: string): SyntaxNode {
  return parse(source, { ecmaVersion: "latest", sourceType: "module", allowHashBang: true }) as unknown as SyntaxNode;
}

export function toRunnableSource(raw: string): string {
  const source = raw.replace(/^\uFEFF/, "");
  const tree = parseSource(source);
  const edits: { start: number; end: number; text: string }[] = [];
  const bindings = new Map<string, string>();
  let defaultBinding = "undefined", commonJs = false;
  const replace = (node: SyntaxNode, text: string) => edits.push({ start: node.start, end: node.end, text });
  if (source.startsWith("#!")) edits.push({ start: 0, end: source.indexOf("\n") < 0 ? source.length : source.indexOf("\n"), text: "" });
  const permitted = (name: unknown): string => {
    if (typeof name !== "string" || !ALLOWED_MODULES.has(name)) {
      throw new Error(`Import "${String(name)}" tidak didukung. Modul yang tersedia: ${[...ALLOWED_MODULES].join(", ")}.`);
    }
    return `__import(${JSON.stringify(name)})`;
  };
  const declarations = (node: SyntaxNode) => {
    if (node.type === "VariableDeclaration") {
      for (const declaration of node.declarations as SyntaxNode[]) {
        const id = declaration.id as SyntaxNode;
        if (id.type !== "Identifier") throw new Error("Export destructuring belum didukung; ekspor variabel dengan nama.");
        bindings.set(id.name!, id.name!);
      }
    } else {
      const id = node.id as SyntaxNode;
      if (id?.name) bindings.set(id.name, id.name);
    }
  };
  for (const node of tree.body ?? []) {
    if (isCliGuard(node)) { replace(node, ""); continue; }
    if (node.type === "ImportDeclaration") {
      const target = permitted((node.source as SyntaxNode).value);
      const statements = (node.specifiers as SyntaxNode[]).map(specifier => {
        const local = (specifier.local as SyntaxNode).name!;
        if (specifier.type === "ImportNamespaceSpecifier") return `const ${local} = ${target};`;
        const imported = specifier.type === "ImportDefaultSpecifier" ? "default" : String((specifier.imported as SyntaxNode).name ?? (specifier.imported as SyntaxNode).value);
        return `const ${local} = ${target}[${JSON.stringify(imported)}];`;
      });
      replace(node, statements.join("\n")); continue;
    }
    if (node.type === "ExportAllDeclaration" || (node.type === "ExportNamedDeclaration" && node.source)) {
      throw new Error("Re-export file lain belum didukung. Unggah satu file scraper mandiri.");
    }
    if (node.type === "ExportNamedDeclaration") {
      const declaration = node.declaration as SyntaxNode | null;
      if (declaration) { declarations(declaration); edits.push({ start: node.start, end: declaration.start, text: "" }); }
      else {
        for (const specifier of node.specifiers as SyntaxNode[]) {
          const exported = specifier.exported as SyntaxNode, local = specifier.local as SyntaxNode;
          const name = String(exported.name ?? exported.value);
          if (name === "default") defaultBinding = local.name!;
          else bindings.set(name, local.name!);
        }
        replace(node, "");
      }
    }
    if (node.type === "ExportDefaultDeclaration") {
      const declaration = node.declaration as SyntaxNode;
      const id = declaration.id as SyntaxNode | null;
      if ((declaration.type === "FunctionDeclaration" || declaration.type === "ClassDeclaration") && id?.name) {
        defaultBinding = id.name; edits.push({ start: node.start, end: declaration.start, text: "" });
      } else {
        defaultBinding = "__scraper_default";
        edits.push({ start: node.start, end: declaration.start, text: "const __scraper_default = " });
      }
    }
    walk(node, child => {
      if (child.type === "MetaProperty") throw new Error("import.meta hanya didukung pada penjaga CLI. Pindahkan akses file lokal ke luar scraper.");
      if (child.type === "CallExpression" && (child.callee as SyntaxNode)?.name === "require") {
        const args = child.arguments as SyntaxNode[];
        if (args.length !== 1 || args[0].type !== "Literal") throw new Error("require() harus memakai nama modul literal yang didukung.");
        replace(child, `${permitted(args[0].value)}.default`);
      }
      if (child.type === "MemberExpression") {
        const object = child.object as SyntaxNode;
        if (object?.name === "exports" || (object?.name === "module" && (child.property as SyntaxNode)?.name === "exports")) commonJs = true;
      }
    });
  }
  let code = source;
  for (const edit of edits.sort((a, b) => b.start - a.start)) code = code.slice(0, edit.start) + edit.text + code.slice(edit.end);
  const named = [...bindings].map(([name, local]) => `[${JSON.stringify(name)}]: ${local}`).join(",\n");
  return `(async () => {\n"use strict";\n${commonJs ? "const module = { exports: {} }; const exports = module.exports;" : ""}\n${code}\nreturn {
meta: ${bindings.get("meta") ?? '(typeof meta === "undefined" ? undefined : meta)'},
endpoints: ${bindings.get("endpoints") ?? '(typeof endpoints === "undefined" ? undefined : endpoints)'},
handlers: ${bindings.get("handlers") ?? '(typeof handlers === "undefined" ? undefined : handlers)'},
default: ${defaultBinding === "undefined" && commonJs ? "module.exports" : defaultBinding},
named: {${named}}
};\n})()`;
}
