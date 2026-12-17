import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QrCodeGenerator } from "./QrCodeGenerator";

const toPngBlob = vi.hoisted(() => vi.fn());
vi.mock("./core/render", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./core/render")>()),
  toPngBlob,
}));

class FakeClipboardItem {
  constructor(readonly items: Record<string, Promise<Blob> | Blob>) {}
}

const renderTool = () =>
  render(
    <MemoryRouter>
      <QrCodeGenerator />
    </MemoryRouter>,
  );
const type = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  toPngBlob.mockReset();
  vi.stubGlobal("ClipboardItem", FakeClipboardItem);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("QR image copy (F8)", () => {
  it("calls clipboard.write inside the click with a promise, not an awaited blob", async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { write }, configurable: true });
    const blob = new Blob(["png"], { type: "image/png" });
    toPngBlob.mockResolvedValue(blob);
    renderTool();
    type("Văn bản", "hello");
    fireEvent.click(screen.getByRole("button", { name: "Sao chép ảnh" }));
    // no await between the click and this check: the write must already have happened
    expect(write).toHaveBeenCalledTimes(1);
    const item = write.mock.calls[0]?.[0][0] as FakeClipboardItem;
    const data = item.items["image/png"];
    expect(data).toBeInstanceOf(Promise);
    await expect(data).resolves.toBe(blob);
  });

  it("shows an error when the PNG cannot be made, and clears it when the content changes", async () => {
    const write = vi.fn().mockImplementation(async (items: FakeClipboardItem[]) => {
      await items[0]?.items["image/png"];
    });
    Object.defineProperty(navigator, "clipboard", { value: { write }, configurable: true });
    toPngBlob.mockResolvedValue(null);
    renderTool();
    type("Văn bản", "hello");
    fireEvent.click(screen.getByRole("button", { name: "Sao chép ảnh" }));
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("Không sao chép được ảnh"),
    );
    type("Văn bản", "hello world");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("clears the error when a colour changes", async () => {
    Object.defineProperty(navigator, "clipboard", {
      value: { write: vi.fn() },
      configurable: true,
    });
    vi.stubGlobal("ClipboardItem", undefined);
    renderTool();
    type("Văn bản", "hello");
    fireEvent.click(screen.getByRole("button", { name: "Sao chép ảnh" }));
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText(/Màu mã/), { target: { value: "#112233" } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
