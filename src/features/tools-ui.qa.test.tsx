import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HashGenerator } from "./hash-generator/HashGenerator";
import { NumberBase } from "./number-base/NumberBase";
import { PasswordGenerator } from "./password-generator/PasswordGenerator";
import { UnixTimestamp } from "./unix-timestamp/UnixTimestamp";
import { UrlEncoder } from "./url-encoder/UrlEncoder";

/** UI-level QA checks (traced to PRD 3.14-3.23). CodeMirror is replaced by a textarea as in the existing component tests. */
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
      onChange={(e) => onChange?.(e.target.value)}
    />
  ),
}));

const renderTool = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);
const change = (name: string, value: string, role = "textbox") =>
  fireEvent.change(screen.getByRole(role, { name }), { target: { value } });

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("QA 3.16 URL parser UI: text only, never fetched", () => {
  it("shows credentials with a warning, renders no link, and makes no network call", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    const user = userEvent.setup();
    const { container } = renderTool(<UrlEncoder />);
    await user.click(screen.getByRole("radio", { name: "Phân tích URL" }));
    change("URL", "https://user:s3cret@127.0.0.1:9/pwn?x=1&x=2&b=#frag");
    await waitFor(() =>
      expect(screen.getByText(/Đừng dán thông tin đăng nhập thật/)).toBeInTheDocument(),
    );
    expect(container.querySelectorAll("a[href]")).toHaveLength(0);
    expect(container.querySelectorAll("img, iframe, script, link, form")).toHaveLength(0);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
  it("keeps duplicate keys and the empty value in the editable table, in order", async () => {
    const user = userEvent.setup();
    renderTool(<UrlEncoder />);
    await user.click(screen.getByRole("radio", { name: "Phân tích URL" }));
    change("URL", "https://x.com/?a=1&a=2&b=");
    await waitFor(() =>
      expect(screen.getAllByRole("textbox", { name: /^Khoá/ }).length).toBeGreaterThanOrEqual(3),
    );
    const keys = screen
      .getAllByRole("textbox", { name: /^Khoá/ })
      .map((e) => (e as HTMLInputElement).value);
    expect(keys).toEqual(["a", "a", "b"]);
  });
  it("a relative URL asks for an absolute one", async () => {
    const user = userEvent.setup();
    renderTool(<UrlEncoder />);
    await user.click(screen.getByRole("radio", { name: "Phân tích URL" }));
    change("URL", "/just/a/path");
    await waitFor(() => expect(screen.getAllByText(/tuyệt đối/).length).toBeGreaterThan(0));
  });
});

describe("QA 3.16 decode errors in the UI", () => {
  it("%E0%A4%A shows an error with line and column and does not crash", async () => {
    const user = userEvent.setup();
    renderTool(<UrlEncoder />);
    await user.click(screen.getByRole("radio", { name: "Giải mã" }));
    change("Ô nhập", "%E0%A4%A");
    await waitFor(() => expect(screen.getByText(/Dòng 1, cột 7/)).toBeInTheDocument());
  });
});

describe("QA 3.17 Hash UI", () => {
  const typeText = (v: string) => change("Văn bản cần băm", v);
  it("MD5/SHA-1/SHA-256 abc are shown together for the vectors", async () => {
    renderTool(<HashGenerator />);
    typeText("abc");
    await waitFor(() =>
      expect(screen.getByText("900150983cd24fb0d6963f7d28e17f72")).toBeInTheDocument(),
    );
    expect(screen.getByText("a9993e364706816aba3e25717850c26c9cd0d89d")).toBeInTheDocument();
    expect(
      screen.getByText("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"),
    ).toBeInTheDocument();
  });
  it("MD5 and SHA-1 carry the insecure warning, SHA-2 do not", async () => {
    renderTool(<HashGenerator />);
    typeText("abc");
    await waitFor(() =>
      expect(screen.getByText("900150983cd24fb0d6963f7d28e17f72")).toBeInTheDocument(),
    );
    expect(screen.getAllByText("Không dùng cho bảo mật")).toHaveLength(2);
  });
  it("HMAC-SHA256 vector through the UI", async () => {
    const user = userEvent.setup();
    renderTool(<HashGenerator />);
    typeText("The quick brown fox jumps over the lazy dog");
    await user.click(screen.getByRole("checkbox", { name: "HMAC" }));
    change("Khoá", "key");
    await waitFor(() =>
      expect(
        screen.getByText("f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8"),
      ).toBeInTheDocument(),
    );
  });
  it("compare field: matching hash (upper-case) says which algorithm; a different one says no match", async () => {
    renderTool(<HashGenerator />);
    typeText("abc");
    await waitFor(() =>
      expect(screen.getByText("900150983cd24fb0d6963f7d28e17f72")).toBeInTheDocument(),
    );
    change("So sánh với hash khác", "900150983CD24FB0D6963F7D28E17F72");
    expect(await screen.findByText("Khớp MD5")).toBeInTheDocument();
    change("So sánh với hash khác", "dead");
    expect(await screen.findByText("Không khớp hash nào ở trên")).toBeInTheDocument();
  });
  it("an HMAC with no key is blocked with a reason, not computed as a plain hash", async () => {
    const user = userEvent.setup();
    renderTool(<HashGenerator />);
    typeText("abc");
    await user.click(screen.getByRole("checkbox", { name: "HMAC" }));
    expect(screen.getAllByText(/Nhập khoá để tính HMAC/).length).toBeGreaterThan(0);
    expect(screen.queryByText("900150983cd24fb0d6963f7d28e17f72")).not.toBeInTheDocument();
  });
  // DEFECT QA-02 (UI level): whitespace-only hex key -> SHA rows fail and the page blames "no Web Crypto".
  it("QA-02 a whitespace-only hex key is reported as an invalid key, not as a missing Web Crypto", async () => {
    const user = userEvent.setup();
    renderTool(<HashGenerator />);
    typeText("abc");
    await user.click(screen.getByRole("checkbox", { name: "HMAC" }));
    await user.click(screen.getByRole("radio", { name: "Hex" }));
    change("Khoá", "   ");
    await waitFor(() => expect(screen.getByText(/Khoá hex/)).toBeInTheDocument(), {
      timeout: 1500,
    });
    expect(screen.queryByText(/không có Web Crypto/)).not.toBeInTheDocument();
  });
  it("file over 100 MB is refused with the limit named and the previous state is kept", async () => {
    const user = userEvent.setup();
    const { container } = renderTool(<HashGenerator />);
    typeText("abc");
    await waitFor(() =>
      expect(screen.getByText("900150983cd24fb0d6963f7d28e17f72")).toBeInTheDocument(),
    );
    await user.click(screen.getByRole("radio", { name: "Tệp" }));
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const big = new File([new Uint8Array(1)], "big.bin");
    Object.defineProperty(big, "size", { value: 100 * 1024 * 1024 + 1 });
    fireEvent.change(input, { target: { files: [big] } });
    expect(await screen.findByText(/lớn hơn 100 MB/)).toBeInTheDocument();
    expect(screen.queryByText(/big\.bin/)).not.toBeInTheDocument();
  });
});

describe("QA 3.15 Timestamp UI", () => {
  const zone = (z: string) => change("Múi giờ", z, "combobox");
  it("DST gap and overlap are announced in a visible notice", async () => {
    renderTool(<UnixTimestamp />);
    zone("America/New_York");
    change("Ngày giờ", "2024-03-10 02:30:00");
    expect((await screen.findAllByText(/không tồn tại/)).length).toBeGreaterThan(0);
    change("Ngày giờ", "2024-11-03 01:30:00");
    expect(
      (await screen.findAllByText(/lần sớm hơn|sớm hơn|xảy ra hai lần|lặp/)).length,
    ).toBeGreaterThan(0);
  });
  it("garbage input shows an error and does not crash; clearing restores the empty state", () => {
    renderTool(<UnixTimestamp />);
    change("Timestamp", "abc");
    expect(screen.getAllByText(/Không phải số/).length).toBeGreaterThan(0);
    change("Timestamp", "");
    expect(
      screen.getAllByText("Nhập timestamp hoặc ngày giờ, hoặc bấm Bây giờ.").length,
    ).toBeGreaterThan(0);
  });
  it("changing the unit or the zone updates the result immediately", async () => {
    const user = userEvent.setup();
    renderTool(<UnixTimestamp />);
    zone("UTC");
    change("Timestamp", "1700000000000");
    expect(screen.getByText("Đã nhận là mili-giây")).toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "s" }));
    expect(screen.queryByText("Đã nhận là mili-giây")).not.toBeInTheDocument();
    change("Timestamp", "1700000000");
    zone("Asia/Ho_Chi_Minh");
    expect(
      within(await screen.findByRole("group", { name: "Múi giờ Asia/Ho_Chi_Minh" })).getByText(
        /\+07:00/,
      ),
    ).toBeInTheDocument();
  });
  it("an invalid zone name is flagged and does not throw", () => {
    renderTool(<UnixTimestamp />);
    zone("Not/AZone");
    change("Timestamp", "1700000000");
    expect(screen.getAllByText(/Múi giờ không hợp lệ/).length).toBeGreaterThan(0);
  });
  it("Now button ticks every second and pauses", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: false });
    renderTool(<UnixTimestamp />);
    act(() => screen.getByRole("button", { name: "Bây giờ" }).click());
    const first = (screen.getByRole("textbox", { name: "Timestamp" }) as HTMLInputElement).value;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    const later = (screen.getByRole("textbox", { name: "Timestamp" }) as HTMLInputElement).value;
    expect(Number(later)).toBeGreaterThanOrEqual(Number(first) + 2);
    act(() => screen.getByRole("button", { name: "Tạm dừng" }).click());
    const paused = (screen.getByRole("textbox", { name: "Timestamp" }) as HTMLInputElement).value;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect((screen.getByRole("textbox", { name: "Timestamp" }) as HTMLInputElement).value).toBe(
      paused,
    );
  });
});

describe("QA 3.22 Number Base UI", () => {
  it("shows 0xFF, 0b11111111 and 0o377 for 255, and 0xFF for -1 at 8 bits", async () => {
    renderTool(<NumberBase />);
    change("Giá trị", "255");
    expect(await screen.findByText("FF")).toBeInTheDocument();
    expect(screen.getByText("1111 1111")).toBeInTheDocument();
    expect(screen.getByText("377")).toBeInTheDocument();
    change("Độ rộng bù hai", "8", "combobox");
    change("Giá trị", "-1");
    await waitFor(() => expect(screen.getAllByText("FF").length).toBeGreaterThan(0));
  });
  it("12G in base 16 and 0.1 show the specified errors", () => {
    renderTool(<NumberBase />);
    change("Cơ số đầu vào", "16", "combobox");
    change("Giá trị", "12G");
    expect(screen.getAllByText(/Ký tự G không hợp lệ ở cơ số 16/).length).toBeGreaterThan(0);
    change("Cơ số đầu vào", "auto", "combobox");
    change("Giá trị", "0.1");
    expect(screen.getAllByText(/Chỉ nhận số nguyên/).length).toBeGreaterThan(0);
  });
});

describe("QA 3.23 Password UI: nothing persisted", () => {
  it("generating and regenerating never writes to storage, cookies or the URL", async () => {
    const setLocal = vi.spyOn(Storage.prototype, "setItem");
    const cookie = vi.spyOn(document, "cookie", "set");
    const before = window.location.href;
    const user = userEvent.setup();
    renderTool(<PasswordGenerator />);
    await user.click(screen.getByRole("button", { name: "Tạo mật khẩu" }));
    await user.click(screen.getByRole("button", { name: "Tạo mật khẩu" }));
    expect(screen.getAllByRole("listitem").length).toBeGreaterThan(0);
    const shown = Array.from(document.querySelectorAll("code"))
      .map((c) => c.textContent ?? "")
      .filter((t) => t.length >= 8);
    expect(shown.length).toBeGreaterThan(0);
    for (const store of [localStorage, sessionStorage]) {
      const dump = JSON.stringify({ ...store });
      for (const v of shown) expect(dump.includes(v)).toBe(false);
    }
    expect(setLocal).not.toHaveBeenCalled();
    expect(cookie).not.toHaveBeenCalled();
    expect(window.location.href).toBe(before);
  });
  it("without Web Crypto the page says so instead of generating", async () => {
    vi.stubGlobal("crypto", undefined);
    const rnd = vi.spyOn(Math, "random");
    const user = userEvent.setup();
    renderTool(<PasswordGenerator />);
    await user.click(screen.getByRole("button", { name: "Tạo mật khẩu" }));
    expect(screen.getAllByText(/Web Crypto/).length).toBeGreaterThan(0);
    expect(rnd).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
