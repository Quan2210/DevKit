import { describe, expect, it } from "vitest";
import { fromFileList, listViewable, openingOrder, resolvePath } from "./fileSet";

const inFolder = (path: string, content = "x") => {
  const file = new File([content], path.split("/").pop()!);
  Object.defineProperty(file, "webkitRelativePath", { value: path });
  return file;
};

describe("fileSet", () => {
  it("strips the folder name and skips hidden files and node_modules", () => {
    const picked = fromFileList([
      inFolder("site/index.html"),
      inFolder("site/.git/config"),
      inFolder("site/node_modules/a/b.html"),
      inFolder("site/css/a.css"),
    ]);
    expect(picked.folder).toBe(true);
    expect(picked.files.map((item) => item.path)).toEqual(["index.html", "css/a.css"]);
  });

  it("lists viewable files, root first, and opens the preferred one", () => {
    const { files } = fromFileList(
      ["s/pages/a.html", "s/z.html", "s/index.html", "s/logo.png"].map((path) => inFolder(path)),
    );
    const listing = listViewable(files, [".html"]);
    expect(listing.listed.map((item) => item.path)).toEqual([
      "index.html",
      "z.html",
      "pages/a.html",
    ]);
    expect(listing.others).toBe(1);
    expect(openingOrder(listing.listed, "z.html")[0]!.path).toBe("z.html");
  });

  it("resolves relative references and refuses everything else", () => {
    expect(resolvePath("pages/a.html", "../img/my%20logo.png?v=1")).toBe("img/my logo.png");
    expect(resolvePath("pages/a.html", "./b.css")).toBe("pages/b.css");
    expect(resolvePath("pages/a.html", "/root.css")).toBe("root.css");
    for (const ref of [
      "https://x.test/a.png",
      "//x.test/a",
      "data:,x",
      "#top",
      "../../up.png",
      "",
    ]) {
      expect(resolvePath("pages/a.html", ref)).toBeNull();
    }
  });
});
