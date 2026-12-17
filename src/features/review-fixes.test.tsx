import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { CaseConverter } from "./case-converter/CaseConverter";
import { CronParser } from "./cron-parser/CronParser";
import { convertData } from "./data-converter/core/convert";
import { DataConverter } from "./data-converter/DataConverter";
import { parseDateInput } from "./unix-timestamp/core/timestamp";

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
const valueOf = (name: string) => (screen.getByRole("textbox", { name }) as HTMLInputElement).value;

describe("code review fixes: converter", () => {
  it("reports YAML integers beyond 2^53 instead of rounding them silently", () => {
    const result = convertData("id: 12345678901234567890\nsmall: 7\n", "yaml", "json");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(JSON.parse(result.value.text)).toEqual({ id: "12345678901234567890", small: 7 });
    expect(result.value.losses.join(" ")).toContain("2^53");
  });

  it("keeps a __proto__ key when writing JSON to CSV", () => {
    const result = convertData('[{"__proto__":1,"a":2}]', "json", "csv");
    expect(result.ok && result.value.text.split("\r\n")[0]).toBe("__proto__,a");
  });

  it("finds the columns of a very wide flattened object in linear time", () => {
    const wide = JSON.stringify({ items: Array.from({ length: 30_000 }, (_, i) => i) });
    const started = performance.now();
    const result = convertData(wide, "json", "csv");
    expect(result.ok).toBe(true);
    expect(performance.now() - started).toBeLessThan(1500);
  });

  it("labels the output as previous once a large input was edited after its run", async () => {
    const user = userEvent.setup();
    renderTool(<DataConverter />);
    const big = JSON.stringify(Array.from({ length: 30_000 }, (_, i) => ({ n: i })));
    expect(big.length).toBeGreaterThan(200_000);
    fireEvent.change(screen.getByRole("textbox", { name: "Dữ liệu nguồn" }), {
      target: { value: big },
    });
    await user.click(screen.getByRole("button", { name: "Chuyển đổi" }));
    await waitFor(() => expect(screen.queryByText(/Kết quả trước đó/)).not.toBeInTheDocument());
    fireEvent.change(screen.getByRole("textbox", { name: "Dữ liệu nguồn" }), {
      target: { value: `${big} ` },
    });
    expect(screen.getByText(/Kết quả trước đó/)).toBeInTheDocument();
  }, 30_000);
});

describe("code review fixes: timestamp and case", () => {
  it("refuses year 0000, which Intl reads as 1 BC", () => {
    expect(parseDateInput("0000-06-01 00:00", "UTC").ok).toBe(false);
  });

  it("runs the nine conversions on request above 200,000 characters", async () => {
    const user = userEvent.setup();
    renderTool(<CaseConverter />);
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "hello world ".repeat(20_000) },
    });
    expect(screen.queryByText("camelCase")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Chuyển đổi" }));
    expect(screen.getByText("camelCase")).toBeInTheDocument();
  }, 30_000);
});

describe("code review fixes: cron builder", () => {
  const open = () => {
    renderTool(<CronParser />);
    type("Biểu thức cron", "0 9 * * 1-5");
  };

  it("starts a list of days at 1, not at the invalid 0", async () => {
    const user = userEvent.setup();
    open();
    await user.selectOptions(screen.getByRole("combobox", { name: "Ngày trong tháng" }), "list");
    expect(valueOf("Biểu thức cron")).toBe("0 9 1 * 1-5");
    expect(screen.queryByText(/Sửa biểu thức cho đúng/)).not.toBeInTheDocument();
  });

  it("lets a second list value be typed after the comma", async () => {
    const user = userEvent.setup();
    open();
    await user.selectOptions(screen.getByRole("combobox", { name: "Ngày trong tháng" }), "list");
    const list = within(screen.getByRole("group", { name: "Ngày trong tháng" })).getByRole(
      "textbox",
      {
        name: "Các giá trị, cách nhau bằng dấu phẩy",
      },
    );
    fireEvent.change(list, { target: { value: "1," } });
    expect((list as HTMLInputElement).value).toBe("1,");
    fireEvent.change(list, { target: { value: "1,15" } });
    expect(valueOf("Biểu thức cron")).toBe("0 9 1,15 * 1-5");
  });

  it("keeps the builder while a range box is emptied", async () => {
    const user = userEvent.setup();
    open();
    await user.selectOptions(screen.getByRole("combobox", { name: "Giờ" }), "range");
    const to = within(screen.getByRole("group", { name: "Giờ" })).getByRole("textbox", {
      name: "Đến",
    });
    fireEvent.change(to, { target: { value: "" } });
    expect(screen.getByRole("combobox", { name: "Giờ" })).toBeInTheDocument();
    fireEvent.change(to, { target: { value: "17" } });
    expect(valueOf("Biểu thức cron")).toMatch(/^0 \d+-17 \* \* 1-5$/);
  });
});

describe("code review round 2 fixes", () => {
  it("reports flattened keys that collide, and arrays of arrays with uneven rows", () => {
    const collision = convertData('[{"a.b":1,"a":{"b":2}}]', "json", "csv");
    expect(collision.ok && collision.value.losses.join(" ")).toContain("cùng một tên cột");
    const uneven = convertData("[[1,2],[3]]", "json", "csv");
    expect(uneven.ok && uneven.value.losses.join(" ")).toContain("khác nhau");
  });

  it("disables Swap while a large input was edited after its run", async () => {
    const user = userEvent.setup();
    renderTool(<DataConverter />);
    const big = JSON.stringify(Array.from({ length: 30_000 }, (_, i) => ({ n: i })));
    fireEvent.change(screen.getByRole("textbox", { name: "Dữ liệu nguồn" }), {
      target: { value: big },
    });
    await user.click(screen.getByRole("button", { name: "Chuyển đổi" }));
    await waitFor(() => expect(screen.getByRole("button", { name: /Đổi chiều/ })).toBeEnabled());
    fireEvent.change(screen.getByRole("textbox", { name: "Dữ liệu nguồn" }), {
      target: { value: `${big} ` },
    });
    expect(screen.getByRole("button", { name: /Đổi chiều/ })).toBeDisabled();
  }, 30_000);
});

describe("regex explain panel", () => {
  it("lists the pieces of the pattern once the panel is open", async () => {
    const { RegexTester } = await import("./regex-tester/RegexTester");
    renderTool(<RegexTester />);
    type("Pattern", "(\\d+)-x");
    fireEvent.click(screen.getByText("Giải thích pattern"));
    const table = await screen.findByRole("table", { name: "Từng phần của pattern và ý nghĩa" });
    expect(within(table).getByText("Mở nhóm bắt số 1")).toBeInTheDocument();
    expect(within(table).getByText("Một chữ số 0–9")).toBeInTheDocument();
  });
});

describe("UI/UX review fixes", () => {
  it("reads a day-first date as written in Vietnam", () => {
    const iso = parseDateInput("2023-11-15 09:30", "UTC");
    const dayFirst = parseDateInput("15/11/2023 09:30", "UTC");
    const short = parseDateInput("5/1/2024", "UTC");
    expect(dayFirst.ok && iso.ok && dayFirst.value.ms).toBe(iso.ok ? iso.value.ms : -1);
    expect(short.ok && short.value.ms).toBe(Date.UTC(2024, 0, 5));
    expect(parseDateInput("31/02/2024", "UTC").ok).toBe(false);
  });

  it("converts to lowercase, UPPERCASE and Train-Case, and can drop Vietnamese marks", async () => {
    const { convertText } = await import("./case-converter/core/case");
    expect(convertText("Xin Chào Thế Giới", "lower", false)).toBe("xin chào thế giới");
    expect(convertText("Xin chào", "upper", false)).toBe("XIN CHÀO");
    expect(convertText("hello_world fooBar", "train", false)).toBe("Hello-World-Foo-Bar");
    expect(convertText("Xin chào thế giới", "camel", false, true)).toBe("xinChaoTheGioi");
    expect(convertText("Đà Nẵng", "upper", false, true)).toBe("DA NANG");
  });

  it("starts the cron builder from every minute when the expression is empty", () => {
    renderTool(<CronParser />);
    expect(screen.getByRole("group", { name: "Phút" })).toBeInTheDocument();
    fireEvent.change(within(screen.getByRole("group", { name: "Giờ" })).getByRole("combobox"), {
      target: { value: "step" },
    });
    expect(valueOf("Biểu thức cron")).toBe("* */5 * * *");
  });

  it("hints at flag m when a pattern with ^ or $ meets several lines", async () => {
    const { RegexTester } = await import("./regex-tester/RegexTester");
    renderTool(<RegexTester />);
    type("Pattern", "^a");
    type("Văn bản thử", "a\nb");
    expect(await screen.findByText(/bật cờ m/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: /^m:/ }));
    await waitFor(() => expect(screen.queryByText(/bật cờ m/)).not.toBeInTheDocument());
  });

  it("swaps the two formats instead of letting them match", async () => {
    const user = userEvent.setup();
    renderTool(<DataConverter />);
    const from = screen.getByRole("radiogroup", { name: "Từ" });
    const to = screen.getByRole("radiogroup", { name: "Sang" });
    await user.click(within(from).getByRole("radio", { name: "YAML" }));
    expect(within(to).getByRole("radio", { name: "JSON" })).toBeChecked();
  });
});

describe("original tools hardening (QA4)", () => {
  it("refuses a query pattern that backtracks exponentially, but keeps ordinary ones", async () => {
    const { runQuery } = await import("./json-formatter/core/query");
    const evil = [{ s: "a".repeat(40) + "!" }];
    const started = Date.now();
    const bad = runQuery(evil, { filter: '{"s":{"$regex":"^(a+)+$"}}', sort: "", project: "" });
    expect(Date.now() - started).toBeLessThan(500);
    expect(bad.ok).toBe(false);
    const fine = runQuery([{ s: "abc" }, { s: "xyz" }], {
      filter: '{"s":{"$regex":"^a.c$"}}',
      sort: "",
      project: "",
    });
    expect(fine.ok && fine.value.value).toEqual([{ s: "abc" }]);
  });

  it("caps a diff at 500 entries", async () => {
    const { diffJson } = await import("./json-formatter/core/diff");
    const wide = Object.fromEntries(Array.from({ length: 2000 }, (_, i) => [`k${i}`, i]));
    expect(diffJson(wide, {})).toHaveLength(500);
  });

  it("matches tools without Vietnamese marks", async () => {
    const { filterTools } = await import("../lib/toolSearch");
    const { listedTools } = await import("../registry/tools.meta");
    const titles = filterTools(listedTools(), "mau").map((tool) => tool.id);
    expect(titles).toContain("color-picker");
  });
});

describe("review round 3 fixes", () => {
  it("repairs a 400 KB broken document in linear time", async () => {
    const { repairJson } = await import("./json-formatter/core/repair");
    const text = "[" + "{a: 1,},".repeat(50_000) + "1]";
    const started = Date.now();
    const result = repairJson(text);
    expect(Date.now() - started).toBeLessThan(1500);
    expect(result?.changes.trailingCommas).toBe(50_000);
  });

  it("sends an escaped $regex key to the worker path too", async () => {
    const { mayUseRegex } = await import("./json-formatter/core/queryRunner");
    expect(mayUseRegex({ filter: '{"a":{"\\u0024regex":"x"}}', sort: "", project: "" })).toBe(true);
    expect(mayUseRegex({ filter: '{"a":{"$regex":"x"}}', sort: "", project: "" })).toBe(true);
    expect(mayUseRegex({ filter: '{"a":1}', sort: "", project: "" })).toBe(false);
  });

  it("gives each regex query its own runner so two panes do not cancel each other", async () => {
    const { queryTextAsync } = await import("./json-formatter/core/queryRunner");
    const spec = { filter: '{"a":{"$regex":"^x"}}', sort: "", project: "" };
    const [left, right] = await Promise.all([
      queryTextAsync('[{"a":"xy"},{"a":"z"}]', spec, 2),
      queryTextAsync('[{"a":"xx"}]', spec, 2),
    ]);
    expect(left && left.ok && left.value.count).toBe(1);
    expect(right && right.ok && right.value.count).toBe(1);
  });
});
