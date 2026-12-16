import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_KEYS, storage } from "../../lib/storage";
import { HtmlPreview } from "./HtmlPreview";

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

const renderTool = () =>
  render(
    <MemoryRouter>
      <HtmlPreview />
    </MemoryRouter>,
  );
const editor = () => screen.getByRole("textbox", { name: "Ô soạn HTML" });
const frame = () =>
  screen.getByRole("region", { name: "Bản xem trước HTML" }).querySelector("iframe");
const type = (value: string) => fireEvent.change(editor(), { target: { value } });

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  for (const key of Object.values(STORAGE_KEYS)) storage.remove(key);
  localStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("HtmlPreview", () => {
  it("starts empty, then renders typed HTML in a fully sandboxed iframe", () => {
    renderTool();
    expect(frame()).toBeNull();
    type("<h1>Chào</h1>");
    act(() => void vi.advanceTimersByTime(500));
    const iframe = frame()!;
    expect(iframe.getAttribute("sandbox")).toBe("");
    expect(iframe.getAttribute("srcdoc")).toContain("<h1>Chào</h1>");
    expect(iframe.getAttribute("srcdoc")).toContain("default-src 'none'");
  });

  it("switches the frame width per device", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderTool();
    type("<p>x</p>");
    act(() => void vi.advanceTimersByTime(500));
    await user.click(screen.getByRole("radio", { name: "Điện thoại (375 px)" }));
    expect(frame()!.style.width).toBe("375px");
    await user.click(screen.getByRole("radio", { name: "Máy tính bảng (768 px)" }));
    expect(frame()!.style.width).toBe("768px");
    expect(localStorage.getItem(STORAGE_KEYS.htmlDevice)).toBe('"tablet"');
  });

  it("allows external resources only after confirmation", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderTool();
    type("<img src='https://example.com/a.png'>");
    act(() => void vi.advanceTimersByTime(500));
    const box = screen.getByRole("checkbox", { name: "Tải tài nguyên ngoài" });
    await user.click(box);
    expect(box).not.toBeChecked();
    expect(frame()!.getAttribute("srcdoc")).not.toContain("img-src data: blob: https:");
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Bật tài nguyên ngoài" }));
    expect(box).toBeChecked();
    expect(frame()!.getAttribute("srcdoc")).toContain("img-src data: blob: https:");
  });

  it("warns that scripts do not run, and keeps the input unchanged", () => {
    renderTool();
    type("<script>alert(1)</script><p>a</p>");
    expect(screen.getByText(/Script không chạy/)).toBeInTheDocument();
    expect((editor() as HTMLTextAreaElement).value).toContain("<script>");
  });

  it("clears with undo and inserts the sample", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderTool();
    await user.click(screen.getAllByRole("button", { name: "Mẫu" })[0]!);
    expect((editor() as HTMLTextAreaElement).value).toContain("Xin chào KunKit");
    await user.click(screen.getByRole("button", { name: "Xóa" }));
    expect((editor() as HTMLTextAreaElement).value).toBe("");
    await user.click(screen.getByRole("button", { name: "Hoàn tác" }));
    expect((editor() as HTMLTextAreaElement).value).toContain("Xin chào KunKit");
  });

  it("rejects a non-text file without touching the content", async () => {
    renderTool();
    type("<p>keep</p>");
    const input = screen.getByLabelText("Mở tệp HTML", { selector: "input" });
    const bad = new File([new Uint8Array([0, 1, 2])], "a.html", { type: "text/html" });
    await act(async () => {
      fireEvent.change(input, { target: { files: [bad] } });
    });
    expect(await screen.findByText("Tệp không phải văn bản UTF-8.")).toBeInTheDocument();
    expect((editor() as HTMLTextAreaElement).value).toBe("<p>keep</p>");
  });
});
