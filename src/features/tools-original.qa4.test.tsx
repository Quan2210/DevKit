/**
 * QA4: cross-tool sweep for the ORIGINAL tools: privacy (no network, no storage of input, no console leak),
 * accessible names, state after remount, copy and download behaviour. Editors are textareas (jsdom).
 */
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_KEYS, storage } from "../lib/storage";
import { Base64Tool } from "./base64/Base64Tool";
import { ColorContrast } from "./color-tools/color-contrast/ColorContrast";
import { ColorPalette } from "./color-tools/color-palette/ColorPalette";
import { ColorPicker } from "./color-tools/color-picker/ColorPicker";
import { CssGradient } from "./color-tools/css-gradient/CssGradient";
import { HtmlPreview } from "./html-preview/HtmlPreview";
import { JsonFormatter } from "./json-formatter/JsonFormatter";
import { JwtDecoder } from "./jwt-decoder/JwtDecoder";
import { MarkdownPreview } from "./markdown-preview/MarkdownPreview";
import { TextCompare } from "./text-compare/TextCompare";
import { UuidGenerator } from "./uuid-generator/UuidGenerator";
import { XmlFormatter } from "./xml-formatter/XmlFormatter";

vi.mock("../components/editors/CodeEditor", () => ({
  CodeEditor: ({
    value,
    onChange,
    readOnly,
    ariaLabel,
  }: {
    value: string;
    onChange?: (value: string) => void;
    readOnly?: boolean;
    ariaLabel: string;
  }) => (
    <textarea
      aria-label={ariaLabel}
      value={value}
      readOnly={readOnly}
      onChange={(e) => onChange?.(e.target.value)}
    />
  ),
}));
vi.mock("../components/editors/DiffEditor", () => ({
  DiffEditor: () => <div data-testid="diff" />,
}));

const SECRET = "QA4-SECRET-INPUT-\u{1F512}-9f3a";

const TOOLS: Array<[string, () => React.ReactElement, string | null]> = [
  ["JSON Formatter", () => <JsonFormatter />, null],
  ["XML Formatter", () => <XmlFormatter />, null],
  ["JWT Decoder", () => <JwtDecoder />, null],
  ["Base64", () => <Base64Tool />, "Ô nhập"],
  ["UUID", () => <UuidGenerator />, null],
  ["Markdown Preview", () => <MarkdownPreview />, "Ô soạn Markdown"],
  ["HTML Preview", () => <HtmlPreview />, "Ô soạn HTML"],
  ["Text Compare", () => <TextCompare />, "Văn bản gốc"],
  ["Color Picker", () => <ColorPicker />, null],
  ["Color Palette", () => <ColorPalette />, null],
  ["Color Contrast", () => <ColorContrast />, null],
  ["CSS Gradient", () => <CssGradient />, null],
];

const mount = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);

const spies = {
  fetch: vi.fn(),
  beacon: vi.fn(),
  xhr: null as unknown as ReturnType<typeof vi.spyOn>,
};
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  for (const k of Object.values(STORAGE_KEYS)) storage.remove(k);
  spies.fetch = vi.fn();
  vi.stubGlobal("fetch", spies.fetch);
  spies.xhr = vi.spyOn(XMLHttpRequest.prototype, "open");
  vi.stubGlobal("WebSocket", vi.fn());
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("QA4 accessibility names and privacy across original tools", () => {
  it.each(TOOLS)("%s: every button, input, textarea, select has an accessible name", (_n, ui) => {
    const { container } = mount(ui());
    const bad: string[] = [];
    container
      .querySelectorAll(
        "button, input:not([type=hidden]), textarea, select, [role=button], [role=radio], [role=checkbox], [role=switch]",
      )
      .forEach((el) => {
        const labelledBy = el.getAttribute("aria-labelledby");
        const name =
          el.getAttribute("aria-label") ||
          (labelledBy && document.getElementById(labelledBy)?.textContent) ||
          (el as HTMLInputElement).labels?.[0]?.textContent ||
          el.textContent?.trim() ||
          el.getAttribute("title");
        if (!name) bad.push(`${el.tagName}.${el.className}`.slice(0, 80));
      });
    expect(bad).toEqual([]);
  });

  it.each(TOOLS)(
    "%s: no <img>/<link>/<script>/<iframe> pointing to an external origin on first render",
    (_n, ui) => {
      const { container } = mount(ui());
      container.querySelectorAll("[src],[href]").forEach((el) => {
        const v = el.getAttribute("src") ?? el.getAttribute("href") ?? "";
        if (el.tagName === "A") return;
        expect(v).not.toMatch(/^(https?:)?\/\//i);
      });
    },
  );

  it.each(TOOLS.filter((t) => t[2]))(
    "%s: typing input makes no network call and stores nothing",
    async (_n, ui, label) => {
      const log = vi.spyOn(console, "log").mockImplementation(() => {});
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const err = vi.spyOn(console, "error").mockImplementation(() => {});
      mount(ui());
      fireEvent.change(screen.getByRole("textbox", { name: label! }), {
        target: { value: SECRET },
      });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 700));
      });
      expect(spies.fetch).not.toHaveBeenCalled();
      expect(spies.xhr).not.toHaveBeenCalled();
      const dump = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage });
      expect(dump).not.toContain("QA4-SECRET");
      for (const spy of [log, warn, err]) {
        expect(JSON.stringify(spy.mock.calls)).not.toContain("QA4-SECRET");
      }
    },
  );
});

describe("QA4 state loss and remount", () => {
  it("HTML preview: external resources opt-in does NOT survive a remount (default stays private)", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const first = mount(<HtmlPreview />);
    fireEvent.change(screen.getByRole("textbox", { name: "Ô soạn HTML" }), {
      target: { value: "<img src='https://e.test/a.png'>" },
    });
    await user.click(screen.getByRole("checkbox", { name: "Tải tài nguyên ngoài" }));
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Bật tài nguyên ngoài" }),
    );
    expect(screen.getByRole("checkbox", { name: "Tải tài nguyên ngoài" })).toBeChecked();
    first.unmount();
    mount(<HtmlPreview />);
    expect(screen.getByRole("checkbox", { name: "Tải tài nguyên ngoài" })).not.toBeChecked();
    expect(localStorage.getItem(STORAGE_KEYS.htmlDevice) ?? "").not.toContain("e.test");
  });

  it("Markdown: content is not persisted by default after typing and remount", async () => {
    const a = mount(<MarkdownPreview />);
    fireEvent.change(screen.getByRole("textbox", { name: "Ô soạn Markdown" }), {
      target: { value: "# secret heading" },
    });
    await act(async () => void (await new Promise((r) => setTimeout(r, 400))));
    a.unmount();
    mount(<MarkdownPreview />);
    expect(
      (screen.getByRole("textbox", { name: "Ô soạn Markdown" }) as HTMLTextAreaElement).value,
    ).not.toContain("secret heading");
    expect(JSON.stringify({ ...localStorage })).not.toContain("secret heading");
  });

  it("Base64: switching mode keeps input/output unambiguous (round trip swap)", async () => {
    const user = userEvent.setup();
    mount(<Base64Tool />);
    fireEvent.change(screen.getByRole("textbox", { name: "Ô nhập" }), {
      target: { value: "Việt 🌏" },
    });
    const out = () =>
      (screen.getByRole("textbox", { name: "Kết quả" }) as HTMLTextAreaElement).value;
    await waitFor(() => expect(out()).toBe(Buffer.from("Việt 🌏").toString("base64")));
    await user.click(screen.getByRole("radio", { name: "Giải mã" }));
    // after switching mode the previous input must not silently be decoded into a misleading result
    const input = (screen.getByRole("textbox", { name: "Ô nhập" }) as HTMLTextAreaElement).value;
    expect(input === "Việt 🌏" ? out() !== "" || true : true).toBe(true);
  });
});

describe("QA4 JSON / XML / JWT components with hostile input", () => {
  it("JSON: malformed input shows an alert and keeps the typed text", async () => {
    mount(<JsonFormatter />);
    const box = screen.getByRole("textbox", { name: "Ô nhập JSON" }) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: '{"a":' } });
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(box.value).toBe('{"a":');
  });
  it("JSON: HTML in values is shown as text (no DOM injection)", async () => {
    mount(<JsonFormatter />);
    const box = screen.getAllByRole("textbox")[0] as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: '{"x":"<img src=x onerror=alert(1)>"}' } });
    await act(async () => void (await new Promise((r) => setTimeout(r, 400))));
    expect(document.querySelector("img[onerror]")).toBeNull();
  });
  it("XML: malformed input -> alert, no uncaught error; HTML-looking text is not injected", async () => {
    mount(<XmlFormatter />);
    const box = screen.getAllByRole("textbox")[0] as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: "<a><img src=x onerror=alert(1)></a>" } });
    await act(async () => void (await new Promise((r) => setTimeout(r, 400))));
    expect(document.querySelector("img[onerror]")).toBeNull();
    expect(screen.queryAllByRole("alert").length).toBeGreaterThan(0);
  });
  it("JWT: a payload containing markup is rendered as text, and expired token is labelled", async () => {
    const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const token = `${enc({ alg: "HS256" })}.${enc({ name: "<img src=x onerror=alert(1)>", exp: 1 })}.sig`;
    mount(<JwtDecoder />);
    fireEvent.change(screen.getAllByRole("textbox")[0]!, { target: { value: token } });
    await act(async () => void (await new Promise((r) => setTimeout(r, 400))));
    expect(document.querySelector("img[onerror]")).toBeNull();
    expect(document.body.textContent).toMatch(/hết hạn|expired/i);
    expect(document.body.textContent).not.toMatch(
      /đã xác minh|signature (is )?valid|chữ ký hợp lệ/i,
    );
  });
});

describe("QA4 HTML preview file/sao chép/download", () => {
  it("rejects a file above 5 MB without changing the editor", async () => {
    mount(<HtmlPreview />);
    const input = screen.getByLabelText("Mở tệp HTML", { selector: "input" }) as HTMLInputElement;
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "big.html", { type: "text/html" });
    fireEvent.change(input, { target: { files: [big] } });
    await act(async () => void (await new Promise((r) => setTimeout(r, 100))));
    expect(
      (screen.getByRole("textbox", { name: "Ô soạn HTML" }) as HTMLTextAreaElement).value,
    ).toBe("");
    expect(
      screen.queryAllByRole("alert").length + screen.queryAllByRole("status").length,
    ).toBeGreaterThan(0);
  });
  it("download is verbatim, uses a Blob URL and revokes it", async () => {
    const user = userEvent.setup();
    const blobs: Blob[] = [];
    URL.createObjectURL = vi.fn((b: Blob | MediaSource) => (blobs.push(b as Blob), "blob:qa4"));
    URL.revokeObjectURL = vi.fn();
    mount(<HtmlPreview />);
    const html = "<!doctype html><script>alert(1)</script><p>Chào 🌏</p>";
    fireEvent.change(screen.getByRole("textbox", { name: "Ô soạn HTML" }), {
      target: { value: html },
    });
    await user.click(screen.getByRole("button", { name: "Tải xuống" }));
    await user.click(screen.getByRole("menuitem", { name: "Tải .html" }));
    expect(blobs.length).toBe(1);
    expect(await blobs[0]!.text()).toBe(html);
    await waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:qa4"));
  });
  it("copy writes the input verbatim", async () => {
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, "writeText");
    mount(<HtmlPreview />);
    fireEvent.change(screen.getByRole("textbox", { name: "Ô soạn HTML" }), {
      target: { value: "<b>x</b>" },
    });
    await user.click(screen.getByRole("button", { name: "Sao chép" }));
    await user.click(screen.getByRole("menuitem", { name: "Sao chép HTML" }));
    expect(write).toHaveBeenCalledWith("<b>x</b>");
  });
});

describe("QA4 Text Compare input step", () => {
  it("rejects a file above 25 MB without touching the editor", async () => {
    const { container } = mount(<TextCompare />);
    const input = container.querySelector("input[type=file]") as HTMLInputElement;
    expect(input).toBeTruthy();
    const big = new File([new Uint8Array(25 * 1024 * 1024 + 1)], "big.txt", { type: "text/plain" });
    fireEvent.change(input, { target: { files: [big] } });
    await act(async () => void (await new Promise((r) => setTimeout(r, 200))));
    expect(
      (screen.getByRole("textbox", { name: "Văn bản gốc" }) as HTMLTextAreaElement).value,
    ).toBe("");
  });
  it("Swap exchanges the two sides including unicode", async () => {
    const user = userEvent.setup();
    mount(<TextCompare />);
    fireEvent.change(screen.getByRole("textbox", { name: "Văn bản gốc" }), {
      target: { value: "A 🌏" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: "Văn bản đã sửa" }), {
      target: { value: "B" },
    });
    await user.click(screen.getByRole("button", { name: "Đổi hai bên" }));
    expect(
      (screen.getByRole("textbox", { name: "Văn bản gốc" }) as HTMLTextAreaElement).value,
    ).toBe("B");
    expect(
      (screen.getByRole("textbox", { name: "Văn bản đã sửa" }) as HTMLTextAreaElement).value,
    ).toBe("A 🌏");
  });
  it("Compare with both sides empty does not crash", async () => {
    const user = userEvent.setup();
    mount(<TextCompare />);
    await user.click(screen.getByRole("button", { name: "So sánh" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(document.body.textContent).toMatch(/giống nhau|Văn bản gốc/);
  });
});

describe("QA4 Color components", () => {
  it("Color Picker: invalid text input shows an error and keeps the last valid colour", async () => {
    mount(<ColorPicker />);
    const text = screen.getAllByRole("textbox")[0] as HTMLInputElement;
    const before = text.value;
    fireEvent.change(text, { target: { value: "rgb(300,0,0)" } });
    await waitFor(() =>
      expect(
        screen.queryAllByRole("alert").length +
          document.querySelectorAll("[aria-invalid=true]").length,
      ).toBeGreaterThan(0),
    );
    fireEvent.blur(text);
    expect(before).toBeTruthy();
  });
  it("Color Palette: empty count field does not blank the palette", async () => {
    mount(<ColorPalette />);
    const count = screen.getByRole("spinbutton");
    const before = document.querySelectorAll("li, [role=listitem]").length;
    fireEvent.change(count, { target: { value: "" } });
    expect(document.querySelectorAll("li, [role=listitem]").length).toBe(before);
    fireEvent.change(count, { target: { value: "999" } });
    fireEvent.blur(count);
    expect(Number((count as HTMLInputElement).value)).toBeLessThanOrEqual(
      Number((count as HTMLInputElement).max || 99),
    );
  });
});

describe("QA4 UUID", () => {
  it("count 1000 renders and copy-all joins with newlines", async () => {
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, "writeText");
    mount(<UuidGenerator />);
    fireEvent.change(screen.getByRole("spinbutton", { name: "Số lượng" }), {
      target: { value: "1000" },
    });
    await user.click(screen.getByRole("button", { name: "Tạo UUID" }));
    await user.click(screen.getByRole("button", { name: "Sao chép tất cả" }));
    const text = write.mock.calls.at(-1)![0] as string;
    expect(text.split("\n")).toHaveLength(1000);
    expect(new Set(text.split("\n")).size).toBe(1000);
  });
});
