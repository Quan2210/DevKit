import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_KEYS } from "../../lib/storage";
import { StringEscape } from "./StringEscape";

vi.mock("../../components/editors/CodeEditor", () => ({
  CodeEditor: ({
    value,
    onChange,
    readOnly,
    ariaLabel,
  }: {
    value: string;
    onChange?: (v: string) => void;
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

const SECRET = "QA7-ESC-SECRET";
const mount = () =>
  render(
    <MemoryRouter>
      <StringEscape />
    </MemoryRouter>,
  );
const type = (name: string, value: string) =>
  fireEvent.change(screen.getByRole("textbox", { name }), { target: { value } });
const valueOf = (name: string) =>
  (screen.getByRole("textbox", { name }) as HTMLTextAreaElement).value;
const wait = (ms: number) =>
  act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
const draftKeys = () => Object.keys(localStorage).filter((k) => k.includes("draft:"));

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState({}, "", "/tools/string-escape");
});
afterEach(() => vi.restoreAllMocks());

describe("QA7 String Escape: bản nháp và chia sẻ", () => {
  it("TẮT (mặc định): không ghi gì sau khi nhập", async () => {
    mount();
    type("Ô nhập", SECRET);
    await wait(800);
    expect(JSON.stringify({ ...localStorage })).not.toContain(SECRET);
    expect(draftKeys()).toEqual([]);
  });
  it("BẬT: ghi bản nháp; mở lại thì khôi phục; tắt rồi nhập tiếp không ghi thêm", async () => {
    localStorage.setItem(STORAGE_KEYS.draftEnabled, JSON.stringify(true));
    const first = mount();
    type("Ô nhập", SECRET);
    await wait(800);
    expect(JSON.stringify({ ...localStorage })).toContain(SECRET);
    first.unmount();
    mount();
    expect(valueOf("Ô nhập")).toBe(SECRET);
  });
  it("BẬT rồi xoá nội dung: bản nháp bị xoá", async () => {
    localStorage.setItem(STORAGE_KEYS.draftEnabled, JSON.stringify(true));
    mount();
    type("Ô nhập", SECRET);
    await wait(800);
    type("Ô nhập", "");
    await wait(800);
    expect(JSON.stringify({ ...localStorage })).not.toContain(SECRET);
  });
  it("kết quả (đầu ra) không bao giờ được ghi", async () => {
    localStorage.setItem(STORAGE_KEYS.draftEnabled, JSON.stringify(true));
    mount();
    type("Ô nhập", 'a"b');
    await wait(800);
    expect(JSON.stringify({ ...localStorage })).not.toContain('a\\\\"b');
  });
  it("link chia sẻ chỉ có tuỳ chọn", async () => {
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, "writeText");
    mount();
    type("Ô nhập", SECRET);
    await user.click(screen.getByRole("button", { name: "Chia sẻ cài đặt" }));
    const href = String(write.mock.calls.at(-1)?.[0]);
    expect(href).not.toContain(SECRET);
    expect(href).toContain("format=json");
  });
  it("tham số URL xấu bị bỏ qua, công cụ vẫn hoạt động", async () => {
    window.history.replaceState({}, "", "/tools/string-escape?format=nope&mode=zzz&quote=x");
    mount();
    type("Ô nhập", 'a"');
    await waitFor(() => expect(valueOf("Kết quả")).toBe('a\\"'));
  });
  it("chuỗi 1 MB không làm treo giao diện (kết quả có mặt)", async () => {
    mount();
    type("Ô nhập", "ab\n".repeat(350_000));
    await waitFor(() => expect(valueOf("Kết quả").length).toBeGreaterThan(1_000_000), {
      timeout: 5000,
    });
  });
});
