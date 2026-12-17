import { describe, expect, it } from "vitest";
import { ULID, UUID_V7, formatUuid, generateIds, inspectUuid } from "./uuid";

const fixed = (byte: number) => ({
  getRandomValues: ((bytes: Uint8Array) => bytes.fill(byte)) as never,
});

describe("generateIds v7", () => {
  it("puts the clock in the first 48 bits and sets version 7 and the RFC variant", () => {
    const ms = 0x0189_abcd_ef01;
    const r = generateIds("v7", 1, { crypto: fixed(0xff), now: () => ms });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const id = r.value[0]!;
    expect(id.replace(/-/g, "").slice(0, 12)).toBe("0189abcdef01");
    expect(id[14]).toBe("7");
    expect(UUID_V7.test(id)).toBe(true);
    expect(inspectUuid(id)).toMatchObject({
      valid: true,
      version: 7,
      variant: "rfc",
      timestampMs: ms,
    });
  });
  it("is sorted and unique inside a batch even in one millisecond", () => {
    const r = generateIds("v7", 500, { now: () => 1_700_000_000_000 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(new Set(r.value).size).toBe(500);
    expect([...r.value].sort()).toEqual(r.value);
  });
});

describe("generateIds ulid and nil", () => {
  it("ULID has 26 Crockford characters and a decodable time", () => {
    const ms = 1_700_000_000_000;
    const r = generateIds("ulid", 3, { now: () => ms });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    for (const id of r.value) {
      expect(ULID.test(id)).toBe(true);
      expect(inspectUuid(id)).toMatchObject({ family: "ulid", timestampMs: ms });
    }
    expect([...r.value].sort()).toEqual(r.value);
  });
  it("known ULID time prefix for ms = 0 is ten zeros", () => {
    const r = generateIds("ulid", 1, { crypto: fixed(0), now: () => 0 });
    expect(r.ok && r.value[0]).toBe("0".repeat(26));
  });
  it("NIL and formatting options", () => {
    const r = generateIds("nil", 2, { format: { braces: true, noHyphens: true, uppercase: true } });
    expect(r.ok && r.value).toEqual([
      "{00000000000000000000000000000000}",
      "{00000000000000000000000000000000}",
    ]);
    expect(formatUuid("abcdef01-2345-4678-89ab-cdef01234567", { uppercase: true })).toBe(
      "ABCDEF01-2345-4678-89AB-CDEF01234567",
    );
  });
  it("fails without Web Crypto", () => {
    expect(generateIds("v7", 1, { crypto: {} }).ok).toBe(false);
    expect(generateIds("ulid", 1, { crypto: {} }).ok).toBe(false);
    expect(generateIds("v7", 0).ok).toBe(false);
  });
});

describe("inspectUuid", () => {
  it.each([
    ["550e8400-e29b-41d4-a716-446655440000", 4],
    ["{550E8400-E29B-41D4-A716-446655440000}", 4],
    ["550e8400e29b41d4a716446655440000", 4],
    ["urn:uuid:6ba7b810-9dad-11d1-80b4-00c04fd430c8", 1],
  ])("reads %s as version %i", (text, version) => {
    expect(inspectUuid(text)).toMatchObject({ valid: true, version });
  });
  it("recognises nil and rejects garbage", () => {
    expect(inspectUuid("00000000-0000-0000-0000-000000000000")).toMatchObject({ nil: true });
    expect(inspectUuid("not-a-uuid").valid).toBe(false);
    expect(inspectUuid("550e8400-e29b-41d4-a716-44665544000").valid).toBe(false);
  });
});
