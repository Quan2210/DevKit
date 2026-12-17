import { describe, expect, it } from "vitest";
import { validateCron } from "./cron";

describe("validateCron (A7: every error, not only the first)", () => {
  it("is empty for blank and for valid expressions", () => {
    expect(validateCron("", false)).toEqual([]);
    expect(validateCron("*/5 9-17 * * 1-5", false)).toEqual([]);
    expect(validateCron("@daily", false)).toEqual([]);
  });

  it("flags minute 65 with its range", () => {
    const issues = validateCron("65 * * * *", false);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ index: 0, key: "minute" });
    expect(issues[0]!.message).toContain("0 đến 59");
  });

  it("lists all invalid fields", () => {
    const issues = validateCron("65 25 32 13 9", false);
    expect(issues.map((issue) => issue.key)).toEqual(["minute", "hour", "dom", "month", "dow"]);
  });

  it("reports a wrong field count as one whole-expression issue", () => {
    expect(validateCron("* * *", false)).toMatchObject([{ index: -1, key: null }]);
    expect(validateCron("@nope", false)).toMatchObject([{ index: -1 }]);
  });
});
