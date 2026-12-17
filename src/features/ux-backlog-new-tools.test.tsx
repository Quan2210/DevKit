import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { CaseConverter } from "./case-converter/CaseConverter";
import { CronParser } from "./cron-parser/CronParser";
import { HashGenerator } from "./hash-generator/HashGenerator";
import { NumberBase } from "./number-base/NumberBase";
import { PasswordGenerator } from "./password-generator/PasswordGenerator";
import { RegexTester } from "./regex-tester/RegexTester";
import { UnixTimestamp } from "./unix-timestamp/UnixTimestamp";
import { UrlEncoder } from "./url-encoder/UrlEncoder";

const renderTool = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);
const change = (name: string, value: string) =>
  fireEvent.change(screen.getByRole("textbox", { name }), { target: { value } });
const row = (label: string) => within(screen.getByRole("group", { name: label }));
const statusText = () => document.querySelector('[data-region="status"]')?.textContent ?? "";

describe("A6 status bar is never empty", () => {
  it("Cron: empty, valid and invalid", () => {
    renderTool(<CronParser />);
    expect(statusText()).toContain("Chưa có biểu thức");
    change("Biểu thức cron", "0 9 * * 1-5");
    expect(statusText()).toContain("Hợp lệ");
    expect(statusText()).toContain("0 9 * * 1-5");
    change("Biểu thức cron", "65 * * * *");
    expect(statusText()).toContain("Không hợp lệ");
    expect(statusText()).toContain("1 lỗi");
  });

  it("Case: empty and with counts", () => {
    renderTool(<CaseConverter />);
    expect(statusText()).toContain("Chưa có văn bản");
    change("Văn bản", "xin chào\nthế giới");
    expect(statusText()).toContain("17 ký tự · 4 từ · 2 dòng");
  });

  it("Number Base: empty, value, invalid, size tab", async () => {
    const user = userEvent.setup();
    renderTool(<NumberBase />);
    expect(statusText()).toContain("Chưa có giá trị");
    change("Giá trị", "255");
    expect(statusText()).toContain("255 = 0xFF");
    change("Giá trị", "12z");
    expect(statusText()).toContain("Không hợp lệ");
    await user.click(screen.getByRole("radio", { name: "Đơn vị dung lượng" }));
    expect(statusText()).toContain("Chưa có giá trị");
    change("Số lượng", "1,5");
    expect(statusText()).toContain("1,5 GiB");
  });
});

describe("A7 Cron builder keeps working for out-of-range values", () => {
  it("keeps the builder, marks the field invalid and lists every error", () => {
    renderTool(<CronParser />);
    change("Biểu thức cron", "65 * * * *");
    expect(screen.queryByText("Sửa biểu thức cho đúng để dùng trình dựng.")).toBeNull();
    const minuteSelect = screen.getByRole("combobox", { name: "Phút" });
    expect(minuteSelect).toHaveAttribute("aria-invalid", "true");
    expect(
      screen.getByRole("textbox", { name: "Các giá trị, cách nhau bằng dấu phẩy" }),
    ).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("combobox", { name: "Giờ" })).not.toHaveAttribute("aria-invalid");
    expect(screen.getAllByText(/Phút phải từ 0 đến 59/).length).toBeGreaterThan(0);
  });

  it("shows all errors, not only the first, and the main field is invalid", () => {
    renderTool(<CronParser />);
    change("Biểu thức cron", "65 25 * * *");
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("2 lỗi");
    expect(alert).toHaveTextContent("Phút phải từ 0 đến 59");
    expect(alert).toHaveTextContent("Giờ phải từ 0 đến 23");
    expect(screen.getByRole("textbox", { name: "Biểu thức cron" })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });

  it("fixing the value in the builder clears the error", () => {
    renderTool(<CronParser />);
    change("Biểu thức cron", "65 * * * *");
    change("Các giá trị, cách nhau bằng dấu phẩy", "5");
    expect(
      (screen.getByRole("textbox", { name: "Biểu thức cron" }) as HTMLInputElement).value,
    ).toBe("5 * * * *");
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("B6 Cron presets menu", () => {
  it("opens at least 20rem wide, listing label and expression", async () => {
    const user = userEvent.setup();
    renderTool(<CronParser />);
    await user.click(screen.getByRole("button", { name: "Mẫu" }));
    const menu = screen.getByRole("menu");
    expect(menu.className).toContain("w-80");
    expect(menu.className).toContain("max-w-[calc(100vw-1.5rem)]");
    expect(within(menu).getAllByRole("menuitem").length).toBeGreaterThanOrEqual(5);
    await user.click(within(menu).getByRole("menuitem", { name: /Mỗi 15 phút/ }));
    expect(
      (screen.getByRole("textbox", { name: "Biểu thức cron" }) as HTMLInputElement).value,
    ).toBe("*/15 * * * *");
  });
});

describe("A8 Number Base", () => {
  it("shows an error for an out-of-range other base instead of dropping it", () => {
    renderTool(<NumberBase />);
    change("Giá trị", "255");
    const other = screen.getByRole("spinbutton", { name: "Cơ số khác (2–36)" });
    fireEvent.change(other, { target: { value: "40" } });
    expect(other).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Cơ số phải là số nguyên từ 2 đến 36.")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Cơ số 40" })).toBeNull();
    fireEvent.change(other, { target: { value: "" } });
    expect(screen.getByText("Cơ số phải là số nguyên từ 2 đến 36.")).toBeInTheDocument();
    fireEvent.change(other, { target: { value: "16" } });
    expect(screen.queryByText("Cơ số phải là số nguyên từ 2 đến 36.")).toBeNull();
    expect(row("Cơ số 16").getByText("FF")).toBeInTheDocument();
  });

  it("copies with 0x and 0b prefixes only when asked", async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    renderTool(<NumberBase />);
    change("Giá trị", "255");
    await user.click(row("Thập lục (16)").getByRole("button"));
    expect(writeText).toHaveBeenLastCalledWith("FF");
    await user.click(screen.getByRole("checkbox", { name: "Sao chép kèm tiền tố 0b, 0o, 0x" }));
    await user.click(row("Thập lục (16)").getByRole("button"));
    expect(writeText).toHaveBeenLastCalledWith("0xFF");
    await user.click(row("Nhị phân (2)").getByRole("button"));
    expect(writeText).toHaveBeenLastCalledWith("0b11111111");
    await user.click(row("Thập phân (10)").getByRole("button"));
    expect(writeText).toHaveBeenLastCalledWith("255");
  });

  it("shows the same number of decimals on every row of a size table", async () => {
    const user = userEvent.setup();
    renderTool(<NumberBase />);
    await user.click(screen.getByRole("radio", { name: "Đơn vị dung lượng" }));
    change("Số lượng", "1,5");
    const decimals = (label: string) =>
      (
        screen.getAllByRole("group", { name: label })[0]!.querySelector("code")!.textContent ?? ""
      ).split(",")[1]?.length ?? 0;
    const si = ["B", "KB", "MB", "GB", "TB"].map((label) => decimals(label));
    expect(new Set(si).size).toBe(1);
    expect(si[0]).toBeGreaterThan(0);
  });
});

describe("B2 Regex flag captions", () => {
  it("shows what each flag means next to the chips", () => {
    renderTool(<RegexTester />);
    const captions = screen.getByTestId("regex-flag-captions");
    for (const text of ["mọi match", "bỏ phân biệt hoa thường", "vị trí nhóm", "sticky"]) {
      expect(captions).toHaveTextContent(text);
    }
    expect(captions.querySelectorAll("li")).toHaveLength(7);
  });
});

describe("B3 URL parse view", () => {
  const parse = async (url: string) => {
    const user = userEvent.setup();
    renderTool(<UrlEncoder />);
    await user.click(screen.getByRole("radio", { name: "Phân tích URL" }));
    fireEvent.change(screen.getByRole("textbox", { name: "URL" }), {
      target: { value: url },
    });
    return user;
  };

  it("shows the decoded path and fragment, and says 'thông tin đăng nhập'", async () => {
    await parse("https://u:p@x.com/xin%20ch%C3%A0o?a=1#m%E1%BB%A5c");
    expect(row("Đường dẫn (đã giải mã)").getByText("/xin chào")).toBeInTheDocument();
    expect(row("Hash (đã giải mã)").getByText("mục")).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent("thông tin đăng nhập");
    expect(screen.getByRole("note")).not.toHaveTextContent("credential");
  });

  it("puts the rebuilt URL above the params table and keeps a bare flag bare", async () => {
    const user = await parse("https://x.com/p?flag&a=1");
    await user.click(screen.getByRole("button", { name: /Thêm tham số/ }));
    const rebuilt = screen.getByRole("group", { name: "URL dựng lại" });
    expect(rebuilt).toHaveTextContent("https://x.com/p?flag&a=1");
    const table = screen.getAllByRole("textbox", { name: /Khoá/ })[0]!;
    expect(rebuilt.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("the swap button is not styled as primary", () => {
    renderTool(<UrlEncoder />);
    const swap = screen.getByRole("button", { name: "Đổi chiều" });
    expect(swap.className).not.toContain("bg-primary");
  });
});

describe("B4 Hash compare", () => {
  it("puts the compare box between the input and the results", () => {
    renderTool(<HashGenerator />);
    const compare = screen.getByRole("textbox", { name: "So sánh với hash khác" });
    const input = screen.getByRole("textbox", { name: "Văn bản cần băm" });
    const results = screen.getByRole("heading", { name: "Kết quả" });
    expect(input.compareDocumentPosition(compare) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      compare.compareDocumentPosition(results) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("highlights only the matching row", async () => {
    renderTool(<HashGenerator />);
    change("Văn bản cần băm", "abc");
    await waitFor(() =>
      expect(screen.getByText("900150983cd24fb0d6963f7d28e17f72")).toBeInTheDocument(),
    );
    change("So sánh với hash khác", "900150983CD24FB0D6963F7D28E17F72");
    await waitFor(() => expect(document.querySelectorAll("[data-match]")).toHaveLength(1));
    expect(
      within(document.querySelector("[data-match]") as HTMLElement).getByText("MD5"),
    ).toBeInTheDocument();
    expect(
      within(document.querySelector("[data-match]") as HTMLElement).getByText("Khớp"),
    ).toBeInTheDocument();
    change("So sánh với hash khác", "");
    await waitFor(() => expect(document.querySelectorAll("[data-match]")).toHaveLength(0));
  });

  it("shows SHA-3 and CRC32 rows", async () => {
    renderTool(<HashGenerator />);
    change("Văn bản cần băm", "abc");
    await waitFor(() => expect(row("CRC32").getByText("352441c2")).toBeInTheDocument());
    expect(
      row("SHA3-256").getByText("3a985da74fe225b2045c172d6bd390bd855f086e3e9d525b46bfe24511431532"),
    ).toBeInTheDocument();
    for (const label of ["SHA3-224", "SHA3-384", "SHA3-512"]) {
      expect(screen.getByRole("group", { name: label })).toBeInTheDocument();
    }
  });
});

describe("B5 Password length and hidden copy", () => {
  it("has a slider and presets that set the length", async () => {
    const user = userEvent.setup();
    renderTool(<PasswordGenerator />);
    const slider = await screen.findByRole("slider", { name: "Thanh trượt độ dài" });
    fireEvent.change(slider, { target: { value: "40" } });
    expect((screen.getByRole("spinbutton", { name: "Độ dài" }) as HTMLInputElement).value).toBe(
      "40",
    );
    for (const preset of ["16", "24", "32", "64"]) {
      await user.click(
        within(screen.getByRole("group", { name: "Độ dài đặt sẵn" })).getByRole("button", {
          name: preset,
        }),
      );
      expect((screen.getByRole("spinbutton", { name: "Độ dài" }) as HTMLInputElement).value).toBe(
        preset,
      );
    }
  });

  it("warns before copying all while values are hidden", async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    renderTool(<PasswordGenerator />);
    await screen.findByRole("list", { name: "Giá trị đã tạo" });
    // Visible: copies straight away.
    await user.click(screen.getByRole("button", { name: "Sao chép tất cả" }));
    expect(writeText).toHaveBeenCalledTimes(1);
    writeText.mockClear();
    await user.click(screen.getByRole("checkbox", { name: /Ẩn giá trị/ }));
    await user.click(screen.getByRole("button", { name: "Sao chép tất cả" }));
    expect(writeText).not.toHaveBeenCalled();
    expect(
      screen
        .getAllByRole("note")
        .map((n) => n.textContent)
        .join(" "),
    ).toContain("sao chép toàn bộ dạng chữ rõ");
    await user.click(screen.getByRole("button", { name: "Vẫn sao chép tất cả" }));
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0]![0]).toMatch(/\S/);
  });
});

describe("D4 Unix Timestamp zone chips and code copy", () => {
  it("sets the zone from a chip", async () => {
    const user = userEvent.setup();
    renderTool(<UnixTimestamp />);
    const group = screen.getByRole("group", { name: "Múi giờ thường dùng" });
    await user.click(within(group).getByRole("button", { name: "Hà Nội" }));
    expect((screen.getByRole("combobox", { name: "Múi giờ" }) as HTMLInputElement).value).toBe(
      "Asia/Ho_Chi_Minh",
    );
    expect(within(group).getByRole("button", { name: "Hà Nội" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await user.click(within(group).getByRole("button", { name: "UTC" }));
    expect((screen.getByRole("combobox", { name: "Múi giờ" }) as HTMLInputElement).value).toBe(
      "UTC",
    );
  });

  it("copies the instant as JS, Python, SQL and Go", async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    renderTool(<UnixTimestamp />);
    change("Timestamp", "1700000000");
    const expected: Array<[string, string]> = [
      ["JavaScript", "new Date(1700000000000)"],
      ["Python", "datetime.fromtimestamp(1700000000, tz=timezone.utc)"],
      ["SQL (PostgreSQL)", "to_timestamp(1700000000)"],
      ["Go", "time.Unix(1700000000, 0).UTC()"],
    ];
    for (const [label, code] of expected) {
      await user.click(screen.getByRole("button", { name: "Sao chép dạng mã" }));
      await user.click(screen.getByRole("menuitem", { name: label }));
      expect(writeText).toHaveBeenLastCalledWith(code);
    }
  });
});
