import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  approvedPairs,
  colors,
  contrastLevels,
  contrastRatio,
  disallowedTextPairs,
  type ColorName,
} from "./index";

const cssVariableNames: Record<ColorName, string> = {
  navy: "--color-navy",
  blue: "--color-blue",
  cyan: "--color-cyan",
  grayLight: "--color-gray-light",
  slate: "--color-slate",
  white: "--color-white",
  error: "--color-error",
};

describe("contrastRatio", () => {
  it("returns 21 for black on white and 1 for equal colors", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrastRatio("#0B1F44", "#0B1F44")).toBeCloseTo(1, 5);
  });

  it("rejects invalid colors", () => {
    expect(() => contrastRatio("blue", "#FFFFFF")).toThrow();
  });
});

describe("approved color pairs", () => {
  it.each(approvedPairs)("$foreground on $background meets WCAG for $use", (pair) => {
    const ratio = contrastRatio(colors[pair.foreground], colors[pair.background]);
    expect(ratio).toBeGreaterThanOrEqual(contrastLevels[pair.use]);
  });

  it.each(disallowedTextPairs)("$foreground on $background is not usable for body text", (pair) => {
    const ratio = contrastRatio(colors[pair.foreground], colors[pair.background]);
    expect(ratio).toBeLessThan(contrastLevels.text);
  });
});

describe("tokens.css", () => {
  const css = readFileSync(fileURLToPath(new URL("../tokens.css", import.meta.url)), "utf8");

  it.each(Object.entries(cssVariableNames))("defines %s with the same value as index.ts", (name, variable) => {
    const value = colors[name as ColorName];
    expect(css).toMatch(new RegExp(`${variable}:\\s*${value};`, "i"));
  });
});
