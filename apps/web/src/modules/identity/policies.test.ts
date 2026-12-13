import { describe, expect, it } from "vitest";
import { hasPermission, toPermissionSet } from "./permissions";
import { adminAccessFor } from "./policies";

describe("adminAccessFor", () => {
  const admin = { platformRole: "STAFF" as const, disabledAt: null, twoFactorEnabled: true };

  it("allows an enabled team member with two-factor authentication", () => {
    expect(adminAccessFor(admin)).toBe("allowed");
  });

  it("refuses users without a platform role, disabled users and anonymous visitors", () => {
    expect(adminAccessFor({ ...admin, platformRole: null })).toBe("forbidden");
    expect(adminAccessFor({ ...admin, disabledAt: new Date() })).toBe("forbidden");
    expect(adminAccessFor(null)).toBe("forbidden");
  });

  it("sends a team member without two-factor authentication to set it up", () => {
    expect(adminAccessFor({ ...admin, twoFactorEnabled: false })).toBe("needs-two-factor");
  });
});

describe("permissions", () => {
  it("gives SUPER_ADMIN every permission and STAFF only the granted ones", () => {
    expect(hasPermission({ platformRole: "SUPER_ADMIN", permissions: new Set() }, "crm.write")).toBe(true);
    const staff = { platformRole: "STAFF" as const, permissions: toPermissionSet(["crm.read", "unknown.thing"]) };
    expect(hasPermission(staff, "crm.read")).toBe(true);
    expect(hasPermission(staff, "crm.write")).toBe(false);
    expect([...staff.permissions]).toEqual(["crm.read"]);
  });
});
