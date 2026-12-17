import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { StringEscape } from "./StringEscape";

// CodeMirror needs real layout; the editor behaviour is covered in the browser, so use a textarea here.
vi.mock("../../components/editors/CodeEditor", () => ({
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
const pick = (user: ReturnType<typeof userEvent.setup>, name: string) =>
  user.click(screen.getByRole("radio", { name }));

describe("String Escape/Unescape", () => {
  it("escapes live and follows the chosen format", async () => {
    const user = userEvent.setup();
    mount();
    type("Ô nhập", 'a"b\nc');
    await waitFor(() => expect(valueOf("Kết quả")).toBe('a\\"b\\nc'));
    await pick(user, "HTML");
    await waitFor(() => expect(valueOf("Kết quả")).toBe("a&quot;b\nc"));
    await pick(user, "Unicode");
    type("Ô nhập", "à");
    await waitFor(() => expect(valueOf("Kết quả")).toBe("\\u00E0"));
  });

  it("applies the options of the format", async () => {
    const user = userEvent.setup();
    mount();
    type("Ô nhập", "it's");
    await pick(user, "JavaScript");
    await pick(user, "Nháy đơn");
    await waitFor(() => expect(valueOf("Kết quả")).toBe("it\\'s"));
    await user.click(screen.getByRole("checkbox", { name: "Dấu nháy bao ngoài" }));
    await waitFor(() => expect(valueOf("Kết quả")).toBe("'it\\'s'"));
  });

  it("swaps: the output becomes the input and the direction flips", async () => {
    const user = userEvent.setup();
    mount();
    type("Ô nhập", "a\tb");
    await waitFor(() => expect(valueOf("Kết quả")).toBe("a\\tb"));
    await user.click(screen.getByRole("button", { name: /Đổi chiều/ }));
    expect(valueOf("Ô nhập")).toBe("a\\tb");
    expect(screen.getByRole("radio", { name: "Unescape" })).toBeChecked();
    await waitFor(() => expect(valueOf("Kết quả")).toBe("a\tb"));
  });

  it("reports a bad escape in Vietnamese with its position and keeps the last good output", async () => {
    const user = userEvent.setup();
    mount();
    await pick(user, "Unescape");
    type("Ô nhập", "ok\\n");
    await waitFor(() => expect(valueOf("Kết quả")).toBe("ok\n"));
    type("Ô nhập", "ok\n\\u12");
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Không unescape được chuỗi này.");
    expect(alert).toHaveTextContent("4 chữ số hex");
    expect(alert).toHaveTextContent("Dòng 2, cột 1");
    expect(valueOf("Kết quả")).toBe("ok\n");
  });

  it("builds a sample for the current direction, and clears with undo", async () => {
    const user = userEvent.setup();
    mount();
    await pick(user, "Unescape");
    await user.click(screen.getByRole("button", { name: "Mẫu" }));
    expect(valueOf("Ô nhập")).toContain("\\n");
    await waitFor(() => expect(valueOf("Kết quả")).toContain("KunKit"));
    await user.click(screen.getByRole("button", { name: "Xóa" }));
    expect(valueOf("Ô nhập")).toBe("");
    await user.click(await screen.findByRole("button", { name: "Hoàn tác" }));
    expect(valueOf("Ô nhập")).toContain("KunKit");
  });

  it("copies the output with the Sao chép button", async () => {
    const user = userEvent.setup(); // installs the clipboard stub
    const write = vi.spyOn(navigator.clipboard, "writeText");
    mount();
    type("Ô nhập", "a\nb");
    await waitFor(() => expect(valueOf("Kết quả")).toBe("a\\nb"));
    await user.click(screen.getByRole("button", { name: "Sao chép" }));
    expect(write).toHaveBeenCalledWith("a\\nb");
  });
});
