import { describe, expect, it } from "vitest";
import { isAppPath } from "./app-paths";

describe("isAppPath", () => {
  it("matches the sign-in and admin pages only", () => {
    for (const path of ["/admin", "/admin/leads", "/login", "/login/two-factor"]) expect(isAppPath(path)).toBe(true);
    for (const path of ["/en", "/en/admin", "/administration", "/loginx", "/ar/contact"]) expect(isAppPath(path)).toBe(false);
  });
});
