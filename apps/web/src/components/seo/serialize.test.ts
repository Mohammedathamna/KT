import { describe, expect, it } from "vitest";
import { serializeJsonLd } from "./serialize";

describe("serializeJsonLd", () => {
  it("cannot be used to close the script element", () => {
    const output = serializeJsonLd({ name: "</script><script>alert(1)</script>", note: "<!--" });
    expect(output).not.toContain("<");
    expect(JSON.parse(output)).toEqual({ name: "</script><script>alert(1)</script>", note: "<!--" });
  });
});
