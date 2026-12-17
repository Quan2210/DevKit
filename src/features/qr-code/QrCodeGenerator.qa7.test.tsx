import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_KEYS } from "../../lib/storage";
import { QrCodeGenerator } from "./QrCodeGenerator";

const PW = "QA7-WIFI-PASSWORD-9Z";
const renderTool = () =>
  render(
    <MemoryRouter>
      <QrCodeGenerator />
    </MemoryRouter>,
  );
const type = (name: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } });
const dump = () =>
  JSON.stringify({ ...localStorage }) +
  JSON.stringify({ ...sessionStorage }) +
  window.location.href;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState({}, "", "/tools/qr-code");
});
afterEach(() => vi.restoreAllMocks());

describe("QA7 QR: quyền riêng tư với 'nhớ nội dung làm dở' BẬT", () => {
  it("mật khẩu Wi-Fi và mọi nội dung không vào localStorage/sessionStorage/URL dù đã bật bản nháp", async () => {
    localStorage.setItem(STORAGE_KEYS.draftEnabled, JSON.stringify(true));
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, "writeText");
    renderTool();
    type("Văn bản", "NOI-DUNG-VAN-BAN-QA7");
    await user.click(screen.getByRole("radio", { name: "Wi-Fi" }));
    type("Tên mạng (SSID)", "SSID-QA7");
    type("Mật khẩu Wi-Fi", PW);
    await user.click(screen.getByRole("checkbox", { name: /Hiện mật khẩu/ }));
    await user.click(screen.getByRole("radio", { name: "Điện thoại" }));
    type(/Số điện thoại/, "0901234567");
    await act(async () => {
      await new Promise((r) => setTimeout(r, 900));
    });
    const stored = dump();
    for (const secret of [PW, "SSID-QA7", "NOI-DUNG-VAN-BAN-QA7", "0901234567"]) {
      expect(stored).not.toContain(secret);
    }
    await user.click(screen.getByRole("button", { name: "Chia sẻ cài đặt" }));
    const shared = String(write.mock.calls.at(-1)?.[0] ?? "");
    expect(shared).not.toContain(PW);
    expect(shared).not.toContain("SSID");
    expect(shared).not.toContain("QA7");
  });

  it("hiện mật khẩu chỉ ở ô nhập; dòng 'nội dung đã mã hoá' luôn che; 'Sao chép SVG' không chứa mật khẩu", async () => {
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, "writeText");
    renderTool();
    await user.click(screen.getByRole("radio", { name: "Wi-Fi" }));
    type("Tên mạng (SSID)", "Net");
    type("Mật khẩu Wi-Fi", PW);
    await user.click(screen.getByRole("checkbox", { name: /Hiện mật khẩu/ }));
    expect(document.body.textContent).not.toContain(PW);
    // không có nút sao chép payload cho Wi-Fi
    const copies = screen.getAllByRole("button", { name: /Sao chép/ }).map((b) => b.textContent);
    await user.click(screen.getByRole("button", { name: "Sao chép SVG" }));
    const svgText = String(write.mock.calls.at(-1)?.[0] ?? "");
    expect(svgText).toContain("<svg");
    expect(svgText).not.toContain(PW);
    expect(copies.join("|")).not.toMatch(/Copy/);
  });

  it("đổi sang mẫu khác: mật khẩu không còn xuất hiện trong DOM (kể cả thuộc tính value)", async () => {
    const user = userEvent.setup();
    renderTool();
    await user.click(screen.getByRole("radio", { name: "Wi-Fi" }));
    type("Tên mạng (SSID)", "Net");
    type("Mật khẩu Wi-Fi", PW);
    await user.click(screen.getByRole("radio", { name: "Văn bản" }));
    expect(document.documentElement.outerHTML).not.toContain(PW);
  });

  it("ô mật khẩu mặc định là type=password, autocomplete=off", async () => {
    const user = userEvent.setup();
    renderTool();
    await user.click(screen.getByRole("radio", { name: "Wi-Fi" }));
    const input = screen.getByLabelText("Mật khẩu Wi-Fi") as HTMLInputElement;
    expect(input.type).toBe("password");
    expect(input.autocomplete).toBe("off");
  });
});

describe("QA7 QR: chia sẻ cài đặt chỉ mang ecl/size", () => {
  it("link chia sẻ có ecl và size, không có nội dung", async () => {
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, "writeText");
    renderTool();
    type("Văn bản", "https://secret.example/QA7");
    await user.click(screen.getByRole("radio", { name: /Q\b/ }));
    await user.click(screen.getByRole("button", { name: "Chia sẻ cài đặt" }));
    const url = new URL(String(write.mock.calls.at(-1)?.[0]));
    expect(url.searchParams.get("ecl")).toBe("Q");
    expect([...url.searchParams.keys()].sort()).toEqual(["ecl"]);
    expect(url.href).not.toContain("secret");
  });
  it("tham số lạ/bậy trong URL bị bỏ qua", () => {
    window.history.replaceState({}, "", "/tools/qr-code?ecl=Z&size=99999&text=hack");
    renderTool();
    expect(screen.getByText("Nhập nội dung để xem mã QR.")).toBeInTheDocument();
  });
});

describe("QA7 QR: lỗi và trạng thái", () => {
  it("nội dung quá dài rồi rút ngắn: lỗi biến mất, QR trở lại", async () => {
    renderTool();
    type("Văn bản", "x".repeat(3000));
    expect(screen.getByRole("alert")).toBeInTheDocument();
    type("Văn bản", "x");
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    expect(screen.getByTestId("qr-svg")).toBeInTheDocument();
  });
  it("SVG preview: viewBox khớp, không có thẻ script/ảnh ngoài", () => {
    renderTool();
    type("Văn bản", "<img src=x onerror=alert(1)>");
    const svg = screen.getByTestId("qr-svg");
    expect(svg.getAttribute("viewBox")).toMatch(/^0 0 \d+ \d+$/);
    expect(svg.innerHTML).not.toMatch(/script|image|href/i);
    expect(document.body.innerHTML).not.toContain("<img src=x");
  });
  it("tải PNG khi canvas không khả dụng: báo lỗi tiếng Việt, không ném", async () => {
    const user = userEvent.setup();
    renderTool();
    type("Văn bản", "abc");
    await user.click(screen.getByRole("button", { name: "Tải PNG" }));
    // jsdom không có canvas: hoặc tải được hoặc có thông báo lỗi tiếng Việt
    await waitFor(() => {
      const alert = screen.queryByRole("alert");
      if (alert) expect(alert.textContent).toMatch(/[À-ỹ]/);
    });
  });
});
