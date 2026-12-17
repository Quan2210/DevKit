/** UX backlog (C4, C5, C6, D8): names, normalizing HEX on blur, extra formats, shades, gradient notes and import. */
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ColorContrast } from "./color-contrast/ColorContrast";
import { ColorPalette } from "./color-palette/ColorPalette";
import { ColorPicker } from "./color-picker/ColorPicker";
import { CssGradient } from "./css-gradient/CssGradient";

vi.mock("../../components/editors/CodeEditor", () => ({
  CodeEditor: ({ value, ariaLabel }: { value: string; ariaLabel: string }) => (
    <textarea aria-label={ariaLabel} value={value} readOnly />
  ),
}));

const renderTool = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);
const field = (name: string | RegExp) => screen.getByRole("textbox", { name }) as HTMLInputElement;
const typeInto = (name: string | RegExp, value: string) =>
  fireEvent.change(field(name), { target: { value } });

beforeEach(() => localStorage.clear());

describe("C4 Color Picker", () => {
  it("normalizes what was typed into HEX when the box loses focus", () => {
    renderTool(<ColorPicker />);
    typeInto("HEX", "rgb(255 99 71 / 50%)");
    expect(field("HEX").value).toBe("rgb(255 99 71 / 50%)"); // untouched while typing
    fireEvent.blur(field("HEX"));
    expect(field("HEX").value).toBe("#FF634780");
  });

  it("accepts CSS color names, in any case", () => {
    renderTool(<ColorPicker />);
    typeInto("HEX", "RebeccaPurple");
    fireEvent.blur(field("HEX"));
    expect(field("HEX").value).toBe("#663399");
    typeInto("HEX", "tomato");
    fireEvent.blur(field("HEX"));
    expect(field("HEX").value).toBe("#FF6347");
  });

  it("still reports an unknown word as invalid", () => {
    renderTool(<ColorPicker />);
    typeInto("HEX", "notacolor");
    expect(screen.getByText(/Màu không hợp lệ/)).toBeInTheDocument();
  });
});

describe("D8 Color Picker extra formats", () => {
  it("shows HWB, OKLCH and CMYK as read-only copyable values", () => {
    renderTool(<ColorPicker />);
    typeInto("HEX", "#FF0000");
    for (const [label, value] of [
      ["HWB", "hwb(0 0% 0%)"],
      ["OKLCH", "oklch(62.8% 0.2577 29.2)"],
      ["CMYK (tính nhanh từ RGB)", "cmyk(0%, 100%, 100%, 0%)"],
    ] as const) {
      expect(field(label).value).toBe(value);
      expect(field(label).readOnly).toBe(true);
    }
  });
});

describe("C5 Color Palette shades and export", () => {
  it("shows a 50 to 900 scale with the base as 500", () => {
    renderTool(<ColorPalette />);
    const list = screen.getByRole("list", { name: "Thang màu theo bậc" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(10);
    expect(items[5]).toHaveTextContent("500");
    expect(items[5]).toHaveTextContent("#4F46E5");
    expect(items[0]).toHaveTextContent("50");
  });

  it("exports Tailwind, Tailwind v4, SCSS, CSS variables and JSON", async () => {
    const user = userEvent.setup();
    renderTool(<ColorPalette />);
    const code = () => screen.getByLabelText("Mã thang màu").textContent!;
    expect(code()).toContain('"primary": {');
    expect(code()).toContain('500: "#4F46E5"');
    await user.click(screen.getByRole("radio", { name: "Tailwind v4 (@theme)" }));
    expect(code()).toContain("@theme {");
    expect(code()).toContain("--color-primary-500: #4F46E5;");
    await user.click(screen.getByRole("radio", { name: "SCSS" }));
    expect(code()).toContain("$primary-500: #4F46E5;");
    await user.click(screen.getByRole("radio", { name: "CSS variables" }));
    expect(code()).toContain("--primary-900:");
    await user.click(screen.getByRole("radio", { name: "JSON" }));
    const json = JSON.parse(code()) as { primary: Record<string, string> };
    expect(Object.keys(json.primary)).toHaveLength(10);
    expect(json.primary["500"]).toBe("#4F46E5");
  });

  it("lists analogous colors in hue order with the base in the middle", () => {
    renderTool(<ColorPalette />);
    const swatches = within(screen.getByRole("list", { name: "Bảng màu" })).getAllByRole(
      "listitem",
    );
    expect(swatches).toHaveLength(5);
    expect(swatches[2]).toHaveTextContent("Gốc");
  });
});

describe("D8 Color Contrast", () => {
  it("shows the UI component 3:1 verdict", () => {
    renderTool(<ColorContrast />);
    expect(screen.getByTestId("ui-verdict")).toHaveTextContent("Đạt");
    typeInto("Màu chữ", "#CCCCCC");
    expect(screen.getByTestId("ui-verdict")).toHaveTextContent("Không đạt");
  });

  it("swaps text and background with the button between the two pickers", async () => {
    const user = userEvent.setup();
    renderTool(<ColorContrast />);
    expect(field("Màu chữ").value).toBe("#0F172A");
    await user.click(screen.getByRole("button", { name: "Đổi màu chữ và màu nền" }));
    expect(field("Màu chữ").value).toBe("#F8FAFC");
    expect(field("Màu nền").value).toBe("#0F172A");
  });
});

describe("C6 CSS Gradient", () => {
  const css = () => screen.getByLabelText("Mã CSS của gradient").textContent;

  it("says so when the angle is clamped", () => {
    renderTool(<CssGradient />);
    fireEvent.change(screen.getByLabelText("Góc (độ)"), { target: { value: "400" } });
    expect(screen.getByText("Góc 400 nằm ngoài 0–360, đã dùng 360.")).toBeInTheDocument();
    expect(css()).toContain("linear-gradient(0deg,"); // 360 wraps to 0 in the output
    fireEvent.change(screen.getByLabelText("Góc (độ)"), { target: { value: "90" } });
    expect(screen.queryByText(/nằm ngoài 0–360/)).not.toBeInTheDocument();
  });

  it("says so when a stop position is clamped", () => {
    renderTool(<CssGradient />);
    fireEvent.change(screen.getByLabelText("Vị trí điểm 2 (%)"), { target: { value: "150" } });
    expect(
      screen.getByText("Điểm 2: vị trí 150% nằm ngoài 0–100%, đã dùng 100%."),
    ).toBeInTheDocument();
  });

  it("builds a conic gradient", async () => {
    const user = userEvent.setup();
    renderTool(<CssGradient />);
    await user.click(screen.getByRole("radio", { name: "Conic" }));
    fireEvent.change(screen.getByLabelText("Góc bắt đầu (độ)"), { target: { value: "45" } });
    expect(css()).toBe(
      "background: conic-gradient(from 45deg at center, #4F46E5 0%, #EC4899 100%);",
    );
  });

  it("imports an existing CSS gradient into the editor", async () => {
    const user = userEvent.setup();
    renderTool(<CssGradient />);
    fireEvent.change(screen.getByLabelText("Dán CSS gradient để chỉnh sửa"), {
      target: {
        value: "background: radial-gradient(circle at top left, tomato, rgb(0 0 255 / 50%) 80%);",
      },
    });
    await user.click(screen.getByRole("button", { name: "Áp dụng" }));
    expect(screen.getByText("Đã nhập gradient vào bộ chỉnh sửa.")).toBeInTheDocument();
    expect(css()).toBe(
      "background: radial-gradient(circle at top left, #FF6347 0%, #0000FF80 80%);",
    );
  });

  it("explains an unreadable gradient", async () => {
    const user = userEvent.setup();
    renderTool(<CssGradient />);
    fireEvent.change(screen.getByLabelText("Dán CSS gradient để chỉnh sửa"), {
      target: { value: "linear-gradient(red)" },
    });
    await user.click(screen.getByRole("button", { name: "Áp dụng" }));
    expect(
      screen.getByText("Cần ít nhất 2 điểm màu.", { selector: "p[role=status]" }),
    ).toBeInTheDocument();
  });
});
