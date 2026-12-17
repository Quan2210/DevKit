import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { CronParser } from "./cron-parser/CronParser";
import { DataConverter } from "./data-converter/DataConverter";
import { RegexTester } from "./regex-tester/RegexTester";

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
  fireEvent.change(screen.getByRole("textbox", { name }), { target: { value } });
const valueOf = (name: string) =>
  (screen.getByRole("textbox", { name }) as HTMLInputElement | HTMLTextAreaElement).value;
const pick = async (user: ReturnType<typeof userEvent.setup>, group: string, name: string) =>
  user.click(within(screen.getByRole("radiogroup", { name: group })).getByRole("radio", { name }));

describe("Regex Tester", () => {
  it("lists matches with their groups and counts them", async () => {
    renderTool(<RegexTester />);
    type("Pattern", "(\\d+)-(?<n>\\w+)");
    type("Văn bản thử", "12-ab 7-z");
    await waitFor(() => expect(screen.getByText("2 match")).toBeInTheDocument());
    const list = screen.getByRole("list", { name: "Danh sách match" });
    expect(within(list).getByText("12-ab")).toBeInTheDocument();
    expect(within(list).getByText("7-z")).toBeInTheDocument();
    expect(within(list).getAllByText("ab").length).toBeGreaterThan(0);
  });

  it("says when nothing matches, which is not an error", async () => {
    renderTool(<RegexTester />);
    type("Pattern", "zzz");
    type("Văn bản thử", "abc");
    await waitFor(() => expect(screen.getByText("Không có match nào.")).toBeInTheDocument());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("reports a syntax error with the engine's message", async () => {
    renderTool(<RegexTester />);
    type("Pattern", "(");
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("Pattern không hợp lệ"),
    );
  });

  it("changes what is found when a flag is toggled", async () => {
    const user = userEvent.setup();
    renderTool(<RegexTester />);
    type("Pattern", "ab");
    type("Văn bản thử", "ab AB");
    await waitFor(() => expect(screen.getByText("1 match")).toBeInTheDocument());
    await user.click(screen.getByRole("checkbox", { name: /không phân biệt hoa thường/ }));
    await waitFor(() => expect(screen.getByText("2 match")).toBeInTheDocument());
  });

  it("previews a replacement", async () => {
    const user = userEvent.setup();
    renderTool(<RegexTester />);
    type("Pattern", "(\\d+)-(?<n>\\w+)");
    type("Văn bản thử", "12-ab 7-z");
    await user.click(screen.getByText("Thay thế"));
    type("Chuỗi thay thế", "$<n>:$1");
    await waitFor(() => expect(screen.getByText("ab:12 z:7")).toBeInTheDocument());
  });

  it("loads a sample", async () => {
    const user = userEvent.setup();
    renderTool(<RegexTester />);
    await user.click(screen.getByRole("button", { name: "Mẫu" }));
    await user.click(await screen.findByRole("menuitem", { name: "Email" }));
    await waitFor(() => expect(screen.getByText("2 match")).toBeInTheDocument());
  });
});

describe("Data Converter", () => {
  it("converts JSON to YAML as you type and back with swap", async () => {
    const user = userEvent.setup();
    renderTool(<DataConverter />);
    type("Dữ liệu nguồn", '{"name":"KunKit","tools":["a","b"]}');
    await waitFor(() =>
      expect(valueOf("Kết quả chuyển đổi")).toBe("name: KunKit\ntools:\n  - a\n  - b\n"),
    );
    await user.click(screen.getByRole("button", { name: "Đổi chiều" }));
    expect(valueOf("Dữ liệu nguồn")).toBe("name: KunKit\ntools:\n  - a\n  - b\n");
    await waitFor(() =>
      expect(JSON.parse(valueOf("Kết quả chuyển đổi"))).toEqual({
        name: "KunKit",
        tools: ["a", "b"],
      }),
    );
  });

  it("reports what is lost", async () => {
    const user = userEvent.setup();
    renderTool(<DataConverter />);
    await pick(user, "Từ", "YAML");
    await pick(user, "Sang", "JSON");
    type("Dữ liệu nguồn", "# note\na: 1\n");
    await waitFor(() => expect(screen.getByText("Comment trong YAML bị bỏ.")).toBeInTheDocument());
  });

  it("points at the key that TOML cannot hold", async () => {
    const user = userEvent.setup();
    renderTool(<DataConverter />);
    await pick(user, "Sang", "TOML");
    type("Dữ liệu nguồn", '{"a":{"b":null}}');
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("a.b"));
  });

  it("locates a syntax error in the source", async () => {
    renderTool(<DataConverter />);
    type("Dữ liệu nguồn", '{"a": }');
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/Dòng 1/));
  });

  it("reads CSV with quoted commas into JSON", async () => {
    const user = userEvent.setup();
    renderTool(<DataConverter />);
    await pick(user, "Từ", "CSV");
    await pick(user, "Sang", "JSON");
    type("Dữ liệu nguồn", 'name,note\nAn,"a,b"');
    await waitFor(() =>
      expect(JSON.parse(valueOf("Kết quả chuyển đổi"))).toEqual([{ name: "An", note: "a,b" }]),
    );
  });
});

describe("Cron Parser", () => {
  it("explains an expression and lists ten runs", async () => {
    renderTool(<CronParser />);
    type("Biểu thức cron", "0 9 * * 1-5");
    expect(screen.getByText("Lúc 09:00, từ thứ Hai đến thứ Sáu.")).toBeInTheDocument();
    const list = await screen.findByRole("list", { name: "Danh sách lần chạy kế tiếp" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(10);
  });

  it("names the field when a value is out of range", () => {
    renderTool(<CronParser />);
    type("Biểu thức cron", "61 * * * *");
    expect(screen.getByRole("alert")).toHaveTextContent("Phút phải từ 0 đến 59");
  });

  it("warns when the schedule never runs", async () => {
    renderTool(<CronParser />);
    type("Biểu thức cron", "0 0 31 2 *");
    await waitFor(() =>
      expect(screen.getByRole("note")).toHaveTextContent("không có lần chạy nào trong 5 năm tới"),
    );
  });

  it("takes a sixth field when seconds are on", async () => {
    const user = userEvent.setup();
    renderTool(<CronParser />);
    type("Biểu thức cron", "0 9 * * 1-5");
    await user.click(screen.getByRole("checkbox", { name: "Có trường giây" }));
    expect(screen.getByRole("alert")).toHaveTextContent("6 trường nhưng có 5");
    type("Biểu thức cron", "*/10 * * * * *");
    expect(screen.getByText(/Mỗi 10 giây/)).toBeInTheDocument();
  });

  it("writes builder choices back into the expression", async () => {
    const user = userEvent.setup();
    renderTool(<CronParser />);
    type("Biểu thức cron", "0 9 * * 1-5");
    await user.selectOptions(screen.getByRole("combobox", { name: "Phút" }), "step");
    expect(valueOf("Biểu thức cron")).toBe("*/5 9 * * 1-5");
    await user.selectOptions(screen.getByRole("combobox", { name: "Giờ" }), "every");
    expect(valueOf("Biểu thức cron")).toBe("*/5 * * * 1-5");
  });
});
