import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { HashGenerator } from "./hash-generator/HashGenerator";

const ABC_MD5 = "900150983cd24fb0d6963f7d28e17f72";
const DEF_MD5 = "4ed9407630eb1000c0f6b63842defa7d";

const mount = () =>
  render(
    <MemoryRouter>
      <HashGenerator />
    </MemoryRouter>,
  );
const picker = (c: HTMLElement) => c.querySelector('input[type="file"]') as HTMLInputElement;
async function toFileMode() {
  fireEvent.click(screen.getByRole("radio", { name: "Tệp" }));
}
function fileWith(content: string, name: string, gate?: Promise<void>, fail = false) {
  const f = new File([content], name);
  Object.defineProperty(f, "arrayBuffer", {
    value: async () => {
      if (gate) await gate;
      if (fail) throw new Error("read failed");
      return new TextEncoder().encode(content).buffer;
    },
  });
  return f;
}
const choose = (c: HTMLElement, f: File) => fireEvent.change(picker(c), { target: { files: [f] } });
const compareBox = () => screen.getByRole("textbox", { name: "So sánh với hash khác" });

describe("QA3 Hash Generator file input (AC 3.17)", () => {
  it("hides the old file's digests while a new file computes and shows no stale verdict", async () => {
    const { container } = mount();
    await toFileMode();
    choose(container, fileWith("abc", "a.txt"));
    await waitFor(() => expect(screen.getByText(ABC_MD5)).toBeInTheDocument());
    fireEvent.change(compareBox(), { target: { value: ABC_MD5 } });
    expect(screen.getByText(/Khớp MD5/)).toBeInTheDocument();

    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    choose(container, fileWith("def", "b.txt", gate));
    await waitFor(() => expect(screen.queryByText(ABC_MD5)).toBeNull());
    expect(screen.queryByText(/Khớp MD5/)).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("Đang tính");
    await act(async () => release());
    await waitFor(() => expect(screen.getByText(DEF_MD5)).toBeInTheDocument());
    expect(screen.queryByText(/Khớp MD5/)).toBeNull();
    expect(screen.getByText(/Độ dài khớp MD5 nhưng giá trị khác/)).toBeInTheDocument();
  });

  it('shows no "does not match" verdict while the new file is still computing', async () => {
    const { container } = mount();
    await toFileMode();
    choose(container, fileWith("abc", "a.txt"));
    await waitFor(() => expect(screen.getByText(ABC_MD5)).toBeInTheDocument());
    fireEvent.change(compareBox(), { target: { value: ABC_MD5 } });
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    choose(container, fileWith("def", "b.txt", gate));
    await waitFor(() => expect(screen.queryByText(ABC_MD5)).toBeNull());
    try {
      expect(document.querySelector('[aria-live="polite"]')!.textContent).not.toMatch(
        /Không khớp hash nào/,
      );
    } finally {
      await act(async () => release());
    }
  });

  it("results panel does not tell the user to 'enter text or choose a file' while a chosen file is computing", async () => {
    const { container } = mount();
    await toFileMode();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    choose(container, fileWith("abc", "a.txt", gate));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Đang tính"));
    expect(screen.queryByText("Nhập văn bản hoặc chọn tệp để tính hash.")).toBeNull();
    await act(async () => release());
  });

  it("a read failure shows an error, hides results and no 'match'", async () => {
    const { container } = mount();
    await toFileMode();
    choose(container, fileWith("abc", "a.txt"));
    await waitFor(() => expect(screen.getByText(ABC_MD5)).toBeInTheDocument());
    fireEvent.change(compareBox(), { target: { value: ABC_MD5 } });
    choose(container, fileWith("zzz", "bad.txt", undefined, true));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Không đọc được tệp"));
    expect(screen.queryByText(ABC_MD5)).toBeNull();
    expect(screen.queryByText(/Khớp MD5/)).toBeNull();
    expect(screen.queryByText("Đang tính…")).toBeNull();
  });

  it("the file error does not linger after the user goes back to text mode and types", async () => {
    const { container } = mount();
    await toFileMode();
    choose(container, fileWith("zzz", "bad.txt", undefined, true));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Không đọc được tệp"));
    fireEvent.click(screen.getByRole("radio", { name: "Văn bản" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Văn bản cần băm" }), {
      target: { value: "abc" },
    });
    await waitFor(() => expect(screen.getByText(ABC_MD5)).toBeInTheDocument());
    expect(screen.queryByText("Không đọc được tệp.")).toBeNull();
  });

  it("an oversize file is refused clearly and the previous file stays", async () => {
    const { container } = mount();
    await toFileMode();
    choose(container, fileWith("abc", "a.txt"));
    await waitFor(() => expect(screen.getByText(ABC_MD5)).toBeInTheDocument());
    const big = fileWith("x", "big.bin");
    Object.defineProperty(big, "size", { value: 101 * 1024 * 1024 });
    choose(container, big);
    expect(screen.getByRole("alert")).toHaveTextContent("Tệp lớn hơn 100 MB");
    expect(screen.getByText(ABC_MD5)).toBeInTheDocument();
    expect(screen.getByText(/a\.txt/)).toBeInTheDocument();
  });

  it("blank hex key: error, no results; whitespace text key is a real key", async () => {
    mount();
    fireEvent.click(screen.getByRole("checkbox", { name: "HMAC" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Văn bản cần băm" }), {
      target: { value: "abc" },
    });
    fireEvent.click(screen.getByRole("radio", { name: "Hex" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Khoá" }), { target: { value: "   " } });
    await waitFor(() => expect(screen.getByText(/Khoá hex đang trống/)).toBeInTheDocument());
    expect(screen.queryByText(ABC_MD5)).toBeNull();
    fireEvent.click(screen.getAllByRole("radio", { name: "Văn bản" })[1]!);
    await waitFor(() => expect(screen.queryByText(/Khoá hex đang trống/)).toBeNull());
    await waitFor(() => expect(screen.getAllByText(/^[0-9a-f]{32}$/).length).toBeGreaterThan(0));
  });
});

describe("Hash Generator file reading (review M1)", () => {
  it("reads the file once when only the HMAC key changes", async () => {
    const { container } = mount();
    await toFileMode();
    let reads = 0;
    const f = new File(["abc"], "a.txt");
    Object.defineProperty(f, "arrayBuffer", {
      value: async () => {
        reads += 1;
        return new TextEncoder().encode("abc").buffer;
      },
    });
    choose(container, f);
    await waitFor(() => expect(screen.getByText(ABC_MD5)).toBeInTheDocument());
    fireEvent.click(screen.getByRole("checkbox", { name: "HMAC" }));
    const key = screen.getByRole("textbox", { name: "Khoá" });
    fireEvent.change(key, { target: { value: "k" } });
    await waitFor(() => expect(screen.queryByText(ABC_MD5)).toBeNull());
    fireEvent.change(key, { target: { value: "key" } });
    await waitFor(() => expect(screen.getAllByText(/^[0-9a-f]{32}$/).length).toBeGreaterThan(0));
    expect(reads).toBe(1);
  });
});
