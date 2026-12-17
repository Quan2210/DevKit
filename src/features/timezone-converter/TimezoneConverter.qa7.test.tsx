import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_KEYS, storage } from "../../lib/storage";
import { TimezoneConverter } from "./TimezoneConverter";

const open = (search: string) =>
  window.history.replaceState({}, "", `/tools/timezone-converter${search}`);
const renderTool = () =>
  render(
    <MemoryRouter>
      <TimezoneConverter />
    </MemoryRouter>,
  );
const setDate = (value: string) =>
  fireEvent.change(screen.getByRole("textbox", { name: "Ngày giờ gốc" }), { target: { value } });
const row = (label: string) => within(screen.getByRole("group", { name: label }));

beforeEach(() => {
  localStorage.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
  open("");
});

describe("QA7 Time Zone Converter", () => {
  it("ngày giờ nhập không bao giờ vào localStorage/URL; danh sách múi giờ thì có", async () => {
    open("?tz=UTC");
    const user = userEvent.setup();
    renderTool();
    setDate("2031-07-04 12:34");
    await user.click(screen.getByRole("button", { name: "Singapore" }));
    const dump = JSON.stringify({ ...localStorage });
    expect(dump).not.toContain("2031");
    expect(dump).toContain("Asia/Singapore");
    expect(window.location.search).not.toContain("2031");
  });
  it("giới hạn 12 múi giờ: chip bị vô hiệu và có thông báo", () => {
    open("?tz=UTC");
    storage.write(
      STORAGE_KEYS.tzZones,
      "Asia/Tokyo,Asia/Seoul,Asia/Bangkok,Asia/Jakarta,Asia/Manila,Asia/Dubai,Europe/Paris,Europe/Berlin,Europe/Moscow,America/Chicago,America/Denver,America/Sao_Paulo",
    );
    renderTool();
    expect(screen.getByText(/tối đa 12|12/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Singapore" })).toBeDisabled();
  });
  it("chữ trong giao diện không có 'Copy'", () => {
    open("?tz=UTC");
    renderTool();
    setDate("2026-01-15 12:00");
    expect(document.body.textContent).not.toMatch(/\bCopy\b/);
    expect(screen.getAllByRole("button", { name: /Sao chép/ }).length).toBeGreaterThan(0);
  });
  it("bàn phím: Enter trong ô tìm kiếm thêm múi giờ đầu tiên; ô ngày có nhãn", async () => {
    open("?tz=UTC");
    const user = userEvent.setup();
    renderTool();
    await user.type(screen.getByRole("textbox", { name: /Thêm múi giờ/ }), "seoul{Enter}");
    setDate("2026-01-15 12:00");
    expect(row("Seoul").getByText("21:00")).toBeInTheDocument();
  });
  it("[QA7-D2 Minor] đổi gốc sang hàng ở giờ lặp thứ hai phải giữ nguyên thời điểm 06:30Z", async () => {
    open("?tz=UTC&zones=America/New_York");
    const user = userEvent.setup();
    renderTool();
    setDate("2026-11-01 06:30Z"); // = 01:30 EST (lần 2) ở New York
    // the button sits beside the "New York" group, not inside it
    const makeSource = screen.getByRole("button", { name: /Dùng New York làm múi giờ gốc/ });
    await user.click(makeSource);
    const field = screen.getByRole("textbox", { name: "Ngày giờ gốc" }) as HTMLInputElement;
    // đúng ra phải biểu diễn đúng cùng một thời điểm 06:30Z
    expect(field.value).toMatch(/01:30/);
    // UTC is no longer listed (it was only the source); the instant is still the second 01:30, UTC-5
    expect(field.value).toMatch(/-05:00$/);
    expect(row("New York").getByText(/2026-11-01T01:30:00-05:00/)).toBeInTheDocument();
  });
});
