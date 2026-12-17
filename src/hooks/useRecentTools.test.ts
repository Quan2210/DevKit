import { describe, expect, it } from "vitest";
import { MAX_RECENT_TOOLS, parseRecent, withVisit } from "./useRecentTools";

describe("recent tools list", () => {
  it("keeps only well-formed ids, without duplicates, at most five", () => {
    expect(parseRecent("json,json,<b>,base64,,UPPER,a b,xml,hash,uuid,regex")).toEqual([
      "json",
      "base64",
      "xml",
      "hash",
      "uuid",
    ]);
    expect(parseRecent("")).toEqual([]);
  });

  it("moves a revisited tool to the front and drops the oldest past the cap", () => {
    expect(withVisit(["a", "b", "c"], "c")).toEqual(["c", "a", "b"]);
    const full = ["a", "b", "c", "d", "e"];
    expect(withVisit(full, "z")).toEqual(["z", "a", "b", "c", "d"]);
    expect(withVisit(full, "z")).toHaveLength(MAX_RECENT_TOOLS);
  });
});
