import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import { STORAGE_KEYS } from "../lib/storage";
import Home from "./home";

const renderHome = () =>
  render(
    <MemoryRouter>
      <Home />
    </MemoryRouter>,
  );

afterEach(() => localStorage.clear());

describe("Home", () => {
  it("renders a single h1 and lists every released tool as a link", () => {
    renderHome();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    const list = screen.getByRole("region", { name: "Danh sách công cụ" });
    for (const name of ["JSON Formatter", "Base64", "JWT Decoder", "UUID Generator"]) {
      expect(within(list).getByRole("link", { name: new RegExp(name) })).toBeInTheDocument();
    }
  });

  it("filters by name, description or keyword and explains an empty result", async () => {
    const user = userEvent.setup();
    renderHome();
    await user.type(screen.getByRole("searchbox", { name: "Tìm công cụ" }), "guid");
    const list = screen.getByRole("region", { name: "Danh sách công cụ" });
    expect(within(list).getAllByRole("link")).toHaveLength(1);
    expect(within(list).getByRole("link", { name: /UUID Generator/ })).toBeInTheDocument();
    await user.clear(screen.getByRole("searchbox", { name: "Tìm công cụ" }));
    await user.type(screen.getByRole("searchbox", { name: "Tìm công cụ" }), "zzzz");
    expect(screen.getByRole("status")).toHaveTextContent("Không có công cụ nào khớp");
  });

  it("shows the recent tools (ids only) when nothing is typed, and forgets them on request", async () => {
    localStorage.setItem(STORAGE_KEYS.recentTools, JSON.stringify("base64,json,nope"));
    const user = userEvent.setup();
    renderHome();
    const recent = screen.getByRole("region", { name: "Gần đây" });
    expect(
      within(recent)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["Base64", "JSON Formatter"]);
    await user.type(screen.getByRole("searchbox", { name: "Tìm công cụ" }), "uuid");
    expect(screen.queryByRole("region", { name: "Gần đây" })).not.toBeInTheDocument();
    await user.clear(screen.getByRole("searchbox", { name: "Tìm công cụ" }));
    await user.click(screen.getByRole("button", { name: "Xóa danh sách gần đây" }));
    expect(screen.queryByRole("region", { name: "Gần đây" })).not.toBeInTheDocument();
    expect(localStorage.getItem(STORAGE_KEYS.recentTools)).toBeNull();
  });

  it("shows no recent block on a fresh device", () => {
    renderHome();
    expect(screen.queryByRole("region", { name: "Gần đây" })).not.toBeInTheDocument();
  });
});
