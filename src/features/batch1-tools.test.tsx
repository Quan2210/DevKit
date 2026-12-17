import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { HashGenerator } from "./hash-generator/HashGenerator";
import { UnixTimestamp } from "./unix-timestamp/UnixTimestamp";
import { UrlEncoder } from "./url-encoder/UrlEncoder";

// CodeMirror needs real layout; the editor behaviour is covered in the browser, so use a textarea here.
vi.mock("../components/editors/CodeEditor", () => ({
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

const renderTool = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);
const type = (name: string, value: string) =>
  fireEvent.change(screen.getByRole(name === "Múi giờ" ? "combobox" : "textbox", { name }), {
    target: { value },
  });
const valueOf = (name: string) =>
  (screen.getByRole("textbox", { name }) as HTMLInputElement | HTMLTextAreaElement).value;
const row = (label: string) => within(screen.getByRole("group", { name: label }));

describe("Unix Timestamp tool", () => {
  it("shows every representation of a typed timestamp and fills the date field", async () => {
    renderTool(<UnixTimestamp />);
    type("Múi giờ", "Asia/Ho_Chi_Minh");
    type("Timestamp", "1700000000");
    expect(row("ISO 8601 (UTC)").getByText("2023-11-14T22:13:20Z")).toBeInTheDocument();
    expect(
      row("Múi giờ Asia/Ho_Chi_Minh").getByText("2023-11-15T05:13:20+07:00"),
    ).toBeInTheDocument();
    expect(row("RFC 2822").getByText("Tue, 14 Nov 2023 22:13:20 +0000")).toBeInTheDocument();
    expect(row("Mili-giây").getByText("1700000000000")).toBeInTheDocument();
    expect(valueOf("Ngày giờ")).toBe("2023-11-15 05:13:20");
    expect(screen.getByText("Đã nhận là giây")).toBeInTheDocument();
  });

  it("goes the other way: a date in the chosen zone fills the timestamp", () => {
    renderTool(<UnixTimestamp />);
    type("Múi giờ", "Asia/Ho_Chi_Minh");
    type("Ngày giờ", "2023-11-15 05:13:20");
    expect(valueOf("Timestamp")).toBe("1700000000");
    expect(row("ISO 8601 (UTC)").getByText("2023-11-14T22:13:20Z")).toBeInTheDocument();
  });

  it("says what is wrong instead of failing silently", () => {
    renderTool(<UnixTimestamp />);
    type("Timestamp", "abc");
    expect(screen.getByRole("alert")).toHaveTextContent("Không phải số");
    type("Múi giờ", "Mars/Olympus");
    expect(screen.getByText(/Múi giờ không hợp lệ/)).toBeInTheDocument();
  });

  it("warns when a wall time does not exist in the zone", () => {
    renderTool(<UnixTimestamp />);
    type("Múi giờ", "America/New_York");
    type("Ngày giờ", "2024-03-10 02:30:00");
    expect(screen.getByRole("note")).toHaveTextContent("không tồn tại");
    expect(valueOf("Timestamp")).toBe("1710055800");
  });

  it("converts a batch and computes a difference", () => {
    renderTool(<UnixTimestamp />);
    type("Danh sách timestamp", "1700000000\nabc\n0");
    const table = screen.getByRole("table", { name: "Kết quả hàng loạt" });
    expect(within(table).getByText("2023-11-14T22:13:20Z")).toBeInTheDocument();
    expect(within(table).getByText("1970-01-01T00:00:00Z")).toBeInTheDocument();
    expect(screen.getByText("1 dòng không đọc được.")).toBeInTheDocument();

    type("Thời điểm bắt đầu", "0");
    type("Thời điểm kết thúc", "93784");
    expect(row("Khoảng cách").getByText("1 ngày 2 giờ 3 phút 4 giây")).toBeInTheDocument();
  });
});

describe("URL tool", () => {
  it("encodes live in the chosen kind and decodes after switching mode", async () => {
    const user = userEvent.setup();
    renderTool(<UrlEncoder />);
    type("Ô nhập", "a b&c=d");
    await waitFor(() => expect(valueOf("Kết quả")).toBe("a%20b%26c%3Dd"));
    await user.click(screen.getByRole("radio", { name: "Form" }));
    await waitFor(() => expect(valueOf("Kết quả")).toBe("a+b%26c%3Dd"));
    await user.click(screen.getByRole("radio", { name: "Giải mã" }));
    type("Ô nhập", "xin%20ch%C3%A0o");
    await waitFor(() => expect(valueOf("Kết quả")).toBe("xin chào"));
    await user.click(screen.getByRole("radio", { name: "Cả URL" }));
    type("Ô nhập", "a%2Fb%20c");
    await waitFor(() => expect(valueOf("Kết quả")).toBe("a%2Fb c"));
    await user.click(screen.getByRole("radio", { name: "Component" }));
    await waitFor(() => expect(valueOf("Kết quả")).toBe("a/b c"));
  });

  it("reports a bad escape with its position and keeps going", async () => {
    const user = userEvent.setup();
    renderTool(<UrlEncoder />);
    await user.click(screen.getByRole("radio", { name: "Giải mã" }));
    type("Ô nhập", "ab%zz");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Dòng 1, cột 3"));
  });

  it("offers one more decode when the text looks encoded twice", async () => {
    const user = userEvent.setup();
    renderTool(<UrlEncoder />);
    await user.click(screen.getByRole("radio", { name: "Giải mã" }));
    type("Ô nhập", "a%2520b");
    await waitFor(() => expect(valueOf("Kết quả")).toBe("a%20b"));
    await user.click(screen.getByRole("button", { name: "Giải mã thêm một lần" }));
    expect(valueOf("Ô nhập")).toBe("a%20b");
    await waitFor(() => expect(valueOf("Kết quả")).toBe("a b"));
  });

  it("parses a URL, keeps repeated keys and rebuilds it after an edit", async () => {
    const user = userEvent.setup();
    renderTool(<UrlEncoder />);
    await user.click(screen.getByRole("radio", { name: "Phân tích URL" }));
    type("URL", "https://example.com:8080/a/b?x=1&x=2#top");
    expect(row("Host").getByText("example.com")).toBeInTheDocument();
    expect(row("Cổng").getByText("8080")).toBeInTheDocument();
    expect(row("Hash").getByText("top")).toBeInTheDocument();
    const keys = screen.getAllByRole("textbox", { name: /^Khoá/ });
    expect(keys.map((input) => (input as HTMLInputElement).value)).toEqual(["x", "x"]);
    expect(screen.queryByRole("group", { name: "URL dựng lại" })).not.toBeInTheDocument();

    fireEvent.change(screen.getByRole("textbox", { name: "Giá trị (tham số 2)" }), {
      target: { value: "a b" },
    });
    expect(
      row("URL dựng lại").getByText("https://example.com:8080/a/b?x=1&x=a%20b#top"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Xóa tham số 1" }));
    expect(
      row("URL dựng lại").getByText("https://example.com:8080/a/b?x=a%20b#top"),
    ).toBeInTheDocument();
  });

  it("explains a relative URL and warns about credentials", async () => {
    const user = userEvent.setup();
    renderTool(<UrlEncoder />);
    await user.click(screen.getByRole("radio", { name: "Phân tích URL" }));
    type("URL", "/path?x=1");
    expect(screen.getByRole("alert")).toHaveTextContent("URL tuyệt đối");
    type("URL", "https://me:secret@example.com/");
    expect(screen.getByRole("note")).toHaveTextContent("thông tin đăng nhập");
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});

describe("Hash tool", () => {
  it("computes every algorithm for typed text", async () => {
    renderTool(<HashGenerator />);
    type("Văn bản cần băm", "abc");
    await waitFor(() =>
      expect(row("MD5").getByText("900150983cd24fb0d6963f7d28e17f72")).toBeInTheDocument(),
    );
    expect(
      row("SHA-256").getByText("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"),
    ).toBeInTheDocument();
    expect(row("SHA-1").getByText("Không dùng cho bảo mật")).toBeInTheDocument();
  });

  it("switches the output format and compares a pasted hash", async () => {
    const user = userEvent.setup();
    renderTool(<HashGenerator />);
    type("Văn bản cần băm", "abc");
    await waitFor(() => expect(row("MD5").getByText(/^9001/)).toBeInTheDocument());
    await user.click(screen.getByRole("radio", { name: "HEX hoa" }));
    expect(row("MD5").getByText("900150983CD24FB0D6963F7D28E17F72")).toBeInTheDocument();
    type("So sánh với hash khác", "900150983cd24fb0d6963f7d28e17f72");
    expect(screen.getByText("Khớp MD5")).toBeInTheDocument();
    type("So sánh với hash khác", "0".repeat(32));
    expect(screen.getByText(/Độ dài khớp MD5 nhưng giá trị khác/)).toBeInTheDocument();
  });

  it("computes HMAC with a text key and rejects a bad hex key", async () => {
    const user = userEvent.setup();
    renderTool(<HashGenerator />);
    type("Văn bản cần băm", "The quick brown fox jumps over the lazy dog");
    await user.click(screen.getByRole("checkbox", { name: "HMAC" }));
    expect(screen.getByText("Nhập khoá để tính HMAC.", { selector: "p" })).toBeInTheDocument();
    type("Khoá", "key");
    await waitFor(() =>
      expect(
        row("SHA-256").getByText(
          "f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8",
        ),
      ).toBeInTheDocument(),
    );
    await user.click(screen.getByRole("radio", { name: "Hex" }));
    type("Khoá", "zz");
    await waitFor(() => expect(screen.getByText(/Khoá hex không hợp lệ/)).toBeInTheDocument());
  });

  it("hashes a chosen file", async () => {
    const user = userEvent.setup();
    renderTool(<HashGenerator />);
    await user.click(screen.getByRole("radio", { name: "Tệp" }));
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(input, new File(["abc"], "abc.txt", { type: "text/plain" }));
    await waitFor(() =>
      expect(row("MD5").getByText("900150983cd24fb0d6963f7d28e17f72")).toBeInTheDocument(),
    );
    expect(screen.getByText("abc.txt (3 B)")).toBeInTheDocument();
  });
});
