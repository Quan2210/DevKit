import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ListUtilities } from "./ListUtilities";

// jsdom cannot lay out CodeMirror, so the editor is a textarea here.
vi.mock("../../components/editors/CodeEditor", () => ({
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

const SECRET = "TOP-SECRET-LINE-42";
const renderTool = () =>
  render(
    <MemoryRouter>
      <ListUtilities />
    </MemoryRouter>,
  );
const type = (name: string, value: string) =>
  fireEvent.change(screen.getByRole("textbox", { name }), { target: { value } });
const valueOf = (name: string) =>
  (screen.getByRole("textbox", { name }) as HTMLTextAreaElement).value;
const output = () => valueOf("Danh sách kết quả");
const enter = (value: string) => type("Danh sách đầu vào", value);
const toggle = (name: string) => userEvent.click(screen.getByRole("checkbox", { name }));

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState({}, "", "/tools/list-utilities");
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("List Utilities", () => {
  it("shows the input as it is while no step is on, with line counts", async () => {
    renderTool();
    enter("b\na\nb");
    await waitFor(() => expect(output()).toBe("b\na\nb"));
    expect(screen.getByText("Trước: 3 dòng")).toBeInTheDocument();
    expect(screen.getByText("Sau: 3 dòng")).toBeInTheDocument();
    expect(screen.getByTestId("list-order")).toHaveTextContent("chưa bật bước nào");
  });

  it("sorts and removes duplicates live, and counts what was dropped", async () => {
    renderTool();
    enter("b\nA\nb\na\nc");
    await toggle("Loại trùng");
    await toggle("Sắp xếp");
    await waitFor(() => expect(output()).toBe("A\nb\nc"));
    expect(screen.getByText(/Đã bỏ: 2 dòng \(trống 0, lọc 0, trùng 2\)/)).toBeInTheDocument();
    expect(screen.getByText("Mục lặp: 2")).toBeInTheDocument();
    expect(screen.getByText("Sau: 3 dòng")).toBeInTheDocument();
  });

  it("lists the active steps in the fixed order whatever order they were turned on", async () => {
    renderTool();
    await toggle("Nối thành một dòng");
    await toggle("Sắp xếp");
    await toggle("Cắt khoảng trắng đầu và cuối dòng");
    expect(screen.getByTestId("list-order")).toHaveTextContent(
      "Thứ tự áp dụng: 2. Cắt khoảng trắng đầu và cuối dòng → 6. Sắp xếp → 8. Nối thành một dòng",
    );
  });

  it("changes the sort kind and the Vietnamese mark option", async () => {
    const user = userEvent.setup();
    renderTool();
    enter("file10\nfile2\nÔ\no\nô");
    await toggle("Sắp xếp");
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Kiểu sắp xếp" }),
      "natural-desc",
    );
    await waitFor(() => expect(output().split("\n")[0]).toBe("Ô"));
    await user.selectOptions(screen.getByRole("combobox", { name: "Kiểu sắp xếp" }), "length-asc");
    await waitFor(() => expect(output().split("\n")[0]).toBe("Ô"));
    await user.selectOptions(screen.getByRole("combobox", { name: "Kiểu sắp xếp" }), "reverse");
    await waitFor(() => expect(output()).toBe("ô\no\nÔ\nfile2\nfile10"));
  });

  it("joins into one line and splits one line back into many", async () => {
    const user = userEvent.setup();
    renderTool();
    enter("a\nb\nc");
    await toggle("Nối thành một dòng");
    await waitFor(() => expect(output()).toBe("a, b, c"));
    expect(screen.getByText("Sau: 1 dòng")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Dùng kết quả" }));
    expect(valueOf("Danh sách đầu vào")).toBe("a, b, c");
    await toggle("Nối thành một dòng"); // off again
    await toggle("Tách một dòng thành nhiều dòng");
    await user.selectOptions(screen.getByRole("combobox", { name: "Tách theo" }), "commaSpace");
    await waitFor(() => expect(output()).toBe("a\nb\nc"));
  });

  it("locks 'use result' and copy while the shown result lags the input (debounce pending)", async () => {
    renderTool();
    enter("a\nb");
    await toggle("Nối thành một dòng");
    await waitFor(() => expect(output()).toBe("a, b"));
    const use = screen.getByRole("button", { name: "Dùng kết quả" });
    expect(use).toBeEnabled();
    enter("c\nd"); // the debounce has not fired yet: the output still shows the old result
    expect(output()).toBe("a, b");
    expect(use).toBeDisabled();
    fireEvent.click(use);
    expect(valueOf("Danh sách đầu vào")).toBe("c\nd");
    await waitFor(() => expect(output()).toBe("c, d"));
    expect(screen.getByRole("button", { name: "Dùng kết quả" })).toBeEnabled();
  });

  it("adds prefix, suffix and numbers", async () => {
    renderTool();
    enter("x\ny");
    type("Tiền tố", "- ");
    type("Hậu tố", ";");
    await toggle("Đánh số");
    await waitFor(() => expect(output()).toBe("1. - x;\n2. - y;"));
    fireEvent.change(screen.getByRole("spinbutton", { name: "Bắt đầu từ" }), {
      target: { value: "10" },
    });
    await waitFor(() => expect(output()).toBe("10. - x;\n11. - y;"));
  });

  it("filters by text and reports a dangerous regex without running it", async () => {
    renderTool();
    enter("apple\nbanana\ncherry");
    await toggle("Lọc dòng");
    type("Chuỗi cần tìm", "an");
    await waitFor(() => expect(output()).toBe("banana"));
    await toggle("Dùng regex");
    type("Chuỗi cần tìm", "(a+)+$");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("nhóm lặp lồng nhau"));
    // the last good result stays, marked as previous
    expect(output()).toBe("banana");
    type("Chuỗi cần tìm", "^c");
    await waitFor(() => expect(output()).toBe("cherry"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("a regex that never finishes shows a timeout error and keeps the previous result", async () => {
    vi.stubGlobal(
      "Worker",
      class {
        onmessage: unknown;
        onerror: unknown;
        postMessage() {} // never answers
        terminate() {}
      },
    );
    renderTool();
    enter("apple\nbanana\ncherry");
    await toggle("Lọc dòng");
    type("Chuỗi cần tìm", "an");
    await waitFor(() => expect(output()).toBe("banana"));
    await toggle("Dùng regex");
    type("Chuỗi cần tìm", "(a|a)*$");
    expect(await screen.findByText("Đang xử lý…")).toBeInTheDocument();
    // While the worker runs the old result is only "previous": it cannot be fed back as the input.
    expect(screen.getByRole("button", { name: "Dùng kết quả" })).toBeDisabled();
    expect(screen.getByText("Kết quả (trước đó)")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("quá lâu"), {
      timeout: 5000,
    });
    expect(output()).toBe("banana");
    expect(screen.queryByText("Đang xử lý…")).not.toBeInTheDocument();
  }, 15000);

  it("clears the input and can undo it", async () => {
    const user = userEvent.setup();
    renderTool();
    enter("a\nb");
    await waitFor(() => expect(output()).toBe("a\nb"));
    await user.click(screen.getByRole("button", { name: "Xóa" }));
    expect(valueOf("Danh sách đầu vào")).toBe("");
    expect(output()).toBe("");
    await user.click(screen.getByRole("button", { name: "Hoàn tác" }));
    expect(valueOf("Danh sách đầu vào")).toBe("a\nb");
  });

  it("fills a sample", async () => {
    const user = userEvent.setup();
    renderTool();
    await user.click(screen.getByRole("button", { name: "Mẫu" }));
    expect(valueOf("Danh sách đầu vào")).toContain("Hà Nội");
  });

  it("shows a shuffle button only for random sort, and keeps every line", async () => {
    const user = userEvent.setup();
    renderTool();
    enter("1\n2\n3\n4\n5\n6");
    expect(screen.queryByRole("button", { name: "Trộn lại" })).not.toBeInTheDocument();
    await toggle("Sắp xếp");
    await user.selectOptions(screen.getByRole("combobox", { name: "Kiểu sắp xếp" }), "random");
    await user.click(await screen.findByRole("button", { name: "Trộn lại" }));
    await waitFor(() =>
      expect(output().split("\n").sort()).toEqual(["1", "2", "3", "4", "5", "6"]),
    );
  });

  it("copies the result (button says Sao chép, never Copy)", async () => {
    const user = userEvent.setup();
    renderTool();
    enter("a\nb");
    await waitFor(() => expect(output()).toBe("a\nb"));
    expect(screen.queryByRole("button", { name: /copy/i })).not.toBeInTheDocument();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await user.click(screen.getByRole("button", { name: "Sao chép" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("a\nb"));
  });

  it("shares options only, never the list, the filter text, prefix or suffix", async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    renderTool();
    enter(SECRET);
    await toggle("Sắp xếp");
    await toggle("Lọc dòng");
    type("Chuỗi cần tìm", SECRET);
    type("Tiền tố", SECRET);
    await user.click(screen.getByRole("button", { name: "Chia sẻ cài đặt" }));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    const url = new URL(writeText.mock.calls.at(-1)![0]);
    expect(url.href).not.toContain(SECRET);
    expect(url.searchParams.get("sort")).toBe("1");
    expect(url.searchParams.get("filter")).toBe("1");
  });

  it("reads shared options and ignores unknown values", () => {
    window.history.replaceState(
      {},
      "",
      "/tools/list-utilities?dedupe=1&sort=1&sortMode=evil&case=1",
    );
    renderTool();
    expect(screen.getByRole("checkbox", { name: "Loại trùng" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Phân biệt hoa thường" })).toBeChecked();
    expect(screen.getByRole("combobox", { name: "Kiểu sắp xếp" })).toHaveValue("asc");
  });
});
