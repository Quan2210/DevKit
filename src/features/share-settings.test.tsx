import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CaseConverter } from "./case-converter/CaseConverter";
import { CronParser } from "./cron-parser/CronParser";
import { DataConverter } from "./data-converter/DataConverter";
import { HashGenerator } from "./hash-generator/HashGenerator";
import { NumberBase } from "./number-base/NumberBase";
import { PasswordGenerator } from "./password-generator/PasswordGenerator";
import { RegexTester } from "./regex-tester/RegexTester";
import { UnixTimestamp } from "./unix-timestamp/UnixTimestamp";

// Share links carry options only. The editor is a textarea because jsdom cannot lay out CodeMirror.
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

const SECRET = "TOP-SECRET-VALUE-123";
const open = (search: string) => window.history.replaceState({}, "", `/tools/x${search}`);
const renderTool = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);
const type = (name: string, value: string) =>
  fireEvent.change(screen.getByRole("textbox", { name }), { target: { value } });

/** Clicks "Chia sẻ cài đặt" and returns the URL that reached the clipboard. */
async function sharedUrl(): Promise<URL> {
  const user = userEvent.setup(); // installs the clipboard stub
  const writeText = vi.spyOn(navigator.clipboard, "writeText");
  await user.click(screen.getByRole("button", { name: "Chia sẻ cài đặt" }));
  await waitFor(() => expect(writeText).toHaveBeenCalled());
  return new URL(writeText.mock.calls.at(-1)![0]);
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.restoreAllMocks();
  open("");
});

describe("share links: options in, never data out", () => {
  it("Unix Timestamp applies tz and unit, ignores invalid ones, and never carries the value", async () => {
    open("?tz=Asia/Tokyo&unit=ms&evil=1");
    renderTool(<UnixTimestamp />);
    expect(screen.getByRole("combobox", { name: "Múi giờ" })).toHaveValue("Asia/Tokyo");
    expect(screen.getByRole("radio", { name: "ms" })).toBeChecked();
    type("Timestamp", SECRET);
    const url = await sharedUrl();
    expect([...url.searchParams.keys()].sort()).toEqual(["tz", "unit"]);
    expect(url.href).not.toContain(SECRET);
  });

  it("Unix Timestamp ignores a zone that is not a real time zone", () => {
    open("?tz=%3Cscript%3E&unit=bogus");
    renderTool(<UnixTimestamp />);
    expect(screen.getByRole("combobox", { name: "Múi giờ" })).not.toHaveValue("<script>");
    expect(screen.getByRole("radio", { name: "Tự nhận" })).toBeChecked();
  });

  it("Hash shares HMAC on/off and formats, never the text or the key", async () => {
    open("?hmac=1&format=base64");
    renderTool(<HashGenerator />);
    expect(screen.getByRole("checkbox", { name: "HMAC" })).toBeChecked();
    type("Văn bản cần băm", SECRET);
    type("Khoá", `${SECRET}-KEY`);
    const url = await sharedUrl();
    expect([...url.searchParams.keys()].sort()).toEqual(["format", "hmac"]);
    expect(decodeURIComponent(url.href)).not.toContain("SECRET");
  });

  it("Password shares length and groups, never a generated value", async () => {
    open("?length=32&groups=lower,digit&noAmbiguous=1");
    renderTool(<PasswordGenerator />);
    expect(screen.getByRole("spinbutton", { name: "Độ dài" })).toHaveValue(32);
    expect(screen.getByRole("checkbox", { name: /Chữ hoa/ })).not.toBeChecked();
    await userEvent.setup().click(screen.getByRole("button", { name: /^Tạo mật khẩu/ }));
    const url = await sharedUrl();
    expect(url.searchParams.get("length")).toBe("32");
    expect(url.searchParams.get("groups")).toBe("lower,digit");
    expect(
      [...url.searchParams.keys()].every((k) =>
        ["mode", "length", "groups", "noAmbiguous"].includes(k),
      ),
    ).toBe(true);
  });

  it("Password ignores an out-of-range length and unknown groups", () => {
    open("?length=99999&groups=admin,root");
    renderTool(<PasswordGenerator />);
    expect(screen.getByRole("spinbutton", { name: "Độ dài" })).toHaveValue(20);
    expect(screen.getByRole("checkbox", { name: /Chữ hoa/ })).toBeChecked();
  });

  it("Case Converter shares its two options, never the text", async () => {
    open("?perLine=1&stripMarks=1");
    renderTool(<CaseConverter />);
    expect(screen.getByRole("checkbox", { name: /từng dòng/i })).toBeChecked();
    type("Văn bản", SECRET);
    const url = await sharedUrl();
    expect([...url.searchParams.keys()].sort()).toEqual(["perLine", "stripMarks"]);
    expect(url.href).not.toContain(SECRET);
  });

  it("Data Converter shares from/to, never the data", async () => {
    open("?from=yaml&to=json");
    renderTool(<DataConverter />);
    const [fromYaml] = screen.getAllByRole("radio", { name: "YAML" });
    expect(fromYaml).toBeChecked();
    type("Dữ liệu nguồn", `k: ${SECRET}`);
    const url = await sharedUrl();
    expect(url.searchParams.get("from")).toBe("yaml");
    expect(url.searchParams.get("to")).toBe("json");
    expect(url.href).not.toContain(SECRET);
  });

  it("Regex shares the flags, never the pattern, the replacement or the text", async () => {
    open("?flags=gi");
    renderTool(<RegexTester />);
    expect(screen.getByRole("checkbox", { name: /không phân biệt/i })).toBeChecked();
    type("Pattern", `${SECRET}\\d+`);
    type("Văn bản thử", SECRET);
    const url = await sharedUrl();
    expect([...url.searchParams.keys()]).toEqual(["flags"]);
    expect(url.searchParams.get("flags")).toBe("gi");
    expect(decodeURIComponent(url.href)).not.toContain("SECRET");
  });

  it("Regex ignores flags that are repeated or unknown", () => {
    open("?flags=ggz");
    renderTool(<RegexTester />);
    expect(screen.getByRole("checkbox", { name: /không phân biệt/i })).not.toBeChecked();
  });

  it("Cron shares a ready-made preset only, never a typed expression", async () => {
    open("?preset=weekdays");
    renderTool(<CronParser />);
    expect(screen.getByRole("textbox", { name: "Biểu thức cron" })).toHaveValue("0 9 * * 1-5");
    const url = await sharedUrl();
    expect(url.searchParams.get("preset")).toBe("weekdays");
    expect([...url.searchParams.keys()]).toEqual(["preset"]);
  });

  it("Cron cannot share an expression the user typed", () => {
    renderTool(<CronParser />);
    type("Biểu thức cron", "7 7 7 7 7");
    expect(screen.getByRole("button", { name: "Chia sẻ cài đặt" })).toBeDisabled();
  });

  it("Cron ignores an unknown preset", () => {
    open("?preset=../../etc");
    renderTool(<CronParser />);
    expect(screen.getByRole("textbox", { name: "Biểu thức cron" })).toHaveValue("");
  });

  it("Number Base shares the input base, never the number", async () => {
    open("?base=16");
    renderTool(<NumberBase />);
    expect(screen.getByRole("combobox", { name: "Cơ số đầu vào" })).toHaveValue("16");
    type("Giá trị", "123456789");
    const url = await sharedUrl();
    expect([...url.searchParams.keys()]).toEqual(["base"]);
    expect(url.href).not.toContain("123456789");
  });
});
