import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_KEYS, storage } from "../../lib/storage";
import { TimezoneConverter } from "./TimezoneConverter";

// The source zone is pinned with a share link, so nothing depends on the zone of the machine.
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

beforeEach(() => storage.remove(STORAGE_KEYS.tzZones));
afterEach(() => {
  vi.restoreAllMocks();
  open("");
});

describe("Time Zone Converter", () => {
  it("shows an empty state until a date is entered", () => {
    open("?tz=UTC");
    renderTool();
    expect(screen.getByText(/Nhập ngày giờ gốc hoặc bấm Bây giờ/)).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Tokyo" })).not.toBeInTheDocument();
  });

  it("converts one instant into the default zones, with the source first", () => {
    open("?tz=UTC");
    renderTool();
    setDate("2026-01-15 12:00");
    expect(row("UTC").getByText("12:00")).toBeInTheDocument();
    expect(row("UTC").getByText("Gốc")).toBeInTheDocument();
    expect(row("Hà Nội").getByText("19:00")).toBeInTheDocument();
    expect(row("Tokyo").getByText("21:00")).toBeInTheDocument();
    expect(row("London").getByText("12:00")).toBeInTheDocument();
    expect(row("New York").getByText("07:00")).toBeInTheDocument();
    expect(row("New York").getByText(/UTC-5 · EST/)).toBeInTheDocument();
    expect(row("Hà Nội").getByText("2026-01-15T19:00:00+07:00")).toBeInTheDocument();
  });

  it("flags rows that fall on the next or previous day", () => {
    open("?tz=UTC");
    renderTool();
    setDate("2026-01-15 20:00");
    expect(row("Hà Nội").getByText("+1 ngày")).toBeInTheDocument();
    expect(row("Tokyo").getByText("+1 ngày")).toBeInTheDocument();
    expect(row("New York").queryByText(/ngày$/)).not.toBeInTheDocument();
  });

  it("flags -1 day when the source is ahead", () => {
    open("?tz=Asia/Ho_Chi_Minh&zones=America/Los_Angeles");
    renderTool();
    setDate("2026-01-15 03:00");
    expect(row("Los Angeles").getByText("-1 ngày")).toBeInTheDocument();
    expect(row("Los Angeles").getByText("12:00")).toBeInTheDocument();
  });

  it("copies one row as a short line", async () => {
    open("?tz=UTC");
    renderTool();
    setDate("2026-01-15 12:00");
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await user.click(screen.getByRole("button", { name: "Sao chép Hà Nội" }));
    expect(writeText).toHaveBeenLastCalledWith("Hà Nội 19:00 (UTC+7)");
  });

  it("copies everything as text a calendar invite can take, or as ISO 8601", async () => {
    open("?tz=Asia/Ho_Chi_Minh&zones=Asia/Tokyo");
    renderTool();
    setDate("2026-01-15 12:00");
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await user.click(screen.getByRole("button", { name: "Sao chép tất cả" }));
    await user.click(screen.getByRole("menuitem", { name: /Dạng văn bản/ }));
    expect(writeText).toHaveBeenLastCalledWith(
      [
        "Thời điểm: 15/01/2026 12:00 (Hà Nội, UTC+7)",
        "Hà Nội 12:00 (UTC+7)",
        "Tokyo 14:00 (UTC+9)",
        "",
        "Khung giờ làm việc chung:",
        "Hà Nội 09:00–16:00 · Tokyo 11:00–18:00",
      ].join("\n"),
    );
    await user.click(screen.getByRole("button", { name: "Sao chép tất cả" }));
    await user.click(screen.getByRole("menuitem", { name: /ISO 8601/ }));
    expect(writeText).toHaveBeenLastCalledWith(
      "Hà Nội 2026-01-15T12:00:00+07:00\nTokyo 2026-01-15T14:00:00+09:00",
    );
  });

  it("lets the copied-all message disappear again", async () => {
    open("?tz=UTC&zones=Asia/Tokyo");
    renderTool();
    setDate("2026-01-15 12:00");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Sao chép tất cả" }));
    await user.click(screen.getByRole("menuitem", { name: /ISO 8601/ }));
    await waitFor(() => expect(screen.getByText(/Đã sao chép/)).toBeInTheDocument());
    await waitFor(() => expect(screen.queryByText(/Đã sao chép/)).not.toBeInTheDocument(), {
      timeout: 4000,
    });
  }, 8000);

  it("removes a zone and remembers the list", async () => {
    open("?tz=UTC");
    renderTool();
    setDate("2026-01-15 12:00");
    await userEvent.setup().click(screen.getByRole("button", { name: "Xóa Tokyo khỏi danh sách" }));
    expect(screen.queryByRole("group", { name: "Tokyo" })).not.toBeInTheDocument();
    expect(localStorage.getItem(STORAGE_KEYS.tzZones)).toBe(
      JSON.stringify("Asia/Ho_Chi_Minh,Europe/London,America/New_York"),
    );
  });

  it("adds a zone by searching a city and pressing Enter", async () => {
    open("?tz=UTC");
    renderTool();
    setDate("2026-01-15 12:00");
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: "Thêm múi giờ" }), "seoul{Enter}");
    await waitFor(() => expect(screen.getByRole("group", { name: "Seoul" })).toBeInTheDocument());
    expect(row("Seoul").getByText("21:00")).toBeInTheDocument();
  });

  it("adds a zone from a suggestion chip and removes it with the same chip", async () => {
    open("?tz=UTC");
    renderTool();
    setDate("2026-01-15 12:00");
    const user = userEvent.setup();
    const chip = screen.getByRole("button", { name: "Sydney" });
    await user.click(chip);
    expect(row("Sydney").getByText("23:00")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Sydney" }));
    expect(screen.queryByRole("group", { name: "Sydney" })).not.toBeInTheDocument();
  });

  it("says so when no zone matches", async () => {
    open("?tz=UTC");
    renderTool();
    await userEvent.setup().type(screen.getByRole("textbox", { name: "Thêm múi giờ" }), "zzzzqq");
    expect(await screen.findByText(/Không có múi giờ nào khớp “zzzzqq”/)).toBeInTheDocument();
  });

  it("says the zone is already listed, not that nothing matches", async () => {
    open("?tz=UTC&zones=Asia/Ho_Chi_Minh");
    renderTool();
    await userEvent.setup().type(screen.getByRole("textbox", { name: "Thêm múi giờ" }), "Hà Nội");
    expect(await screen.findByText("Múi giờ này đã có trong danh sách.")).toBeInTheDocument();
    expect(screen.queryByText(/Không có múi giờ nào khớp/)).not.toBeInTheDocument();
  });

  it("lists non-Vietnamese-labelled zones by IANA name", () => {
    open("?tz=UTC&zones=Europe/Zurich");
    renderTool();
    setDate("2026-01-15 12:00");
    expect(row("Europe/Zurich").getByText("13:00")).toBeInTheDocument();
  });

  it("makes another row the source zone, keeping the same instant", async () => {
    open("?tz=UTC");
    renderTool();
    setDate("2026-01-15 12:00");
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Dùng Tokyo làm múi giờ gốc" }));
    expect(screen.getByRole("textbox", { name: "Ngày giờ gốc" })).toHaveValue("2026-01-15 21:00");
    expect(screen.getByRole("combobox", { name: "Múi giờ gốc" })).toHaveValue("Asia/Tokyo");
    expect(row("Tokyo").getByText("Gốc")).toBeInTheDocument();
    expect(row("London").getByText("12:00")).toBeInTheDocument();
  });

  it("reports an invalid date, and an unknown source zone", async () => {
    open("?tz=UTC");
    renderTool();
    setDate("2026-13-45 99:00");
    expect(await screen.findByRole("alert")).toHaveTextContent(/không tồn tại|Ngày hoặc giờ/);
    expect(screen.getByText(/Chưa quy đổi được/)).toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", { name: "Múi giờ gốc" }), {
      target: { value: "Mars/Olympus" },
    });
    expect(screen.getAllByText(/Múi giờ không hợp lệ/).length).toBeGreaterThan(0);
  });

  it("ignores a bad share link and invalid stored values", () => {
    open("?tz=%3Cscript%3E&zones=Nope/Nowhere");
    localStorage.setItem(STORAGE_KEYS.tzZones, JSON.stringify("Bogus/Zone,Asia/Tokyo"));
    renderTool();
    expect(screen.getByRole("combobox", { name: "Múi giờ gốc" })).not.toHaveValue("<script>");
    setDate("2026-01-15 12:00");
    expect(screen.getByRole("group", { name: "Tokyo" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: /Nowhere/ })).not.toBeInTheDocument();
  });

  describe("daylight saving", () => {
    it("spring: a missing local time is moved past the gap and explained", () => {
      open("?tz=America/New_York&zones=Europe/London");
      renderTool();
      setDate("2026-03-08 02:30");
      expect(screen.getByText(/không tồn tại ở múi giờ gốc/)).toBeInTheDocument();
      expect(row("New York").getByText("03:30")).toBeInTheDocument();
      expect(row("New York").getByText(/chuyển giờ mùa xuân: lúc 02:00/)).toBeInTheDocument();
      expect(row("London").getByText("07:30")).toBeInTheDocument();
    });

    it("autumn: a repeated local time takes the first and is explained", () => {
      open("?tz=America/New_York&zones=Europe/London");
      renderTool();
      setDate("2026-11-01 01:30");
      expect(screen.getByText(/xảy ra hai lần ở múi giờ gốc/)).toBeInTheDocument();
      expect(row("New York").getByText(/đây là lần đầu/)).toBeInTheDocument();
      expect(row("New York").getByText(/chuyển giờ mùa thu: lúc 02:00/)).toBeInTheDocument();
      expect(row("London").getByText("05:30")).toBeInTheDocument();
    });

    it("an ordinary day has no daylight-saving note", () => {
      open("?tz=America/New_York");
      renderTool();
      setDate("2026-03-10 12:00");
      expect(screen.queryByText(/chuyển giờ mùa/)).not.toBeInTheDocument();
    });
  });

  describe("working hours", () => {
    it("shows the window where every zone is at work", () => {
      open("?tz=Asia/Ho_Chi_Minh&zones=Asia/Tokyo");
      renderTool();
      setDate("2026-01-15 12:00");
      expect(screen.getByText("Giờ làm việc 09–18")).toBeInTheDocument();
      expect(
        screen.getByRole("img", { name: "Giờ chung: làm việc 09:00–16:00" }),
      ).toBeInTheDocument();
      expect(
        row("Khung 1").getByText("Hà Nội 09:00–16:00 · Tokyo 11:00–18:00"),
      ).toBeInTheDocument();
    });

    it("says there is no shared window when the zones never overlap", () => {
      open("?tz=Asia/Ho_Chi_Minh&zones=America/New_York");
      renderTool();
      setDate("2026-01-15 12:00");
      expect(screen.getByText(/Không có khung giờ nào mà tất cả múi giờ/)).toBeInTheDocument();
    });
  });

  it("shares the source zone and the list, never the date", async () => {
    open("?tz=Asia/Tokyo&zones=Europe/London,UTC");
    renderTool();
    setDate("2031-05-05 05:05");
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await user.click(screen.getByRole("button", { name: "Chia sẻ cài đặt" }));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    const url = new URL(writeText.mock.calls.at(-1)![0]);
    expect([...url.searchParams.keys()].sort()).toEqual(["tz", "zones"]);
    expect(url.searchParams.get("zones")).toBe("Europe/London,UTC");
    expect(url.href).not.toContain("2031");
  });
});
