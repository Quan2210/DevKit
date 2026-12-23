import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PlayLink } from "./PlayLink";

describe("PlayLink", () => {
  it("opens KunPlay in a new tab with only the theme and language", () => {
    render(<PlayLink />);
    const link = screen.getByRole("link", { name: "Giải lao với KunPlay (mở tab mới)" });
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link).toHaveAttribute(
      "href",
      "https://kunplay.quanman22102000.workers.dev/?ref=devkit&lang=vi&theme=auto",
    );
  });
});
