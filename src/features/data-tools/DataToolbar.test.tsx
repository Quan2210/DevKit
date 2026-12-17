import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DataToolbar, type DataToolbarProps } from "./DataToolbar";

const base = (): DataToolbarProps => ({
  title: "Vào",
  view: "text",
  onView: vi.fn(),
  indent: 2,
  onIndent: vi.fn(),
  tree: { available: true, onExpandAll: vi.fn(), onCollapseAll: vi.fn() },
  sort: { value: "off", label: "Sắp xếp theo prop: tắt", onNext: vi.fn() },
  filter: { open: false, disabled: false, onToggle: vi.fn() },
  search: { open: false, disabled: false, onToggle: vi.fn() },
  onSample: vi.fn(),
  onClear: vi.fn(),
  clearDisabled: false,
  onUndo: vi.fn(),
  onRedo: vi.fn(),
  historyDisabled: false,
});

afterEach(() => vi.unstubAllGlobals());

describe("B1 DataToolbar", () => {
  it("from 768px every action shows a word and keeps its full accessible name", () => {
    render(<DataToolbar {...base()} />);
    for (const [name, text] of [
      ["Mở hết", "Mở hết"],
      ["Thu hết", "Thu hết"],
      ["Sắp xếp theo prop: tắt", "Sắp xếp"],
      ["Lọc theo object (Query)", "Lọc"],
      ["Tìm kiếm (Ctrl+F)", "Tìm"],
      ["Mẫu", "Mẫu"],
      ["Xóa", "Xóa"],
      ["Hoàn tác (Ctrl+Z)", "Hoàn tác"],
      ["Làm lại (Ctrl+Shift+Z)", "Làm lại"],
    ] as const) {
      const button = screen.getByRole("button", { name });
      expect(within(button).getByText(text)).toBeVisible();
      // WCAG label in name: the visible word is inside the accessible name.
      expect(name.startsWith(text)).toBe(true);
    }
    expect(screen.getByRole("radio", { name: "Cây" })).toHaveTextContent("Cây");
    expect(screen.queryByRole("button", { name: "Thêm" })).toBeNull();
  });

  it("on a phone only the switches stay and the rest sit in one Thêm menu", async () => {
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    const props = base();
    render(<DataToolbar {...props} />);
    expect(screen.queryByRole("button", { name: "Mẫu" })).toBeNull();
    expect(screen.getByRole("radio", { name: "Cây" })).toHaveAttribute("aria-label", "Cây");
    await userEvent.click(screen.getByRole("button", { name: "Thêm" }));
    const menu = screen.getByRole("menu", { name: "Thêm" });
    expect(within(menu).getAllByRole("menuitem")).toHaveLength(9);
    await userEvent.click(within(menu).getByRole("menuitem", { name: "Mẫu" }));
    expect(props.onSample).toHaveBeenCalledTimes(1);
  });

  it("XML (no tree, sort, filter or search) shows only what applies", () => {
    const props = {
      ...base(),
      tree: undefined,
      sort: undefined,
      filter: undefined,
      search: undefined,
    };
    render(<DataToolbar {...props} />);
    expect(screen.queryByRole("button", { name: "Mở hết" })).toBeNull();
    expect(screen.getByRole("button", { name: "Mẫu" })).toBeInTheDocument();
  });
});
