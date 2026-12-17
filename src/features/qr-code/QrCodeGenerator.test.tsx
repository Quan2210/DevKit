import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QrCodeGenerator } from "./QrCodeGenerator";

const renderTool = () =>
  render(
    <MemoryRouter>
      <QrCodeGenerator />
    </MemoryRouter>,
  );
const type = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState({}, "", "/tools/qr-code");
});

describe("QR Code Generator", () => {
  it("shows a hint first and a QR code once there is content", () => {
    renderTool();
    expect(screen.getByText("Nhập nội dung để xem mã QR.")).toBeInTheDocument();
    type("Văn bản", "https://example.com");
    expect(screen.getByTestId("qr-svg")).toBeInTheDocument();
    expect(screen.getByText(/Phiên bản 2 \(25×25 module\)/)).toBeInTheDocument();
    expect(screen.getByText("Tải SVG")).toBeInTheDocument();
  });

  it("reports content that is too large with the maximum", () => {
    renderTool();
    type("Văn bản", "x".repeat(3000));
    expect(screen.getByRole("alert")).toHaveTextContent("tối đa 2331 byte ở mức sửa lỗi M");
    expect(screen.queryByTestId("qr-svg")).not.toBeInTheDocument();
  });

  it("warns about inverted colours", () => {
    renderTool();
    type("Văn bản", "abc");
    fireEvent.change(screen.getByLabelText(/Màu mã/), { target: { value: "#ffffff" } });
    fireEvent.change(screen.getByLabelText(/Màu nền/), { target: { value: "#000000" } });
    const notes = screen.getAllByRole("note").map((note) => note.textContent ?? "");
    expect(notes.some((text) => text.includes("Mã sáng trên nền tối"))).toBe(true);
  });

  it("builds a Wi-Fi string and never writes the password anywhere", async () => {
    const user = userEvent.setup();
    renderTool();
    await user.click(screen.getByRole("radio", { name: "Wi-Fi" }));
    type("Tên mạng (SSID)", "Nha;Tro");
    type("Mật khẩu Wi-Fi", "SUPER-SECRET-pw");
    // the preview line masks the password
    expect(screen.getByText("WIFI:T:WPA;S:Nha\\;Tro;P:••••••••;;")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("SUPER-SECRET-pw");
    for (const store of [localStorage, sessionStorage]) {
      expect(JSON.stringify({ ...store })).not.toContain("SUPER-SECRET");
    }
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await user.click(screen.getByRole("button", { name: "Chia sẻ cài đặt" }));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    const url = writeText.mock.calls.at(-1)![0];
    expect(url).not.toContain("SECRET");
    expect(url).not.toContain("Nha");
  });

  it("shares only the level and the size", async () => {
    const user = userEvent.setup();
    window.history.replaceState({}, "", "/tools/qr-code?ecl=H&size=320&text=leak");
    renderTool();
    type("Văn bản", "private text");
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await user.click(screen.getByRole("button", { name: "Chia sẻ cài đặt" }));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    const url = new URL(writeText.mock.calls.at(-1)![0]);
    expect([...url.searchParams.keys()].sort()).toEqual(["ecl", "size"]);
    expect(url.searchParams.get("ecl")).toBe("H");
    expect(url.searchParams.get("size")).toBe("320");
  });
});
