import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { CaseConverter } from "./case-converter/CaseConverter";
import { NumberBase } from "./number-base/NumberBase";
import { PasswordGenerator } from "./password-generator/PasswordGenerator";

const renderTool = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);
const type = (name: string, value: string) =>
  fireEvent.change(screen.getByRole("textbox", { name }), { target: { value } });
const valueOfText = (name: string) =>
  (screen.getByRole("textbox", { name }) as HTMLInputElement).value;
const row = (label: string) => within(screen.getByRole("group", { name: label }));

describe("Case Converter", () => {
  it("shows every style for the typed text", () => {
    renderTool(<CaseConverter />);
    type("Văn bản", "HTTPServerError");
    expect(row("snake_case").getByText("http_server_error")).toBeInTheDocument();
    expect(row("camelCase").getByText("httpServerError")).toBeInTheDocument();
    expect(row("CONSTANT_CASE").getByText("HTTP_SERVER_ERROR")).toBeInTheDocument();
    expect(row("slug").getByText("http-server-error")).toBeInTheDocument();
  });

  it("makes slugs from Vietnamese", () => {
    renderTool(<CaseConverter />);
    type("Văn bản", "Xin chào thế giới");
    expect(row("slug").getByText("xin-chao-the-gioi")).toBeInTheDocument();
  });

  it("converts each line on its own and keeps blank lines", async () => {
    const user = userEvent.setup();
    renderTool(<CaseConverter />);
    type("Văn bản", "hello world\n\nfoo bar");
    expect(row("snake_case").getByText(/hello_world_foo_bar/)).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: "Từng dòng riêng" }));
    const code = row("snake_case").getByText(/hello_world/);
    expect(code.textContent).toBe("hello_world\n\nfoo_bar");
  });
});

describe("Number Base", () => {
  it("converts to the four bases and detects a prefix", () => {
    renderTool(<NumberBase />);
    type("Giá trị", "0xFF");
    expect(row("Nhị phân (2)").getByText("1111 1111")).toBeInTheDocument();
    expect(row("Bát phân (8)").getByText("377")).toBeInTheDocument();
    expect(row("Thập phân (10)").getByText("255")).toBeInTheDocument();
    expect(row("Thập lục (16)").getByText("FF")).toBeInTheDocument();
    expect(screen.getByText("Đã nhận theo tiền tố: cơ số 16")).toBeInTheDocument();
  });

  it("shows two's complement for negatives in the chosen width", async () => {
    const user = userEvent.setup();
    renderTool(<NumberBase />);
    type("Giá trị", "-1");
    await user.selectOptions(screen.getByRole("combobox", { name: "Độ rộng bù hai" }), "8");
    expect(row("Bù hai 8 bit, thập lục").getByText("FF")).toBeInTheDocument();
    type("Giá trị", "-200");
    expect(row("Bù hai 8 bit, thập lục").getByText("Không vừa trong 8 bit")).toBeInTheDocument();
  });

  it("points at an invalid digit and refuses decimals", async () => {
    const user = userEvent.setup();
    renderTool(<NumberBase />);
    await user.selectOptions(screen.getByRole("combobox", { name: "Cơ số đầu vào" }), "16");
    type("Giá trị", "12G");
    expect(screen.getByRole("alert")).toHaveTextContent("Ký tự G không hợp lệ ở cơ số 16");
    type("Giá trị", "0.1");
    expect(screen.getByRole("alert")).toHaveTextContent("số nguyên");
  });

  it("reads out each bit", () => {
    renderTool(<NumberBase />);
    type("Giá trị", "5");
    expect(screen.getByRole("img", { name: "bit 0 = 1" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "bit 1 = 0" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "bit 2 = 1" })).toBeInTheDocument();
  });

  it("converts data sizes exactly", async () => {
    const user = userEvent.setup();
    renderTool(<NumberBase />);
    await user.click(screen.getByRole("radio", { name: "Đơn vị dung lượng" }));
    type("Số lượng", "1");
    // Default unit is GiB; the byte row appears in both systems.
    expect(screen.getAllByText(/^1\.073\.741\.824(,0+)?$/).length).toBeGreaterThan(0);
    await user.selectOptions(screen.getByRole("combobox", { name: "Đơn vị gốc" }), "GB");
    expect(screen.getAllByText(/^1\.000\.000\.000(,0+)?$/).length).toBeGreaterThan(0);
  });
});

describe("Number Base sample and clear", () => {
  it("fills a sample on each tab and clears it", async () => {
    const user = userEvent.setup();
    renderTool(<NumberBase />);
    expect(screen.getByRole("button", { name: "Xóa" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Mẫu" }));
    expect(row("Thập phân (10)").getByText("-255")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Xóa" }));
    expect(screen.getByText("Nhập một số để xem các cơ số.")).toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "Đơn vị dung lượng" }));
    await user.click(screen.getByRole("button", { name: "Mẫu" }));
    expect(valueOfText("Số lượng")).toBe("1,5");
  });
});

describe("Password Generator", () => {
  it("makes passwords of the chosen length from the chosen groups", async () => {
    const user = userEvent.setup();
    renderTool(<PasswordGenerator />);
    const list = await screen.findByRole("list", { name: "Giá trị đã tạo" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(5);
    for (const item of within(list).getAllByRole("listitem")) {
      expect(item.querySelector("code")!.textContent).toHaveLength(20);
    }
    await user.click(screen.getByRole("checkbox", { name: "Ký hiệu !@#" }));
    await user.click(screen.getByRole("checkbox", { name: "Chữ hoa A–Z" }));
    await user.click(screen.getByRole("checkbox", { name: "Chữ số 0–9" }));
    for (const item of within(screen.getByRole("list", { name: "Giá trị đã tạo" })).getAllByRole(
      "listitem",
    )) {
      expect(item.querySelector("code")!.textContent).toMatch(/^[a-z]{20}$/);
    }
    expect(screen.getByText(/Entropy ≈ 94 bit/)).toBeInTheDocument();
  });

  it("explains why it cannot generate when no group is chosen", async () => {
    const user = userEvent.setup();
    renderTool(<PasswordGenerator />);
    await screen.findByRole("list", { name: "Giá trị đã tạo" });
    for (const name of ["Chữ thường a–z", "Chữ hoa A–Z", "Chữ số 0–9", "Ký hiệu !@#"]) {
      await user.click(screen.getByRole("checkbox", { name }));
    }
    expect(screen.getByRole("alert")).toHaveTextContent("Chọn ít nhất một nhóm ký tự");
  });

  it("draws again when the button is pressed", async () => {
    const user = userEvent.setup();
    renderTool(<PasswordGenerator />);
    const first = (await screen.findAllByRole("listitem")).map((li) => li.textContent);
    await user.click(screen.getByRole("button", { name: "Tạo mật khẩu" }));
    const second = screen.getAllByRole("listitem").map((li) => li.textContent);
    expect(second).not.toEqual(first);
  });

  it("makes a passphrase from the EFF list and credits it", async () => {
    const user = userEvent.setup();
    renderTool(<PasswordGenerator />);
    await user.click(screen.getByRole("radio", { name: "Passphrase" }));
    const list = await screen.findByRole("list", { name: "Giá trị đã tạo" }, { timeout: 5000 });
    for (const item of within(list).getAllByRole("listitem")) {
      expect(item.querySelector("code")!.textContent!.split("-")).toHaveLength(6);
    }
    expect(screen.getAllByText(/EFF Long Wordlist/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Entropy ≈ 78 bit/)).toBeInTheDocument();
  });

  it("makes hex strings and hides values on request", async () => {
    const user = userEvent.setup();
    renderTool(<PasswordGenerator />);
    await user.click(screen.getByRole("radio", { name: "Chuỗi ngẫu nhiên" }));
    await waitFor(() => {
      const items = screen.getAllByRole("listitem");
      expect(items[0]!.querySelector("code")!.textContent).toMatch(/^[0-9a-f]{32}$/);
    });
    await user.click(screen.getByRole("checkbox", { name: /Ẩn giá trị/ }));
    expect(screen.getAllByText(/đang ẩn/).length).toBe(5);
  });

  it("hides and shows one value at a time", async () => {
    const user = userEvent.setup();
    renderTool(<PasswordGenerator />);
    await screen.findByRole("list", { name: "Giá trị đã tạo" });
    const first = screen.getAllByRole("listitem")[0]!.querySelector("code")!.textContent!;
    await user.click(screen.getByRole("button", { name: "Ẩn giá trị 1" }));
    expect(screen.getAllByRole("listitem")[0]!.querySelector("code")!.textContent).toMatch(
      /đang ẩn/,
    );
    expect(screen.getAllByRole("listitem")[1]!.querySelector("code")!.textContent).not.toMatch(
      /đang ẩn/,
    );
    await user.click(screen.getByRole("button", { name: "Hiện giá trị 1" }));
    expect(screen.getAllByRole("listitem")[0]!.querySelector("code")!.textContent).toBe(first);
  });

  it("keeps nothing in storage or the URL", async () => {
    renderTool(<PasswordGenerator />);
    const first = (await screen.findAllByRole("listitem"))[0]!.textContent!;
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(first);
    expect(location.href).not.toContain(first);
  });
});
