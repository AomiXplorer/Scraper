"use client";

import { useMemo } from "react";

interface Token {
  text: string;
  kind: "key" | "str" | "num" | "bool" | "null" | "punc" | "plain";
}

const PATTERN =
  /("(?:\\u[\da-fA-F]{4}|\\[^u]|[^\\"])*")(\s*:)?|\b(true|false)\b|\bnull\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  PATTERN.lastIndex = 0;
  while ((match = PATTERN.exec(source)) !== null) {
    if (match.index > lastIndex) {
      const between = source.slice(lastIndex, match.index);
      tokens.push({ text: between, kind: between.trim() && /[{}[\],:]/.test(between) ? "punc" : "plain" });
    }

    if (match[1]) {
      if (match[2]) {
        tokens.push({ text: match[1], kind: "key" });
        tokens.push({ text: match[2], kind: "punc" });
      } else {
        tokens.push({ text: match[1], kind: "str" });
      }
    } else if (match[3]) {
      tokens.push({ text: match[3], kind: "bool" });
    } else if (match[4]) {
      tokens.push({ text: match[4], kind: "num" });
    } else {
      tokens.push({ text: match[0], kind: "null" });
    }

    lastIndex = PATTERN.lastIndex;
  }

  if (lastIndex < source.length) tokens.push({ text: source.slice(lastIndex), kind: "plain" });
  return tokens;
}

export function JsonView({ value, maxHeight }: { value: unknown; maxHeight?: number }) {
  const source = useMemo(() => {
    try {
      return JSON.stringify(value, null, 2) ?? "null";
    } catch {
      return String(value);
    }
  }, [value]);

  const tokens = useMemo(() => tokenize(source), [source]);

  return (
    <pre className="json" style={maxHeight ? { maxHeight, overflow: "auto" } : undefined}>
      {tokens.map((token, index) => {
        if (token.kind === "plain") return <span key={index}>{token.text}</span>;
        return (
          <span key={index} className={`j-${token.kind}`}>
            {token.text}
          </span>
        );
      })}
    </pre>
  );
}
