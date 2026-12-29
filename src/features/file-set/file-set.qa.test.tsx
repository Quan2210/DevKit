/**
 * Independent QA tests for docs/design/preview-file-list-spec.md. Each test states what the spec
 * requires; a failing test is a product defect (or regression), not a test to be adjusted.
 */
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_KEYS, storage } from "../../lib/storage";
import { MAX_LISTED_FILES, fromDataTransfer, fromFileList } from "../../lib/io/fileSet";
import { renderMarkdown } from "../markdown-preview/core/pipeline";
import { HtmlPreview } from "../html-preview/HtmlPreview";
import { MarkdownPreview } from "../markdown-preview/MarkdownPreview";
import { inlineHtmlAssets } from "./assets";

vi.mock("../../components/editors/CodeEditor", () => ({
  CodeEditor: ({
    value,
    onChange,
    ariaLabel,
  }: {
    value: string;
    onChange?: (value: string) => void;
    ariaLabel: string;
  }) => (
    <textarea aria-label={ariaLabel} value={value} onChange={(e) => onChange?.(e.target.value)} />
  ),
}));

const inFolder = (path: string, content: BlobPart) => {
  const file = new File([content], path.split("/").pop()!);
  Object.defineProperty(file, "webkitRelativePath", { value: path });
  return file;
};

/** A file whose read finishes only when `release` is called. */
const slow = (path: string, content: string) => {
  const file = inFolder(path, content);
  const read = file.arrayBuffer.bind(file);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  file.arrayBuffer = () => gate.then(read);
  return { file, release };
};

const pick = async (label: "Mở thư mục" | RegExp, files: File[]) => {
  const input = screen.getByLabelText(label, { selector: "input" });
  await act(async () => {
    fireEvent.change(input, { target: { files } });
  });
};
const pickFolder = (files: File[]) => pick("Mở thư mục", files);
const pickFiles = (files: File[]) => pick(/^Mở (file|tệp)/, files);
const htmlEditor = () =>
  screen.getByRole("textbox", { name: "Ô soạn HTML" }) as HTMLTextAreaElement;
const mdEditor = () =>
  screen.getByRole("textbox", { name: "Ô soạn Markdown" }) as HTMLTextAreaElement;
const list = () => screen.queryByRole("navigation", { name: "Danh sách tệp" });
const entry = (name: RegExp) => within(list()!).getByRole("button", { name });
const click = async (element: HTMLElement) => {
  await act(async () => {
    fireEvent.click(element);
  });
};
const sleep = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));

let wide = true;
beforeEach(() => {
  wide = true;
  localStorage.clear();
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("min-width") ? wide : false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});
afterEach(() => vi.unstubAllGlobals());

const html = () =>
  render(
    <MemoryRouter>
      <HtmlPreview />
    </MemoryRouter>,
  );
const md = () =>
  render(
    <MemoryRouter>
      <MarkdownPreview />
    </MemoryRouter>,
  );

describe("TC open/list (spec §1, §3)", () => {
  it("TC-01 one file through the file button shows no list", async () => {
    html();
    await pickFiles([new File(["<p>one</p>"], "one.html")]);
    await waitFor(() => expect(htmlEditor().value).toBe("<p>one</p>"));
    expect(list()).toBeNull();
  });

  it("TC-02 several files open a list and index.html is preselected", async () => {
    html();
    await pickFiles([new File(["a"], "a.html"), new File(["home"], "index.html")]);
    await waitFor(() => expect(htmlEditor().value).toBe("home"));
    expect(entry(/index\.html/)).toHaveAttribute("aria-current", "true");
  });

  it("TC-03 without the preferred name the first file by name opens (numeric order)", async () => {
    html();
    await pickFolder([inFolder("s/p10.html", "10"), inFolder("s/p2.html", "2")]);
    expect(htmlEditor().value).toBe("2");
  });

  it("TC-04 folder with no viewable file: message, content kept (both tools)", async () => {
    md();
    fireEvent.change(mdEditor(), { target: { value: "mine" } });
    await pickFolder([inFolder("x/a.html", "x")]);
    expect(screen.getByText(/Không có tệp \.md/)).toBeInTheDocument();
    expect(mdEditor().value).toBe("mine");
  });

  it("TC-05 more than 500 files: first 500 listed and a warning", async () => {
    html();
    await pickFolder(
      Array.from({ length: MAX_LISTED_FILES + 3 }, (_, i) => inFolder(`s/f${i}.html`, "x")),
    );
    expect(within(list()!).getAllByRole("button")).toHaveLength(500);
    expect(screen.getByText(/Chỉ hiện 500 tệp đầu/)).toBeInTheDocument();
  });

  it("TC-06 filter narrows by name and reports no match", async () => {
    html();
    await pickFolder([inFolder("s/index.html", "h"), inFolder("s/about.html", "a")]);
    const box = screen.getByRole("searchbox", { name: "Lọc theo tên" });
    fireEvent.change(box, { target: { value: "ABO" } });
    expect(within(list()!).getAllByRole("button")).toHaveLength(1);
    fireEvent.change(box, { target: { value: "zzz" } });
    expect(screen.getByText("Không có tệp khớp.")).toBeInTheDocument();
  });

  it("TC-07 a binary file and a >5 MB file give an error and keep the shown file", async () => {
    html();
    await pickFolder([
      inFolder("s/index.html", "home"),
      inFolder("s/bin.html", new Uint8Array([0, 1, 2])),
      inFolder("s/big.html", new Uint8Array(5 * 1024 * 1024 + 1).fill(97)),
    ]);
    await click(entry(/bin\.html/));
    await waitFor(() => expect(screen.getByText(/bin\.html:/)).toBeInTheDocument());
    expect(htmlEditor().value).toBe("home");
    await click(entry(/big\.html/));
    await waitFor(() => expect(screen.getByText(/big\.html:/)).toBeInTheDocument());
    expect(htmlEditor().value).toBe("home");
    expect(entry(/index\.html/)).toHaveAttribute("aria-current", "true");
  });

  it("TC-08 status announces the newly shown file", async () => {
    html();
    await pickFolder([inFolder("s/index.html", "h"), inFolder("s/b.html", "b")]);
    await click(entry(/b\.html/));
    await waitFor(() =>
      expect(screen.getAllByRole("status").map((n) => n.textContent)).toContain("Đang xem b.html"),
    );
  });

  it("TC-09 arrow keys move between entries", async () => {
    html();
    await pickFolder([inFolder("s/index.html", "h"), inFolder("s/z.html", "z")]);
    const [first, second] = within(list()!).getAllByRole("button");
    first!.focus();
    fireEvent.keyDown(first!, { key: "ArrowDown" });
    expect(document.activeElement).toBe(second);
    fireEvent.keyDown(second!, { key: "ArrowUp" });
    expect(document.activeElement).toBe(first);
  });
});

describe("TC regression of single-file opening (spec §1: one file behaves as before)", () => {
  it.each([".draft.html", ".notes.txt"])(
    "TC-10 a single dot-file chosen explicitly (%s) still opens",
    async (name) => {
      html();
      await pickFiles([new File(["<p>hidden</p>"], name)]);
      await sleep(50);
      expect(htmlEditor().value).toBe("<p>hidden</p>");
    },
  );

  it("TC-11 a single file that is too large still shows the error", async () => {
    html();
    await pickFiles([new File([new Uint8Array(5 * 1024 * 1024 + 1).fill(97)], "a.html")]);
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(htmlEditor().value).toBe("");
  });
});

describe("TC races on quick file switching", () => {
  const openWithSlow = async () => {
    html();
    const b = slow("s/b.html", "B");
    await pickFolder([inFolder("s/index.html", "A"), b.file, inFolder("s/c.html", "C")]);
    return b;
  };

  it("TC-12 slow B then fast C: C stays", async () => {
    const b = await openWithSlow();
    await click(entry(/b\.html/));
    await click(entry(/c\.html/));
    await act(async () => b.release());
    await sleep(30);
    expect(htmlEditor().value).toBe("C");
  });

  it("TC-13 slow B then back to the current file A: the last click wins", async () => {
    const b = await openWithSlow();
    await click(entry(/b\.html/));
    await click(entry(/index\.html/));
    await act(async () => b.release());
    await sleep(30);
    expect(htmlEditor().value).toBe("A");
    expect(entry(/index\.html/)).toHaveAttribute("aria-current", "true");
  });

  it("TC-14 typing while the next file loads stays with the file it was typed in", async () => {
    const b = await openWithSlow();
    await click(entry(/b\.html/));
    fireEvent.change(htmlEditor(), { target: { value: "A edited" } });
    await act(async () => b.release());
    await waitFor(() => expect(htmlEditor().value).toBe("B"));
    await click(entry(/index\.html/));
    expect(htmlEditor().value).toBe("A edited");
  });
});

describe("TC edits are never lost without asking (spec §2, §3)", () => {
  const site = () => [inFolder("s/index.html", "home"), inFolder("s/b.html", "b")];

  it("TC-15 opening another folder with edits asks first; cancel keeps them", async () => {
    html();
    await pickFolder(site());
    fireEvent.change(htmlEditor(), { target: { value: "edited" } });
    await pickFolder([inFolder("t/index.html", "other")]);
    await click(within(screen.getByRole("dialog")).getByRole("button", { name: /^Hủy|^Huỷ/ }));
    expect(htmlEditor().value).toBe("edited");
  });

  it("TC-16 the 'replaced text' undo bar does not silently drop edited files", async () => {
    html();
    fireEvent.change(htmlEditor(), { target: { value: "typed" } });
    await pickFolder(site());
    fireEvent.change(htmlEditor(), { target: { value: "home edited" } });
    await click(entry(/b\.html/));
    fireEvent.change(htmlEditor(), { target: { value: "b edited" } });
    await click(screen.getByRole("button", { name: "Hoàn tác" }));
    // Spec §2: dropping the list while files are edited asks for confirmation.
    expect(screen.queryByRole("dialog")).not.toBeNull();
  });
});

describe("TC drafts (spec §3: nothing is saved while the list is open)", () => {
  const stored = () => Object.values({ ...localStorage }).join("\n");

  it("TC-17 HTML Preview does not store folder content", async () => {
    storage.write(STORAGE_KEYS.draftEnabled, true);
    html();
    await pickFolder([inFolder("s/index.html", "SECRET-HTML"), inFolder("s/b.html", "SECRET-B")]);
    await click(entry(/b\.html/));
    fireEvent.change(htmlEditor(), { target: { value: "SECRET-EDIT" } });
    await sleep(900);
    expect(stored()).not.toContain("SECRET");
  });

  it("TC-18 Markdown Preview does not store folder content when the folder is opened", async () => {
    storage.write(STORAGE_KEYS.mdDraftEnabled, true);
    md();
    await pickFolder([inFolder("d/README.md", "SECRET-MD"), inFolder("d/b.md", "SECRET-B")]);
    await waitFor(() => expect(mdEditor().value).toBe("SECRET-MD"));
    await sleep(900);
    expect(stored()).not.toContain("SECRET");
  });
});

describe("TC relative resources (spec §3)", () => {
  const file = (content: string, name: string) => new File([content], name);

  it("TC-19 one missing url() in a linked stylesheet counts as one resource", async () => {
    const page = await inlineHtmlAssets(
      '<link rel="stylesheet" href="css/a.css">',
      "index.html",
      new Map([["css/a.css", file("body{background:url(gone.png)}", "a.css")]]),
    );
    expect(page.missing).toBe(1);
  });

  it("TC-20 a missing url() in a stylesheet is not replaced by a same-named root file", async () => {
    const page = await inlineHtmlAssets(
      '<link rel="stylesheet" href="css/a.css">',
      "index.html",
      new Map([
        ["css/a.css", file("body{background:url(p.png)}", "a.css")],
        ["p.png", file("ROOT", "p.png")],
      ]),
    );
    expect(page.html).not.toContain("data:image/png");
  });

  it("TC-21 url() of a file name with parentheses is embedded", async () => {
    const page = await inlineHtmlAssets(
      '<style>body{background:url("image (1).png")}</style>',
      "index.html",
      new Map([["image (1).png", file("P", "image (1).png")]]),
    );
    expect(page.html).toContain("data:image/png;base64,");
  });

  it("TC-22 inline style url(), media stylesheet, svg img and Vietnamese names are embedded", async () => {
    const page = await inlineHtmlAssets(
      '<link rel="stylesheet" media="print" href="a.css"><img src="ảnh%20đẹp.svg"><div style="background:url(p.png)">x</div>',
      "index.html",
      new Map([
        ["a.css", file("p{}", "a.css")],
        ["ảnh đẹp.svg", file("<svg/>", "x.svg")],
        ["p.png", file("P", "p.png")],
      ]),
    );
    expect(page.html).toContain('<style media="print">');
    expect(page.html).toContain("data:image/svg+xml");
    expect(page.html).toContain("data:image/png");
    expect(page.missing).toBe(0);
  });

  it("TC-23 markdown: local raster images only; external and protocol-relative stay blocked", async () => {
    const png = "data:image/png;base64,AAAA";
    const result = await renderMarkdown(
      "![a](a.png) ![b](https://x.test/b.png) ![c](//x.test/c.png) ![d](d.svg) ![e](constructor)",
      {
        localImages: {
          "a.png": png,
          "https://x.test/b.png": png,
          "//x.test/c.png": png,
          "d.svg": "data:image/svg+xml;base64,AAAA",
        },
      },
    );
    expect(result.html.match(/src=/g)).toHaveLength(1);
    expect(result.html).not.toContain('x.test/b.png" ');
    expect(result.html).not.toMatch(/src="(https?:)?\/\//);
  });
});

describe("TC markdown links (spec §3)", () => {
  it("TC-24 link to a .md that is not in the set says so and keeps the file", async () => {
    md();
    await pickFolder([inFolder("d/README.md", "[x](nope.md)"), inFolder("d/b.md", "b")]);
    await click(await screen.findByRole("link", { name: "x" }));
    expect(
      screen
        .getAllByRole("status")
        .some((n) => n.textContent?.includes("không có trong danh sách")),
    ).toBe(true);
    expect(mdEditor().value).toBe("[x](nope.md)");
  });

  it("TC-25 external and anchor links are not intercepted", async () => {
    md();
    await pickFolder([
      inFolder("d/README.md", "[e](https://example.com) [a](#top)"),
      inFolder("d/b.md", "b"),
    ]);
    for (const name of ["e", "a"]) {
      const link = await screen.findByRole("link", { name });
      let prevented: boolean | null = null;
      const spy = (event: Event) => {
        prevented = event.defaultPrevented;
        event.preventDefault();
      };
      document.addEventListener("click", spy);
      fireEvent.click(link);
      document.removeEventListener("click", spy);
      expect(prevented).toBe(false);
    }
  });
});

describe("TC narrow layout (spec §2)", () => {
  it("TC-26 the drop-down opens, closes after choosing, and keeps keyboard focus on the page", async () => {
    wide = false;
    html();
    await pickFolder([inFolder("s/index.html", "h"), inFolder("s/p/contact.html", "c")]);
    const toggle = screen.getByRole("button", { name: /Tệp \(2\)/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(list()).toBeNull();
    await click(toggle);
    const target = entry(/contact\.html/);
    target.focus();
    await click(target);
    expect(list()).toBeNull();
    expect(htmlEditor().value).toBe("c");
    expect(toggle).toHaveTextContent("p/contact.html");
    expect(document.activeElement).not.toBe(document.body);
  });
});

describe("TC folder walking (spec §1, §3)", () => {
  const fileEntry = (name: string): FileSystemEntry =>
    ({
      name,
      isFile: true,
      isDirectory: false,
      file: (ok: (f: File) => void) => ok(new File(["x"], name)),
    }) as unknown as FileSystemEntry;
  const dirEntry = (name: string, children: FileSystemEntry[]): FileSystemEntry =>
    ({
      name,
      isFile: false,
      isDirectory: true,
      createReader: () => {
        let at = 0;
        return {
          readEntries: (ok: (b: FileSystemEntry[]) => void) => ok(children.slice(at, (at += 100))),
        };
      },
    }) as unknown as FileSystemEntry;
  const transfer = (...entries: FileSystemEntry[]) =>
    ({ items: entries.map((e) => ({ webkitGetAsEntry: () => e })), files: [] }) as never;

  it("TC-27 reads every batch, sub-folders, and skips hidden and node_modules", async () => {
    const many = Array.from({ length: 250 }, (_, i) => fileEntry(`f${i}.html`));
    const picked = await fromDataTransfer(
      transfer(
        dirEntry("site", [
          ...many,
          dirEntry("sub", [fileEntry("x.html")]),
          dirEntry(".git", [fileEntry("c.html")]),
          dirEntry("node_modules", [fileEntry("n.html")]),
        ]),
      ),
    );
    expect(picked.folder).toBe(true);
    expect(picked.files).toHaveLength(251);
    expect(picked.files.map((f) => f.path)).toContain("sub/x.html");
  });

  it("TC-28 picking through the folder input drops the folder name", () => {
    const picked = fromFileList([inFolder("root/a/b.html", "x"), inFolder("root/c.html", "x")]);
    expect(picked.files.map((f) => f.path)).toEqual(["a/b.html", "c.html"]);
  });
});
