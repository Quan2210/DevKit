import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { CronParser } from "./cron-parser/CronParser";
import { NumberBase } from "./number-base/NumberBase";
import { PasswordGenerator } from "./password-generator/PasswordGenerator";
import { RegexTester } from "./regex-tester/RegexTester";
import { UnixTimestamp } from "./unix-timestamp/UnixTimestamp";

vi.mock("../components/editors/CodeEditor", () => ({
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
const mount = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);
const box = (name: string) => screen.getByRole("textbox", { name }) as HTMLInputElement;
const type = (name: string, value: string) => fireEvent.change(box(name), { target: { value } });
const described = (el: HTMLElement) =>
  (el.getAttribute("aria-describedby") ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => document.getElementById(id));

describe("QA3 invalid fields expose aria-invalid + a resolvable aria-describedby", () => {
  it("Timestamp: only the field being edited is invalid", async () => {
    mount(<UnixTimestamp />);
    type("Timestamp", "12ab");
    expect(box("Timestamp")).toHaveAttribute("aria-invalid", "true");
    expect(box("Ngày giờ")).not.toHaveAttribute("aria-invalid");
    const [err] = described(box("Timestamp"));
    expect(err?.textContent?.length).toBeGreaterThan(3);
    type("Ngày giờ", "2024-13-45");
    // The date error waits for a pause in typing, so a half-typed date is not flagged.
    expect(box("Ngày giờ")).not.toHaveAttribute("aria-invalid");
    await waitFor(() => expect(box("Ngày giờ")).toHaveAttribute("aria-invalid", "true"), {
      timeout: 2000,
    });
    expect(box("Timestamp")).not.toHaveAttribute("aria-invalid");
    expect(described(box("Ngày giờ"))[0]).toBeTruthy();
    type("Ngày giờ", "2024-02-30");
    expect(box("Ngày giờ")).toHaveAttribute("aria-invalid", "true");
    type("Ngày giờ", "2024-02-29 12:00:00");
    expect(box("Ngày giờ")).not.toHaveAttribute("aria-invalid");
    expect(box("Timestamp").value).toMatch(/^17\d{8}$/);
  });
  it("Timestamp: invalid zone is announced on the zone field", () => {
    mount(<UnixTimestamp />);
    const zone = screen.getByRole("combobox", { name: /Múi giờ/ });
    fireEvent.change(zone, { target: { value: "Mars/Base" } });
    expect(zone).toHaveAttribute("aria-invalid", "true");
    expect(described(zone)[0]?.textContent).toMatch(/Múi giờ/);
  });
  it("Regex: pattern", async () => {
    mount(<RegexTester />);
    type("Pattern", "(");
    await waitFor(() => expect(box("Pattern")).toHaveAttribute("aria-invalid", "true"));
    expect(described(box("Pattern"))[0]?.textContent).toMatch(/Pattern không hợp lệ/);
    type("Pattern", "a");
    await waitFor(() => expect(box("Pattern")).not.toHaveAttribute("aria-invalid"));
  });
  it("Cron: expression", () => {
    mount(<CronParser />);
    type("Biểu thức cron", "61 * * * *");
    const el = box("Biểu thức cron");
    expect(el).toHaveAttribute("aria-invalid", "true");
    const ids = described(el);
    expect(ids.every(Boolean)).toBe(true);
    expect(ids[0]?.textContent).toMatch(/Phút phải từ 0 đến 59/);
    type("Biểu thức cron", "5 * * * *");
    expect(el).not.toHaveAttribute("aria-invalid");
    expect(described(el).every(Boolean)).toBe(true);
  });
  it("Number Base: both tabs", async () => {
    const user = userEvent.setup();
    mount(<NumberBase />);
    type("Giá trị", "12zz");
    expect(box("Giá trị")).toHaveAttribute("aria-invalid", "true");
    expect(described(box("Giá trị"))[0]).toBeTruthy();
    await user.click(screen.getByRole("radio", { name: "Đơn vị dung lượng" }));
    type("Số lượng", "1.2.3");
    const size = screen.getByRole("textbox", { name: "Số lượng" });
    expect(size).toHaveAttribute("aria-invalid", "true");
    expect(described(size)[0]).toBeTruthy();
  });
});

describe("QA3 Number Base Sample / Clear on both tabs", () => {
  it("keeps each tab's text separate and Clear only empties the active tab", async () => {
    const user = userEvent.setup();
    mount(<NumberBase />);
    const clear = () => screen.getByRole("button", { name: "Xóa" });
    expect(clear()).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Mẫu" }));
    const baseSample = box("Giá trị").value;
    expect(baseSample).not.toBe("");
    expect(clear()).toBeEnabled();
    await user.click(screen.getByRole("radio", { name: "Đơn vị dung lượng" }));
    expect((screen.getByRole("textbox", { name: "Số lượng" }) as HTMLInputElement).value).toBe("");
    expect(clear()).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Mẫu" }));
    const sizeInput = screen.getByRole("textbox", { name: "Số lượng" }) as HTMLInputElement;
    expect(sizeInput.value).not.toBe("");
    expect(sizeInput.value).not.toBe(baseSample);
    expect(screen.queryByRole("alert")).toBeNull();
    await user.click(clear());
    expect(sizeInput.value).toBe("");
    await user.click(screen.getByRole("radio", { name: "Cơ số" }));
    expect(box("Giá trị").value).toBe(baseSample);
    expect(screen.queryByRole("alert")).toBeNull();
    await user.click(clear());
    expect(box("Giá trị").value).toBe("");
  });
});

describe("QA3 Password per-value show/hide", () => {
  const values = () =>
    screen.getAllByRole("listitem").map((li) => li.querySelector("code")?.textContent ?? "");
  it("hide all, show one, regenerate resets, plaintext of old draw is gone from the DOM", async () => {
    const user = userEvent.setup();
    const { container } = mount(<PasswordGenerator />);
    await waitFor(() => expect(values().length).toBe(5));
    const first = values();
    await user.click(screen.getByRole("checkbox", { name: /Ẩn giá trị/ }));
    expect(values().every((v) => v.includes("đang ẩn"))).toBe(true);
    for (const v of first) expect(container.textContent).not.toContain(v);
    await user.click(screen.getByRole("button", { name: "Hiện giá trị 2" }));
    expect(values()[1]).toBe(first[1]);
    expect(values()[0]).toMatch(/đang ẩn/);
    // The label alone carries the state (a pressed toggle with a changing label reads as a contradiction).
    expect(screen.getByRole("button", { name: "Ẩn giá trị 2" })).not.toHaveAttribute(
      "aria-pressed",
    );
    await user.click(screen.getByRole("button", { name: "Tạo mật khẩu" }));
    await waitFor(() => expect(values().every((v) => v.includes("đang ẩn"))).toBe(true));
    expect(container.textContent).not.toContain(first[1]!);
    // global show again: all visible and none equals the old draw
    await user.click(screen.getByRole("checkbox", { name: /Ẩn giá trị/ }));
    expect(values().some((v) => first.includes(v))).toBe(false);
  });
  it("Global hide switched on after one value was revealed hides that value too (user expectation)", async () => {
    const user = userEvent.setup();
    mount(<PasswordGenerator />);
    await waitFor(() => expect(values().length).toBe(5));
    await user.click(screen.getByRole("checkbox", { name: /Ẩn giá trị/ }));
    await user.click(screen.getByRole("button", { name: "Hiện giá trị 1" }));
    await user.click(screen.getByRole("checkbox", { name: /Ẩn giá trị/ })); // off
    await user.click(screen.getByRole("checkbox", { name: /Ẩn giá trị/ })); // on again
    expect(values().every((v) => v.includes("đang ẩn"))).toBe(true);
  });
  it("Ctrl+Enter regenerates", async () => {
    const user = userEvent.setup();
    mount(<PasswordGenerator />);
    await waitFor(() => expect(values().length).toBe(5));
    const a = values();
    await act(async () => {
      await user.keyboard("{Control>}{Enter}{/Control}");
    });
    await waitFor(() => expect(values()).not.toEqual(a));
  });
});
