import { describe, expect, it } from "vitest";
import { listedTools } from "../registry/tools.meta";
import { TRACKED_TOOLS, toolFromPath } from "./analytics";

describe("analytics", () => {
  it("counts every listed tool on its own, within KunHub's limit", () => {
    for (const tool of listedTools()) expect(TRACKED_TOOLS).toHaveProperty([tool.slug]);
    expect(Object.keys(TRACKED_TOOLS).length).toBeLessThanOrEqual(50);
  });

  it("maps paths to static names only", () => {
    expect(toolFromPath("/tools/qr-code/")).toBe("qr-code");
    expect(toolFromPath("/DevKit/tools/base64")).toBe("base64");
    expect(toolFromPath("/tools/unknown-thing")).toBe("other");
    expect(toolFromPath("/")).toBe("other");
  });
});
