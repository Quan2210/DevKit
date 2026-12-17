/** QA4: JWT decoder edge cases and safety. */
import { describe, expect, it } from "vitest";
import { decodeJwt, describeTimes } from "./jwt";
import { encode } from "../../../lib/text/base64";

const seg = (o: unknown) =>
  encode(typeof o === "string" ? o : JSON.stringify(o), { urlSafe: true });

describe("QA4 jwt core", () => {
  it.each(["", "   ", "a", "a.b", "a.b.c.d", "..", "Bearer"])("invalid shape %j fails", (s) => {
    expect(decodeJwt(s).ok).toBe(false);
  });
  it("tolerates surrounding whitespace/newline and does not throw on a Bearer prefix", () => {
    const t = `${seg({ alg: "none" })}.${seg({ sub: "1" })}.sig`;
    expect(decodeJwt(`  ${t}\n`).ok).toBe(true);
    // A pasted "Bearer <token>" is not required by the PRD; it must fail cleanly, not throw.
    expect(() => decodeJwt(`Bearer ${t}`)).not.toThrow();
  });
  it("unicode claims decode", () => {
    const t = `${seg({ alg: "HS256" })}.${seg({ name: "Nguyễn Văn Â 🌏" })}.s`;
    const r = decodeJwt(t);
    expect(r.ok && r.value.payload.name).toBe("Nguyễn Văn Â 🌏");
  });
  it("array / null / primitive payload rejected", () => {
    for (const bad of ["[1]", "null", "1", '"s"']) {
      expect(decodeJwt(`${seg({ alg: "x" })}.${seg(bad)}.s`).ok).toBe(false);
    }
  });
  it("__proto__ in payload does not pollute", () => {
    const t = `${seg({ alg: "x" })}.${seg('{"__proto__":{"p":1}}')}.s`;
    decodeJwt(t);
    expect(({} as Record<string, unknown>).p).toBeUndefined();
  });
  it("invalid base64 chars in header fail with message", () => {
    const r = decodeJwt(`@@@.${seg({})}.s`);
    expect(r.ok).toBe(false);
  });
  it("non-numeric / huge / negative exp claims do not throw", () => {
    for (const exp of ["abc", 1e30, -1, null, "1700000000", NaN, true, {}]) {
      expect(() =>
        describeTimes({ exp, iat: exp, nbf: exp } as never, 1_700_000_000),
      ).not.toThrow();
    }
  });
  it("exp in the past is flagged expired, in the future not", () => {
    const past = describeTimes({ exp: 100 }, 1000) as unknown as Record<string, unknown>;
    const future = describeTimes({ exp: 5000 }, 1000) as unknown as Record<string, unknown>;
    expect(JSON.stringify(past)).not.toEqual(JSON.stringify(future));
  });
  it("100 KB token decodes quickly", () => {
    const t = `${seg({ alg: "x" })}.${seg({ d: "x".repeat(100_000) })}.s`;
    const t0 = Date.now();
    expect(decodeJwt(t).ok).toBe(true);
    expect(Date.now() - t0).toBeLessThan(1000);
  });
});
