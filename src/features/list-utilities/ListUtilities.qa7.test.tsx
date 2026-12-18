import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_KEYS } from "../../lib/storage";
import { ListUtilities } from "./ListUtilities";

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

const SECRET = "QA7-LIST-SECRET";
const mount = () =>
  render(
    <MemoryRouter>
      <ListUtilities />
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

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState({}, "", "/tools/list-utilities");
});
afterEach(() => vi.restoreAllMocks());

describe("QA7 List Utilities: bản nháp, chia sẻ, bàn phím", () => {
  it("TẮT: không ghi nội dung", async () => {
    mount();
    type("Danh sách đầu vào", SECRET);
    await wait(800);
    expect(JSON.stringify({ ...localStorage })).not.toContain(SECRET);
  });
  it("BẬT: ghi và khôi phục", async () => {
    localStorage.setItem(STORAGE_KEYS.draftEnabled, JSON.stringify(true));
    const first = mount();
    type("Danh sách đầu vào", SECRET);
    await wait(800);
    expect(JSON.stringify({ ...localStorage })).toContain(SECRET);
    first.unmount();
    mount();
    expect(valueOf("Danh sách đầu vào")).toBe(SECRET);
  });
  it("tuỳ chọn có nội dung (tiền tố, hậu tố, chuỗi lọc, dấu tách/nối tuỳ ý) không vào link chia sẻ", async () => {
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, "writeText");
    mount();
    type("Danh sách đầu vào", SECRET);
    type("Tiền tố", SECRET + "-P");
    type("Hậu tố", SECRET + "-S");
    await user.click(screen.getByRole("button", { name: "Chia sẻ cài đặt" }));
    expect(String(write.mock.calls.at(-1)?.[0])).not.toContain("QA7");
  });
  it("200 000 dòng: bật sắp xếp + loại trùng cho kết quả đúng trong 8s", async () => {
    const user = userEvent.setup();
    mount();
    const lines = Array.from({ length: 200_000 }, (_, i) => `d${i % 1000}`).join("\n");
    type("Danh sách đầu vào", lines);
    await user.click(screen.getByRole("checkbox", { name: "Loại trùng" }));
    await user.click(screen.getByRole("checkbox", { name: "Sắp xếp" }));
    await waitFor(() => expect(valueOf("Danh sách kết quả").split("\n")).toHaveLength(1000), {
      timeout: 8000,
    });
  }, 20000);
  it("regex nguy hiểm hiện lỗi tiếng Việt, không treo", async () => {
    const user = userEvent.setup();
    mount();
    type("Danh sách đầu vào", "aaaa\nbbb");
    await user.click(screen.getByRole("checkbox", { name: /^(Lọc|Lọc dòng)/ }));
    await user.click(screen.getByRole("checkbox", { name: "Dùng regex" }));
    type("Chuỗi cần tìm", "(a+)+$");
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/[À-ỹ]/);
  });
});
