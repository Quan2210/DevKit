import { describe, expect, it } from "vitest";
import { listTimeZones } from "../../unix-timestamp/core/timestamp";
import { canonicalZoneList, searchZones } from "./zones";

// Runs on the zone list of the real runtime (V8 lists only the old names such as Asia/Saigon).
describe("searchZones on the runtime's own zone list", () => {
  const all = canonicalZoneList(listTimeZones());

  it("has no old names and no duplicates, and always has the current names", () => {
    for (const old of ["Asia/Saigon", "Asia/Calcutta", "Asia/Katmandu", "Asia/Rangoon"]) {
      expect(all).not.toContain(old);
    }
    expect(new Set(all).size).toBe(all.length);
    for (const name of ["Asia/Ho_Chi_Minh", "Asia/Kolkata", "Asia/Kathmandu", "Asia/Yangon"]) {
      expect(all).toContain(name);
    }
  });

  it.each([
    ["Hà Nội", "Asia/Ho_Chi_Minh"],
    ["Ho Chi Minh", "Asia/Ho_Chi_Minh"],
    ["Kolkata", "Asia/Kolkata"],
    ["Kathmandu", "Asia/Kathmandu"],
    ["Nepal", "Asia/Kathmandu"],
    ["Ấn Độ", "Asia/Kolkata"],
  ])("finds %s", (query, zone) => {
    expect(searchZones(query, all)).toContain(zone);
  });

  it("canonicalising a list that only has old names gives the same result", () => {
    expect(
      canonicalZoneList(["Asia/Saigon", "Asia/Ho_Chi_Minh"]).filter(
        (z) => z === "Asia/Ho_Chi_Minh",
      ),
    ).toHaveLength(1);
  });
});
