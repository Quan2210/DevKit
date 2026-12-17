import { describe, expect, it } from "vitest";
import { buildShareUrl, flag, intBetween, oneOf, readParam } from "./share";

describe("share link helpers", () => {
  it("builds origin + path + only the given options", () => {
    expect(buildShareUrl("https://x.test", "/tools/a", { tz: "UTC", skip: undefined })).toBe(
      "https://x.test/tools/a?tz=UTC",
    );
    expect(buildShareUrl("https://x.test", "/tools/a", {})).toBe("https://x.test/tools/a");
  });

  it("validates on read and ignores everything else", () => {
    const params = new URLSearchParams("u=ms&n=99&n2=12&f=1&z=<script>");
    expect(readParam(params, "u", oneOf(["s", "ms"] as const))).toBe("ms");
    expect(readParam(params, "z", oneOf(["s", "ms"] as const))).toBeUndefined();
    expect(readParam(params, "n", intBetween(8, 64))).toBeUndefined();
    expect(readParam(params, "n2", intBetween(8, 64))).toBe(12);
    expect(readParam(params, "f", flag)).toBe(true);
    expect(readParam(params, "missing", flag)).toBeUndefined();
  });
});
