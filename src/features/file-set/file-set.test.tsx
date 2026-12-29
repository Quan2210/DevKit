import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_KEYS, storage } from "../../lib/storage";
import { HtmlPreview } from "../html-preview/HtmlPreview";
import { MarkdownPreview } from "../markdown-preview/MarkdownPreview";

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

const inFolder = (path: string, content: string) => {
  const file = new File([content], path.split("/").pop()!);
  Object.defineProperty(file, "webkitRelativePath", { value: path });
  return file;
};

const pickFolder = async (files: File[]) => {
  const input = screen.getByLabelText("Mở thư mục", { selector: "input" });
  await act(async () => {
    fireEvent.change(input, { target: { files } });
  });
};
const editor = (name = "Ô soạn HTML") =>
  screen.getByRole("textbox", { name }) as HTMLTextAreaElement;
const entry = (name: RegExp) =>
  within(screen.getByRole("navigation", { name: "Danh sách tệp" })).getByRole("button", { name });
const click = async (element: HTMLElement) => {
  await act(async () => {
    fireEvent.click(element);
  });
};

const site = () => [
  inFolder("site/about.html", "<p>about</p>"),
  inFolder("site/index.html", "<p>home</p>"),
];

beforeEach(() => {
  localStorage.clear();
  // jsdom has no matchMedia: the wide layout is what these tests look at.
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("min-width"),
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});

const renderHtml = () =>
  render(
    <MemoryRouter>
      <HtmlPreview />
    </MemoryRouter>,
  );

describe("opening a folder in HTML Preview", () => {
  it("opens index.html, switches files and keeps edits per file", async () => {
    renderHtml();
    await pickFolder(site());
    expect(editor().value).toBe("<p>home</p>");
    expect(entry(/index\.html/)).toHaveAttribute("aria-current", "true");
    fireEvent.change(editor(), { target: { value: "<p>changed</p>" } });
    await click(entry(/about\.html/));
    expect(editor().value).toBe("<p>about</p>");
    expect(entry(/index\.html/)).toHaveTextContent("đã sửa");
    await click(entry(/index\.html/));
    expect(editor().value).toBe("<p>changed</p>");
  });

  it("asks before closing a list that has edits, then keeps the shown file", async () => {
    renderHtml();
    await pickFolder(site());
    fireEvent.change(editor(), { target: { value: "<p>changed</p>" } });
    await click(screen.getByRole("button", { name: "Đóng danh sách tệp" }));
    await click(within(screen.getByRole("dialog")).getByRole("button", { name: "Bỏ bản sửa" }));
    expect(screen.queryByRole("navigation", { name: "Danh sách tệp" })).toBeNull();
    expect(editor().value).toBe("<p>changed</p>");
  });

  it("can undo the replacement of typed text", async () => {
    renderHtml();
    fireEvent.change(editor(), { target: { value: "<p>mine</p>" } });
    await pickFolder(site());
    await click(screen.getByRole("button", { name: "Hoàn tác" }));
    expect(editor().value).toBe("<p>mine</p>");
    expect(screen.queryByRole("navigation", { name: "Danh sách tệp" })).toBeNull();
  });

  it("reports a folder without pages and keeps the content", async () => {
    renderHtml();
    fireEvent.change(editor(), { target: { value: "<p>mine</p>" } });
    await pickFolder([inFolder("x/a.png", "x")]);
    expect(screen.getByText(/Không có tệp \.html/)).toBeInTheDocument();
    expect(editor().value).toBe("<p>mine</p>");
  });
});

describe("drafts and drops in HTML Preview", () => {
  it("does not remember folder content after the list is closed, until it is edited", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    storage.write(STORAGE_KEYS.draftEnabled, true);
    renderHtml();
    fireEvent.change(editor(), { target: { value: "MY-OWN-DRAFT" } });
    await act(() => vi.advanceTimersByTimeAsync(700));
    await pickFolder(site());
    await click(screen.getByRole("button", { name: "Đóng danh sách tệp" }));
    await act(() => vi.advanceTimersByTimeAsync(700));
    expect(JSON.stringify({ ...localStorage })).toContain("MY-OWN-DRAFT");
    expect(JSON.stringify({ ...localStorage })).not.toContain("<p>home</p>");
    fireEvent.change(editor(), { target: { value: "<p>home, mine now</p>" } });
    await act(() => vi.advanceTimersByTimeAsync(700));
    expect(JSON.stringify({ ...localStorage })).toContain("mine now");
    vi.useRealTimers();
  });

  it("asks before a slow drop replaces edits made while it was read", async () => {
    renderHtml();
    await pickFolder(site());
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const dropped = {
      name: "d",
      isFile: false,
      isDirectory: true,
      createReader: () => {
        let done = false;
        return {
          readEntries: (ok: (batch: unknown[]) => void) => {
            void gate.then(() => {
              const batch = done
                ? []
                : [
                    {
                      name: "n.html",
                      isFile: true,
                      file: (give: (f: File) => void) => give(new File(["new"], "n.html")),
                    },
                  ];
              done = true;
              ok(batch);
            });
          },
        };
      },
    };
    fireEvent.drop(screen.getByRole("navigation", { name: "Danh sách tệp" }), {
      dataTransfer: { types: ["Files"], items: [{ webkitGetAsEntry: () => dropped }] },
    });
    fireEvent.change(editor(), { target: { value: "MY EDIT" } });
    await act(async () => release());
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(editor().value).toBe("MY EDIT");
  });
});

describe("opening a folder in Markdown Preview", () => {
  it("opens README and follows a relative link to another document", async () => {
    render(
      <MemoryRouter>
        <MarkdownPreview />
      </MemoryRouter>,
    );
    await pickFolder([
      inFolder("d/README.md", "[next](docs/next.md)"),
      inFolder("d/docs/next.md", "# Trang sau"),
    ]);
    await screen.findByRole("link", { name: "next" });
    // The click handler is attached in an effect that follows the render.
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 100)));
    await click(screen.getByRole("link", { name: "next" }));
    await waitFor(() => expect(editor("Ô soạn Markdown").value).toBe("# Trang sau"), {
      timeout: 5_000,
    });
  });
});
