/** UX backlog C2: one info banner (not two stacked), emoji shortcodes and math in the live preview. */
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_KEYS, storage } from "../../lib/storage";
import { MarkdownPreview } from "./MarkdownPreview";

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
      <MarkdownPreview />
    </MemoryRouter>,
  );
const type = (value: string) =>
  fireEvent.change(screen.getByRole("textbox", { name: "Ô soạn Markdown" }), {
    target: { value },
  });
const preview = () => screen.getByRole("region", { name: "Bản xem trước Markdown" });

beforeEach(() => {
  for (const key of Object.values(STORAGE_KEYS)) storage.remove(key);
  localStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
});

describe("single info banner", () => {
  it("puts the privacy text and the dropped-HTML text in one note", async () => {
    renderTool();
    type("<b>x</b>\n\nchữ");
    await within(preview()).findByText("chữ");
    const notes = screen.getAllByRole("note");
    const text = "Nội dung chỉ được xử lý trên trình duyệt.";
    const holder = notes.filter((note) => note.textContent?.includes(text));
    expect(holder).toHaveLength(1);
    expect(holder[0]).toHaveTextContent("HTML thô trong tài liệu đã bị bỏ qua để an toàn.");
  });

  it("after dismissing, only the dropped-HTML line remains, still in a single note", async () => {
    const user = userEvent.setup();
    renderTool();
    type("<b>x</b>\n\nchữ");
    await within(preview()).findByText("chữ");
    await user.click(screen.getByRole("button", { name: "Đã hiểu" }));
    expect(screen.queryByText(/Nội dung chỉ được xử lý/)).not.toBeInTheDocument();
    expect(screen.getAllByRole("note")).toHaveLength(1);
    expect(screen.getByRole("note")).toHaveTextContent("HTML thô trong tài liệu");
    expect(screen.queryByRole("button", { name: "Đã hiểu" })).not.toBeInTheDocument();
  });
});

describe("emoji and math", () => {
  it("shows emoji for shortcodes and simple formulas", async () => {
    renderTool();
    type("Xong :tada: với $x^2$");
    await within(preview()).findByText(/Xong 🎉/);
    expect(preview().querySelector(".md-math")?.textContent).toBe("x²");
  });
});
