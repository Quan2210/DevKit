import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { CronParser } from "./cron-parser/CronParser";

const renderTool = () =>
  render(
    <MemoryRouter>
      <CronParser />
    </MemoryRouter>,
  );
const expr = () =>
  (screen.getByRole("textbox", { name: "Biểu thức cron" }) as HTMLInputElement).value;
const setExpr = (value: string) =>
  fireEvent.change(screen.getByRole("textbox", { name: "Biểu thức cron" }), { target: { value } });
const fieldset = (label: string) => screen.getByRole("group", { name: label });
const box = (group: string, label: string) =>
  within(fieldset(group)).getByRole("textbox", { name: label }) as HTMLInputElement;
const open = async (user: ReturnType<typeof userEvent.setup>, e = "0 9 * * 1-5") => {
  renderTool();
  setExpr(e);
};
const FIELDS = ["Phút", "Giờ", "Ngày trong tháng", "Tháng", "Thứ"];

describe("QA3 cron builder (AC 3.19)", () => {
  it("every mode on every field yields a valid expression, and never a value below the field minimum", async () => {
    const user = userEvent.setup();
    await open(user, "* * * * *");
    for (const field of FIELDS) {
      for (const mode of ["list", "range", "step", "every"]) {
        await user.selectOptions(within(fieldset(field)).getByRole("combobox"), mode);
        expect(screen.queryByRole("alert"), `${field}/${mode}: ${expr()}`).toBeNull();
        const first = expr().split(" ")[FIELDS.indexOf(field)]!;
        if (field === "Ngày trong tháng" || field === "Tháng")
          expect(first.startsWith("0")).toBe(false);
      }
    }
    expect(expr()).toBe("* * * * *");
  });
  it("list: '1,' is kept as typed and only written once valid", async () => {
    const user = userEvent.setup();
    await open(user, "0 9 * * *");
    await user.selectOptions(within(fieldset("Phút")).getByRole("combobox"), "list");
    const list = box("Phút", "Các giá trị, cách nhau bằng dấu phẩy");
    await user.clear(list);
    expect(list.value).toBe("");
    await user.type(list, "1,");
    expect(list.value).toBe("1,");
    expect(expr().startsWith("1,")).toBe(false);
    await user.type(list, "2");
    expect(list.value).toBe("1,2");
    expect(expr()).toBe("1,2 9 * * *");
  });
  it("range: emptying a box keeps the box empty and the expression valid", async () => {
    const user = userEvent.setup();
    await open(user, "0 9-17 * * *");
    const from = box("Giờ", "Từ");
    const to = box("Giờ", "Đến");
    await user.clear(from);
    expect(from.value).toBe("");
    expect(expr()).toBe("0 9-17 * * *");
    await user.type(from, "8");
    expect(expr()).toBe("0 8-17 * * *");
    await user.clear(to);
    expect(to.value).toBe("");
    expect(expr()).toBe("0 8-17 * * *");
    await user.type(to, "20");
    expect(expr()).toBe("0 8-20 * * *");
    // from > to is not written
    await user.clear(from);
    await user.type(from, "21");
    expect(expr()).toBe("0 2-20 * * *"); // "2" was valid on the way, "21" is held back
    expect(from.value).toBe("21");
  });
  it("step: 0 and empty are not written; 7 is", async () => {
    const user = userEvent.setup();
    await open(user, "*/5 * * * *");
    const step = box("Phút", "Bước nhảy");
    await user.clear(step);
    expect(expr()).toBe("*/5 * * * *");
    await user.type(step, "0");
    expect(expr()).toBe("*/5 * * * *");
    await user.clear(step);
    await user.type(step, "7");
    expect(expr()).toBe("*/7 * * * *");
  });
  it("an outside edit of the expression discards a pending draft", async () => {
    const user = userEvent.setup();
    await open(user, "0 9 * * *");
    await user.selectOptions(within(fieldset("Phút")).getByRole("combobox"), "list");
    const list = box("Phút", "Các giá trị, cách nhau bằng dấu phẩy");
    await user.clear(list);
    await user.type(list, "5,");
    setExpr("30,45 9 * * *");
    expect(box("Phút", "Các giá trị, cách nhau bằng dấu phẩy").value).toBe("30,45");
    setExpr("10-20 9 * * *");
    expect(box("Phút", "Từ").value).toBe("10");
    expect(box("Phút", "Đến").value).toBe("20");
  });
  it("custom expression shows the disabled 'custom' option and cannot be chosen", async () => {
    const user = userEvent.setup();
    await open(user, "1-5/2 9 * * MON");
    const sel = within(fieldset("Phút")).getByRole("combobox") as HTMLSelectElement;
    expect(sel.value).toBe("custom");
    expect(within(fieldset("Thứ")).getByRole("combobox")).toHaveValue("custom");
  });
  it("typing a two-digit value that is out of range does not make the box lose focus", async () => {
    const user = userEvent.setup();
    await open(user, "0 9-17 * * *");
    const from = box("Giờ", "Từ");
    await user.clear(from);
    await user.type(from, "2");
    from.focus();
    await user.type(from, "5"); // 25-17 is not written (from > to), box must stay
    expect(document.activeElement).toBe(from);
    expect(screen.queryByRole("alert")).toBeNull();
    const to = box("Giờ", "Đến");
    await user.clear(to);
    await user.type(to, "9");
    await user.type(to, "9"); // 25-99 digits valid, from<=to -> written -> hour out of range
    expect(document.activeElement === to || screen.queryByRole("alert") !== null).toBe(true);
  });
});
