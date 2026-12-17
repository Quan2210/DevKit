import { describe, expect, it } from "vitest";
import { repairJson } from "./repair";
import { toTypeScript } from "./typescript";

describe("D6 repairJson", () => {
  it("fixes single quotes, trailing commas, comments and unquoted keys together", () => {
    const r = repairJson(`{
  // user
  name: 'An',
  "tags": ['a', "b",],
  /* block */
  active: true,
}`);
    expect(r).not.toBeNull();
    expect(JSON.parse(r!.text)).toEqual({ name: "An", tags: ["a", "b"], active: true });
    expect(r!.changes).toEqual({
      singleQuotes: 2,
      trailingCommas: 2,
      comments: 2,
      unquotedKeys: 2,
    });
    expect(r!.lines.length).toBeGreaterThan(0);
  });
  it("leaves text inside strings alone", () => {
    const r = repairJson(`{"a": "x // not a comment, 'q'", b: 1,}`);
    expect(r && JSON.parse(r.text)).toEqual({ a: "x // not a comment, 'q'", b: 1 });
  });
  it("escapes a double quote inside a single-quoted string and unescapes \\'", () => {
    const r = repairJson(`{'a': 'say "hi" it\\'s'}`);
    expect(r && JSON.parse(r.text)).toEqual({ a: `say "hi" it's` });
  });
  it("returns null for valid JSON and for damage it cannot fix", () => {
    expect(repairJson('{"a": 1}')).toBeNull();
    expect(repairJson("{a: }")).toBeNull();
    expect(repairJson("{'a': 1")).toBeNull();
  });
  it("does not quote true, false or null used as values", () => {
    const r = repairJson("{a: true, b: null, c: false,}");
    expect(r && JSON.parse(r.text)).toEqual({ a: true, b: null, c: false });
  });
});

describe("D6 toTypeScript", () => {
  it("writes nested interfaces with optional and union members", () => {
    const ts = toTypeScript({
      id: 1,
      name: "An",
      tags: ["a", "b"],
      profile: { age: 30, "home-town": null },
      users: [{ id: 1, email: "x" }, { id: 2 }],
      mixed: [1, "a"],
      empty: [],
    });
    expect(ts).toBe(`export interface Root {
  id: number;
  name: string;
  tags: string[];
  profile: Profile;
  users: User[];
  mixed: (number | string)[];
  empty: unknown[];
}

export interface Profile {
  age: number;
  "home-town": null;
}

export interface User {
  id: number;
  email?: string;
}
`);
  });
  it("handles array and primitive roots", () => {
    expect(toTypeScript([{ a: 1 }])).toBe(
      "export interface RootItem {\n  a: number;\n}\n\nexport type Root = RootItem[];\n",
    );
    expect(toTypeScript("x")).toBe("export type Root = string;\n");
    expect(toTypeScript([1, 2])).toBe("export type Root = number[];\n");
  });
});
