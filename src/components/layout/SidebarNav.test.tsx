import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { storage, STORAGE_KEYS } from "../../lib/storage";
import { GROUPS, listedTools, TOOLS } from "../../registry/tools.meta";
import { SidebarNav } from "./SidebarNav";

const renderNav = () =>
  render(
    <MemoryRouter>
      <SidebarNav tools={listedTools()} showSearch={false} />
    </MemoryRouter>,
  );

describe("SidebarNav groups", () => {
  beforeEach(() => storage.remove(STORAGE_KEYS.sidebarCollapsedGroups));

  it("folds a group, remembers it and exposes aria-expanded", async () => {
    const user = userEvent.setup();
    const first = renderNav();
    const toggle = screen.getByRole("button", { name: "Dữ liệu" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "JSON Formatter" })).toBeVisible();

    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("link", { name: "JSON Formatter" })).not.toBeInTheDocument();

    // A fresh mount reads the saved state.
    first.unmount();
    renderNav();
    expect(screen.getByRole("button", { name: "Dữ liệu" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("toggles from the keyboard", async () => {
    const user = userEvent.setup();
    renderNav();
    screen.getByRole("button", { name: "Dữ liệu" }).focus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("button", { name: "Dữ liệu" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    await user.keyboard(" ");
    expect(screen.getByRole("button", { name: "Dữ liệu" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("lists Case Converter under Lập trình", () => {
    expect(TOOLS.find((tool) => tool.id === "case-converter")?.group).toBe("developer");
    expect(GROUPS.some((group) => group.id === "developer")).toBe(true);
  });
});
