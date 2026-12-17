import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { CaseConverter } from "./case-converter/CaseConverter";
import { DataConverter } from "./data-converter/DataConverter";

vi.mock("../components/editors/CodeEditor", () => ({
  CodeEditor: ({
    value,
    onChange,
    readOnly,
    ariaLabel,
  }: {
    value: string;
    onChange?: (v: string) => void;
    readOnly?: boolean;
    ariaLabel: string;
  }) => (
    <textarea
      aria-label={ariaLabel}
      value={value}
      readOnly={readOnly}
      onChange={(e) => onChange?.(e.target.value)}
    />
  ),
}));
const mount = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);
const big = (n: number) => `{"a":"${"x".repeat(n)}"}`;

describe("QA3 Case Converter > 200,000 characters runs on request", () => {
  const input = () => screen.getByRole("textbox", { name: "Văn bản" });
  it("does not convert while typing, converts on Chuyển đổi, labels the result 'previous' after an edit", async () => {
    mount(<CaseConverter />);
    fireEvent.change(input(), { target: { value: "hello world " + "ab ".repeat(70_000) } });
    expect(screen.getByText("Dữ liệu lớn: bấm Chuyển đổi để chạy.")).toBeInTheDocument();
    expect(screen.queryByText("camelCase")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Chuyển đổi" }));
    await waitFor(() => expect(screen.getByText("camelCase")).toBeInTheDocument());
    expect(screen.queryByText(/Kết quả trước đó/)).toBeNull();
    fireEvent.change(input(), { target: { value: "different " + "ab ".repeat(70_000) } });
    expect(screen.getByText(/Kết quả trước đó/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Chuyển đổi" }));
    await waitFor(() => expect(screen.queryByText(/Kết quả trước đó/)).toBeNull());
  });
  it("exactly 200,000 characters is still live; 200,001 is not", () => {
    mount(<CaseConverter />);
    fireEvent.change(input(), { target: { value: "a".repeat(200_000) } });
    expect(screen.queryByRole("button", { name: "Chuyển đổi" })).toBeNull();
    fireEvent.change(input(), { target: { value: "a".repeat(200_001) } });
    expect(screen.getByRole("button", { name: "Chuyển đổi" })).toBeInTheDocument();
  });
  it("shrinking below the limit returns to live conversion", async () => {
    mount(<CaseConverter />);
    fireEvent.change(input(), { target: { value: "a ".repeat(110_000) } });
    fireEvent.click(screen.getByRole("button", { name: "Chuyển đổi" }));
    fireEvent.change(input(), { target: { value: "hello world" } });
    await waitFor(() => expect(screen.getByText("helloWorld")).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "Chuyển đổi" })).toBeNull();
  });
});

describe("QA3 Data Converter large input then edit", () => {
  const src = () => screen.getByRole("textbox", { name: "Dữ liệu nguồn" }) as HTMLTextAreaElement;
  const out = () =>
    screen.getByRole("textbox", { name: "Kết quả chuyển đổi" }) as HTMLTextAreaElement;
  it("keeps the old result labelled as previous until it is run again", async () => {
    mount(<DataConverter />);
    fireEvent.change(src(), { target: { value: big(200_100) } });
    expect(out().value).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "Chuyển đổi" }));
    await waitFor(() => expect(out().value.startsWith("a: ")).toBe(true));
    expect(screen.queryByText(/Kết quả trước đó/)).toBeNull();
    const before = out().value;
    fireEvent.change(src(), { target: { value: big(200_100).replace('"a"', '"b"') } });
    expect(out().value).toBe(before);
    expect(screen.getByText(/YAML · Kết quả trước đó/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Chuyển đổi" }));
    await waitFor(() => expect(out().value.startsWith("b: ")).toBe(true));
    expect(screen.queryByText(/Kết quả trước đó/)).toBeNull();
  });
  it("clearing and typing small input converts live again", async () => {
    mount(<DataConverter />);
    fireEvent.change(src(), { target: { value: big(200_100) } });
    fireEvent.click(screen.getByRole("button", { name: "Chuyển đổi" }));
    await waitFor(() => expect(out().value).not.toBe(""));
    fireEvent.change(src(), { target: { value: '{"k":1}' } });
    await waitFor(() => expect(out().value).toBe("k: 1\n"));
    expect(screen.queryByRole("button", { name: "Chuyển đổi" })).toBeNull();
    expect(screen.queryByText(/Kết quả trước đó/)).toBeNull();
  });
  it("big integers: loss note is visible in the UI for YAML -> JSON", async () => {
    mount(<DataConverter />);
    fireEvent.click(screen.getByRole("radio", { name: "YAML", checked: false }));
    fireEvent.change(src(), { target: { value: "a: 12345678901234567890" } });
    await waitFor(() => expect(screen.getByText(/Số nguyên vượt 2\^53/)).toBeInTheDocument());
  });
});
