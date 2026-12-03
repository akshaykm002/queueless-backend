import { describe, expect, it } from "vitest";
import { Types } from "mongoose";
import Branch, { branchStatuses } from "../modules/branches/models/Branch.js";

describe("Branch model", () => {
  it("requires organization and name, trims name, and defaults active", async () => {
    const branch = new Branch({
      organizationId: new Types.ObjectId(),
      name: "  Main Clinic  ",
      address: { city: "  Toronto " },
      contact: { email: "  MAIN@EXAMPLE.COM " },
    });

    expect(branch.name).toBe("Main Clinic");
    expect(branch.address?.city).toBe("Toronto");
    expect(branch.contact?.email).toBe("main@example.com");
    expect(branch.status).toBe("active");
    expect(branchStatuses).toEqual(["active", "inactive"]);
    await branch.validate();
  });

  it("requires an organization and branch name", async () => {
    const branch = new Branch();

    await expect(branch.validate()).rejects.toHaveProperty(
      "errors.organizationId"
    );
    await expect(branch.validate()).rejects.toHaveProperty("errors.name");
  });

  it("declares only the approved tenant/status/name compound index", () => {
    const indexes = Branch.schema.indexes();

    expect(indexes).toHaveLength(1);
    expect(indexes[0]?.[0]).toEqual({
      organizationId: 1,
      status: 1,
      name: 1,
    });
  });
});
