import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DraftSettings } from "../components/layout/DraftSettings";
import { DRAFT_TOOLS, MAX_DRAFT_CHARS, draftKey, isDraftTool } from "../lib/drafts";
import { DRAFT_KEY_PREFIX, STORAGE_KEYS } from "../lib/storage";
import { Base64Tool } from "./base64/Base64Tool";
import { CaseConverter } from "./case-converter/CaseConverter";
import { HashGenerator } from "./hash-generator/HashGenerator";
import { JwtDecoder } from "./jwt-decoder/JwtDecoder";
import { JsonFormatter } from "./json-formatter/JsonFormatter";
import { PasswordGenerator } from "./password-generator/PasswordGenerator";
import { RegexTester } from "./regex-tester/RegexTester";
import { UrlEncoder } from "./url-encoder/UrlEncoder";

// The editor is a textarea because jsdom cannot lay out CodeMirror.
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
      onChange={(event) => onChange?.(event.target.value)}
    />
  ),
}));

const SECRET = "DRAFT-SECRET-456";
const PAUSE = 700; // the draft is written after a 500 ms pause
const renderTool = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);
const draftKeys = () => Object.keys(localStorage).filter((key) => key.startsWith(DRAFT_KEY_PREFIX));
const turnOn = () => localStorage.setItem(STORAGE_KEYS.draftEnabled, "true");
const settle = () => new Promise((resolve) => setTimeout(resolve, PAUSE));
const textarea = (name: string) => screen.getByRole("textbox", { name }) as HTMLTextAreaElement;

beforeEach(() => localStorage.clear());
afterEach(() => localStorage.clear());

describe("draft allow-list", () => {
  it("names the intended tools and never a secret-like one", () => {
    for (const id of ["json", "xml", "html-preview", "text-compare", "regex", "case-converter"]) {
      expect(isDraftTool(id)).toBe(true);
    }
    for (const id of ["jwt", "password", "hash", "uuid", "cron", "timestamp"]) {
      expect(isDraftTool(id)).toBe(false);
    }
    expect(DRAFT_TOOLS.some((id) => /jwt|password|hash/.test(id))).toBe(false);
  });
});

describe("drafts are off by default", () => {
  it("writes no editor text for any allow-listed tool while the setting is off", async () => {
    for (const [ui, label] of [
      [<CaseConverter key="c" />, "Văn bản"],
      [<Base64Tool key="b" />, "Ô nhập"],
      [<UrlEncoder key="u" />, "Ô nhập"],
      [<RegexTester key="r" />, "Văn bản thử"],
    ] as const) {
      const { unmount } = renderTool(ui);
      fireEvent.change(textarea(label), { target: { value: SECRET } });
      unmount();
    }
    await settle();
    expect(draftKeys()).toEqual([]);
    expect(JSON.stringify({ ...localStorage })).not.toContain(SECRET);
  });
});

describe("drafts turned on", () => {
  it("remembers the text of an allow-listed tool and restores it on the next visit", async () => {
    turnOn();
    const first = renderTool(<CaseConverter />);
    fireEvent.change(textarea("Văn bản"), { target: { value: SECRET } });
    await waitFor(
      () => expect(localStorage.getItem(draftKey("case-converter"))).toBe(`"${SECRET}"`),
      {
        timeout: 2000,
      },
    );
    first.unmount();

    renderTool(<CaseConverter />);
    expect(textarea("Văn bản").value).toBe(SECRET);
  });

  it("covers the editor tools too (Base64, URL, Regex text, JSON)", async () => {
    turnOn();
    for (const [ui, label, id] of [
      [<Base64Tool key="b" />, "Ô nhập", "base64"],
      [<UrlEncoder key="u" />, "Ô nhập", "url-encoder"],
      [<RegexTester key="r" />, "Văn bản thử", "regex"],
      [<JsonFormatter key="j" />, undefined, "json"],
    ] as const) {
      const { unmount } = renderTool(ui);
      const box = label
        ? textarea(label)
        : (screen.getAllByRole("textbox")[0] as HTMLTextAreaElement);
      fireEvent.change(box, { target: { value: `x ${id}` } });
      await waitFor(() => expect(localStorage.getItem(draftKey(id))).toBe(`"x ${id}"`), {
        timeout: 2000,
      });
      unmount();
    }
  });

  it("never stores a regex pattern, only the text", async () => {
    turnOn();
    renderTool(<RegexTester />);
    fireEvent.change(textarea("Pattern"), { target: { value: SECRET } });
    fireEvent.change(textarea("Văn bản thử"), { target: { value: "some text" } });
    await waitFor(() => expect(draftKeys()).toEqual([draftKey("regex")]), { timeout: 2000 });
    expect(JSON.stringify({ ...localStorage })).not.toContain(SECRET);
  });

  it("does not store text above the size cap and removes an older copy", async () => {
    turnOn();
    localStorage.setItem(draftKey("case-converter"), '"old"');
    renderTool(<CaseConverter />);
    expect(textarea("Văn bản").value).toBe("old");
    fireEvent.change(textarea("Văn bản"), { target: { value: "x".repeat(MAX_DRAFT_CHARS + 1) } });
    await waitFor(() => expect(localStorage.getItem(draftKey("case-converter"))).toBeNull(), {
      timeout: 2000,
    });
  });

  it("JWT, Password and Hash never write a draft, even with the setting on", async () => {
    turnOn();
    const jwt = renderTool(<JwtDecoder />);
    fireEvent.change(textarea("Token JWT"), { target: { value: `${SECRET}.${SECRET}.${SECRET}` } });
    jwt.unmount();

    const hash = renderTool(<HashGenerator />);
    fireEvent.change(textarea("Văn bản cần băm"), { target: { value: SECRET } });
    fireEvent.click(screen.getByRole("checkbox", { name: "HMAC" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Khoá" }), { target: { value: SECRET } });
    hash.unmount();

    const password = renderTool(<PasswordGenerator />);
    await userEvent.setup().click(screen.getByRole("button", { name: /^Tạo mật khẩu/ }));
    password.unmount();

    await settle();
    expect(draftKeys()).toEqual([]);
    expect(JSON.stringify({ ...localStorage })).not.toContain(SECRET);
  });
});

describe("DraftSettings", () => {
  it("is off by default, and turning it on then off forgets the stored drafts", async () => {
    const user = userEvent.setup();
    render(<DraftSettings />);
    const toggle = screen.getByRole("checkbox", { name: "Nhớ nội dung đang làm dở" });
    expect(toggle).not.toBeChecked();
    await user.click(toggle);
    expect(localStorage.getItem(STORAGE_KEYS.draftEnabled)).toBe("true");
    localStorage.setItem(draftKey("json"), '"{}"');
    localStorage.setItem(STORAGE_KEYS.mdDraft, '"# md"');
    await user.click(toggle);
    expect(draftKeys()).toEqual([]);
    expect(localStorage.getItem(STORAGE_KEYS.mdDraft)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.draftEnabled)).toBeNull();
  });

  it("the clear button forgets the saved text but keeps the setting", async () => {
    turnOn();
    localStorage.setItem(draftKey("xml"), '"<a/>"');
    const user = userEvent.setup();
    render(<DraftSettings />);
    await user.click(screen.getByRole("button", { name: "Xóa nội dung đã lưu" }));
    expect(draftKeys()).toEqual([]);
    expect(screen.getByRole("status")).toHaveTextContent("Đã xóa nội dung đã lưu.");
    expect(screen.getByRole("checkbox", { name: "Nhớ nội dung đang làm dở" })).toBeChecked();
  });

  it("explains the privacy implication", () => {
    render(<DraftSettings />);
    expect(screen.getByText(/không bao giờ được lưu/)).toBeInTheDocument();
    expect(screen.getByText(/trên máy dùng chung hãy để tắt/)).toBeInTheDocument();
  });
});
