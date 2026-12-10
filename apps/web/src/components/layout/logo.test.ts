import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/** The monogram is drawn in three places; its shapes must stay identical. */
function pathsOf(relativePath: string): string[] {
  const source = readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)), "utf8");
  return [...source.matchAll(/<path d="([^"]+)"/g)].map((match) => match[1] ?? "");
}

describe("KT monogram", () => {
  const component = pathsOf("./logo.tsx");

  it("has four shapes in the Logo component", () => {
    expect(component).toHaveLength(4);
  });

  it.each([
    "../../../../../docs/brand/kt-monogram.svg",
    "../../../../../docs/brand/kt-monogram-white.svg",
    "../../../../../docs/brand/kt-monogram-navy.svg",
    "../../../public/brand/kt-monogram.svg",
    "../../../public/brand/kt-monogram-white.svg",
    "../../../public/brand/kt-monogram-navy.svg",
    "../../app/icon.svg",
  ])("%s uses the same shapes", (file) => {
    expect(pathsOf(file)).toEqual(component);
  });
});
