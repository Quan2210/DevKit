import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import { STORAGE_KEYS } from "../../lib/storage";
import { listedTools } from "../../registry/tools.meta";
import { QuickSearch } from "./QuickSearch";

function Where() {
  return <output data-testid="where">{useLocation().pathname}</output>;
}

const renderSearch = () =>
  render(
    <MemoryRouter>
      <QuickSearch tools={listedTools()} />
      <Where />
    </MemoryRouter>,
  );

afterEach(() => localStorage.clear());

describe("QuickSearch", () => {
  it("opens the menu on focus with parent groups and every tool listed", async () => {
    const user = userEvent.setup();
    renderSearch();
    await user.click(screen.getByRole("combobox", { name: "Tìm nhanh trang" }));
    const list = screen.getByRole("listbox");
    expect(within(list).getByText("Dữ liệu")).toBeInTheDocument();
    const options = within(list).getAllByRole("option");
    const groups = list.querySelectorAll('[role="presentation"]');
    expect(groups.length).toBeGreaterThan(1);
    expect(options.length).toBeGreaterThan(10);
  });

  it("opens with Ctrl+K and filters as you type, bringing a matching group's tools", async () => {
    const user = userEvent.setup();
    renderSearch();
    await user.keyboard("{Control>}k{/Control}");
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    await user.keyboard("màu");
    const list = screen.getByRole("listbox");
    expect(within(list).getByText("Màu sắc")).toBeInTheDocument();
    expect(within(list).getByRole("option", { name: /Color Picker/ })).toBeInTheDocument();
    expect(within(list).queryByRole("option", { name: /JSON Formatter/ })).not.toBeInTheDocument();
  });

  it("says so when nothing matches", async () => {
    const user = userEvent.setup();
    renderSearch();
    await user.type(screen.getByRole("combobox"), "zzzz");
    expect(screen.getByRole("listbox")).toHaveTextContent("Không có công cụ nào khớp");
  });

  it("Enter opens the first result without any arrow key", async () => {
    const user = userEvent.setup();
    renderSearch();
    await user.keyboard("{Control>}k{/Control}");
    await user.keyboard("jwt");
    await user.keyboard("{Enter}");
    expect(screen.getByTestId("where")).toHaveTextContent("/tools/jwt-decoder");
  });

  it("lists the recent tools first while the query is empty, and Enter opens the first one", async () => {
    localStorage.setItem(STORAGE_KEYS.recentTools, JSON.stringify("base64,json"));
    const user = userEvent.setup();
    renderSearch();
    const box = screen.getByRole("combobox", { name: "Tìm nhanh trang" });
    await user.click(box);
    const list = screen.getByRole("listbox");
    expect(within(list).getByText("Gần đây")).toBeInTheDocument();
    expect(within(list).getAllByRole("option")[0]).toHaveTextContent("Base64");
    expect(within(list).getAllByRole("option")[1]).toHaveTextContent("JSON Formatter");
    await user.keyboard("{Enter}");
    expect(screen.getByTestId("where")).toHaveTextContent("/tools/base64");
  });

  it("hides the recent group as soon as something is typed", async () => {
    localStorage.setItem(STORAGE_KEYS.recentTools, JSON.stringify("base64"));
    const user = userEvent.setup();
    renderSearch();
    await user.type(screen.getByRole("combobox", { name: "Tìm nhanh trang" }), "uuid");
    expect(within(screen.getByRole("listbox")).queryByText("Gần đây")).not.toBeInTheDocument();
  });
});
