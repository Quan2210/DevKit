/** UX backlog (data/encoding tools): A4, D1, D2, D3 at component level. */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { Base64Tool } from "./base64/Base64Tool";
import { JwtDecoder } from "./jwt-decoder/JwtDecoder";
import { UuidGenerator } from "./uuid-generator/UuidGenerator";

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

describe("A4 Base64 swap never flashes a stale error", () => {
  it("shows no alert in the render right after Đổi chiều", async () => {
    const user = userEvent.setup();
    renderTool(<Base64Tool />);
    fireEvent.change(screen.getByRole("textbox", { name: "Ô nhập" }), {
      target: { value: "Xin chào" },
    });
    await waitFor(() =>
      expect((screen.getByRole("textbox", { name: "Kết quả" }) as HTMLTextAreaElement).value).toBe(
        "WGluIGNow6Bv",
      ),
    );
    // Record every committed state of the alert region while swapping.
    const seen: boolean[] = [];
    const observer = new MutationObserver(() => seen.push(screen.queryByRole("alert") !== null));
    observer.observe(document.body, { childList: true, subtree: true });
    await user.click(screen.getByRole("button", { name: "Đổi chiều" }));
    observer.disconnect();
    expect(seen.some(Boolean)).toBe(false);
    expect(screen.queryByRole("alert")).toBeNull();
    await waitFor(() =>
      expect((screen.getByRole("textbox", { name: "Kết quả" }) as HTMLTextAreaElement).value).toBe(
        "Xin chào",
      ),
    );
  });
});

describe("D3 Base64 files", () => {
  it("encodes a picked file and decodes a PNG data URI into a preview", async () => {
    const user = userEvent.setup();
    renderTool(<Base64Tool />);
    await user.click(screen.getByRole("radio", { name: "Tệp / ảnh" }));
    const file = new File([new Uint8Array([0x68, 0x69])], "hi.txt", { type: "text/plain" });
    // jsdom has no File.arrayBuffer in some versions: provide it.
    if (!file.arrayBuffer) file.arrayBuffer = async () => new Uint8Array([0x68, 0x69]).buffer;
    await user.upload(screen.getByLabelText("Chọn tệp…", { selector: "input" }), file);
    await waitFor(() =>
      expect(
        (screen.getByRole("textbox", { name: "Base64 của tệp" }) as HTMLTextAreaElement).value,
      ).toBe("aGk="),
    );
    await user.click(screen.getByRole("checkbox", { name: "Xuất dạng data URI" }));
    expect(
      (screen.getByRole("textbox", { name: "Base64 của tệp" }) as HTMLTextAreaElement).value,
    ).toBe("data:text/plain;base64,aGk=");

    await user.click(screen.getByRole("radio", { name: "Giải mã" }));
    const png =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
    fireEvent.change(screen.getByRole("textbox", { name: "Base64 hoặc data URI" }), {
      target: { value: png },
    });
    expect(screen.getByRole("img", { name: "Ảnh giải mã từ Base64" })).toHaveAttribute("src", png);
    expect(screen.getByRole("button", { name: "Tải tệp" })).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Base64 hoặc data URI" }), {
      target: { value: "@@@" },
    });
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });
});

const b64u = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");

describe("D1 JWT", () => {
  const token = `${b64u({ alg: "HS256", typ: "JWT" })}.${b64u({ iss: "me", sub: "42", jti: "x" })}.sig`;
  it("copies each segment and explains registered claims", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    renderTool(<JwtDecoder />);
    fireEvent.change(screen.getByRole("textbox", { name: "Token JWT" }), {
      target: { value: token },
    });
    await user.click(screen.getByRole("button", { name: "Sao chép đoạn 2 (Base64URL)" }));
    expect(writeText).toHaveBeenLastCalledWith(token.split(".")[1]);
    expect(screen.getByText("Ý nghĩa các claim")).toBeInTheDocument();
    expect(screen.getByText("Bên phát hành token (issuer).")).toBeInTheDocument();
    expect(screen.getByText("Nhập khóa để kiểm tra chữ ký.")).toBeInTheDocument();
  });
  it("warns for alg none and hides the key box", () => {
    renderTool(<JwtDecoder />);
    fireEvent.change(screen.getByRole("textbox", { name: "Token JWT" }), {
      target: { value: `${b64u({ alg: "none" })}.${b64u({ sub: "1" })}.` },
    });
    expect(screen.getByText(/alg là “none”/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Secret (HMAC)")).toBeNull();
  });
  it("verifies an HS256 token with the typed secret and reports a wrong one", async () => {
    renderTool(<JwtDecoder />);
    fireEvent.change(screen.getByRole("textbox", { name: "Token JWT" }), {
      target: {
        value:
          "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c",
      },
    });
    fireEvent.change(screen.getByLabelText("Secret (HMAC)"), {
      target: { value: "your-256-bit-secret" },
    });
    expect(await screen.findAllByText(/Chữ ký khớp với khóa \(HS256\)/)).not.toHaveLength(0);
    fireEvent.change(screen.getByLabelText("Secret (HMAC)"), { target: { value: "wrong" } });
    expect(await screen.findAllByText(/Chữ ký KHÔNG khớp/)).not.toHaveLength(0);
  });
});

describe("D2 UUID", () => {
  it("switches kind, applies format options and validates pasted ids", async () => {
    const user = userEvent.setup();
    renderTool(<UuidGenerator />);
    await user.click(screen.getByRole("radio", { name: "UUID v7" }));
    const first = screen.getByRole("list", { name: "Danh sách UUID" }).querySelector("code")!;
    expect(first.textContent).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab]/);
    await user.click(screen.getByRole("checkbox", { name: "Viết hoa" }));
    await user.click(screen.getByRole("checkbox", { name: "Bỏ dấu gạch" }));
    await user.click(screen.getByRole("checkbox", { name: "Ngoặc nhọn { }" }));
    expect(
      screen.getByRole("list", { name: "Danh sách UUID" }).querySelector("code")!.textContent,
    ).toMatch(/^\{[0-9A-F]{32}\}$/);
    await user.click(screen.getByRole("radio", { name: "ULID" }));
    expect(
      screen.getByRole("list", { name: "Danh sách UUID" }).querySelector("code")!.textContent,
    ).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);

    fireEvent.change(screen.getByLabelText("Dán UUID hoặc ULID để kiểm tra"), {
      target: { value: "550e8400-e29b-41d4-a716-446655440000" },
    });
    expect(screen.getByText("Hợp lệ: UUID phiên bản 4")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Dán UUID hoặc ULID để kiểm tra"), {
      target: { value: "nope" },
    });
    expect(screen.getByText(/Không hợp lệ: cần dạng 8-4-4-4-12/)).toBeInTheDocument();
  });
});

describe("D6 JSON repair notice and TypeScript", () => {
  it("previews and applies a repair only when the user asks", async () => {
    const user = userEvent.setup();
    const onReplace = vi.fn();
    const { JsonExtras } = await import("./json-formatter/JsonExtras");
    renderTool(<JsonExtras text={"{a: 'x',}"} onReplace={onReplace} />);
    expect(screen.getByText(/Có thể sửa JSON này tự động \(3 chỗ\)/)).toBeInTheDocument();
    expect(onReplace).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Xem thay đổi" }));
    expect(screen.getByText("- {a: 'x',}")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Áp dụng bản sửa" }));
    expect(onReplace).toHaveBeenCalledWith('{"a": "x"}');
  });
  it("offers nothing for unfixable text and TypeScript for valid JSON", async () => {
    const { JsonExtras } = await import("./json-formatter/JsonExtras");
    const { container, rerender } = renderTool(<JsonExtras text="{a: }" onReplace={() => {}} />);
    expect(container).toBeEmptyDOMElement();
    rerender(
      <MemoryRouter>
        <JsonExtras text='{"id": 1}' />
      </MemoryRouter>,
    );
    expect(screen.getByRole("button", { name: "Sang TypeScript" })).toBeInTheDocument();
  });
});

describe("D7 XML XPath and Data Converter link", () => {
  it("runs an XPath on the XML and links to Data Converter without carrying the text", async () => {
    const user = userEvent.setup();
    const { XmlExtras } = await import("./xml-formatter/XmlExtras");
    renderTool(<XmlExtras text='<r><i id="1">a</i><i id="2">b</i></r>' />);
    expect(screen.getByRole("link", { name: /Chuyển XML sang JSON/ })).toHaveAttribute(
      "href",
      "/tools/data-converter",
    );
    await user.click(screen.getByRole("button", { name: "XPath" }));
    fireEvent.change(screen.getByLabelText("Biểu thức XPath 1.0"), {
      target: { value: "//i[@id='2']" },
    });
    expect(await screen.findByText("1 kết quả")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Kết quả XPath" })).toHaveTextContent(
      '<i id="2">b</i>',
    );
    fireEvent.change(screen.getByLabelText("Biểu thức XPath 1.0"), { target: { value: "//i[" } });
    expect(await screen.findByRole("alert")).toHaveTextContent("XPath không hợp lệ");
  });
});
