import { describe, expect, it } from "vitest";
import { GAITS, LOOK, facing, pickGait } from "./walk";

describe("facing", () => {
  it("mirrors a side-view bot only when it goes left", () => {
    expect(facing(LOOK.dog!, 1)).toContain("scaleX(1)");
    expect(facing(LOOK.dog!, -1)).toContain("scaleX(-1)");
  });

  it("turns a front-facing bot toward where it goes, never mirroring T1 Con", () => {
    expect(facing(LOOK.mochi!, 1)).toBe("scaleX(1) perspective(500px) rotateY(28deg)");
    expect(facing(LOOK.mochi!, -1)).toBe("scaleX(1) perspective(500px) rotateY(-28deg)");
  });

  it("keeps the same list of transform functions so a turn can animate", () => {
    const names = (value: string) => value.match(/[a-zA-Z]+(?=\()/g)?.join();
    expect(names(facing(LOOK.pig!, 1))).toBe(names(facing(LOOK.pig!, -1)));
  });
});

describe("gaits", () => {
  it("picks every gait by weight and never returns an unknown one", () => {
    expect(pickGait(0)).toBe("stroll");
    expect(pickGait(0.99)).toBe("jog");
    for (let i = 0; i < 200; i += 1) expect(GAITS[pickGait()]).toBeDefined();
  });
});
