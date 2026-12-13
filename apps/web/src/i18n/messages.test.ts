import { describe, expect, it } from "vitest";
import ar from "../../messages/ar.json";
import en from "../../messages/en.json";

/** All keys of a nested message catalog, as dotted paths. */
function keysOf(value: unknown, prefix = ""): string[] {
  if (typeof value !== "object" || value === null) return [prefix];
  return Object.entries(value).flatMap(([key, child]) => keysOf(child, prefix ? `${prefix}.${key}` : key));
}

/** ICU placeholders such as {year} used in a message. */
/**
 * Argument names: "{name}" and "{count, plural, ...}". Plural branches such as "{No leads}"
 * are text, not arguments, and differ between languages (Arabic has more plural forms).
 */
function placeholders(message: string): string[] {
  return [...new Set([...message.matchAll(/\{\s*([A-Za-z_]\w*)\s*[,}]/g)].map((match) => match[1] ?? ""))].sort();
}

function valueAt(catalog: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((node, key) => (node as Record<string, unknown>)[key], catalog);
}

describe("message catalogs", () => {
  const enKeys = keysOf(en).sort();
  const arKeys = keysOf(ar).sort();

  it("Arabic has exactly the same keys as English", () => {
    expect(arKeys).toEqual(enKeys);
  });

  it("no message is empty", () => {
    for (const key of enKeys) {
      expect(String(valueAt(en, key)).trim(), `en ${key}`).not.toBe("");
      expect(String(valueAt(ar, key)).trim(), `ar ${key}`).not.toBe("");
    }
  });

  it("translations keep the same placeholders", () => {
    for (const key of enKeys) {
      expect(placeholders(String(valueAt(ar, key))), key).toEqual(placeholders(String(valueAt(en, key))));
    }
  });
});
