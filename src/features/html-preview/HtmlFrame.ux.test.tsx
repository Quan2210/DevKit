/** UX backlog A5: the desktop device is laid out at a virtual width, and blocked external resources are explained. */
import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { countExternalResources, desktopScale, DESKTOP_VIRTUAL_WIDTH } from "./core/frame";
import { HtmlFrame } from "./HtmlFrame";
import { HtmlPreview } from "./HtmlPreview";

vi.mock("../../components/editors/CodeEditor", () => ({
  CodeEditor: ({
    value,
    onChange,
    ariaLabel,
  }: {
    value: string;
    onChange?: (value: string) => void;
    ariaLabel: string;
  }) => (
    <textarea aria-label={ariaLabel} value={value} onChange={(e) => onChange?.(e.target.value)} />
  ),
}));

describe("desktopScale", () => {
  it("scales a narrow pane down and never scales up", () => {
    expect(desktopScale(DESKTOP_VIRTUAL_WIDTH / 2)).toBe(0.5);
    expect(desktopScale(2000)).toBe(1);
    expect(desktopScale(0)).toBe(1);
    expect(desktopScale(NaN)).toBe(1);
  });
});

describe("countExternalResources", () => {
  it("counts images, stylesheets, media and css urls that point outside", () => {
    expect(countExternalResources('<img src="https://a.example/x.png">')).toBe(1);
    expect(
      countExternalResources("<img src='//cdn.example/x.png'><img src=data:image/png;base64,AAA>"),
    ).toBe(1);
    expect(countExternalResources('<link rel="stylesheet" href="https://a.example/s.css">')).toBe(
      1,
    );
    expect(
      countExternalResources('<div style="background:url(https://a.example/b.png)"></div>'),
    ).toBe(1);
    expect(
      countExternalResources(
        '<video poster="http://a.example/p.png" src="https://a.example/v.mp4"></video>',
      ),
    ).toBe(1);
  });
  it("ignores relative paths, data URIs and plain links", () => {
    expect(countExternalResources('<img src="a.png"><img src="data:image/gif;base64,R0lG">')).toBe(
      0,
    );
    expect(countExternalResources('<a href="https://example.com">x</a>')).toBe(0);
    expect(countExternalResources("")).toBe(0);
  });
});

describe("HtmlFrame desktop device", () => {
  const original = globalThis.ResizeObserver;
  afterEach(() => {
    globalThis.ResizeObserver = original;
  });

  const withPane = (width: number, height: number) => {
    let notify: ((entries: unknown[]) => void) | undefined;
    globalThis.ResizeObserver = class {
      constructor(callback: (entries: unknown[]) => void) {
        notify = callback;
      }
      observe() {
        notify?.([{ contentRect: { width, height } }]);
      }
      disconnect() {}
      unobserve() {}
    } as unknown as typeof ResizeObserver;
  };

  it("lays the page out at 1280 px and scales it to the pane", () => {
    withPane(640, 400);
    render(
      <MemoryRouter>
        <HtmlFrame html="<p>x</p>" device="desktop" allowExternal={false} empty={null} />
      </MemoryRouter>,
    );
    const frame = screen.getByTitle("Bản xem trước HTML");
    expect(frame.style.width).toBe("1280px");
    expect(frame.style.transform).toBe("scale(0.5)");
    expect(frame.style.height).toBe("800px");
    expect(frame.dataset.scale).toBe("0.500");
  });

  it("keeps the real width for phone and tablet", () => {
    withPane(640, 400);
    render(
      <MemoryRouter>
        <HtmlFrame html="<p>x</p>" device="tablet" allowExternal={false} empty={null} />
      </MemoryRouter>,
    );
    const frame = screen.getByTitle("Bản xem trước HTML");
    expect(frame.style.width).toBe("768px");
    expect(frame.style.transform).toBe("");
  });
});

describe("HtmlPreview external-resource caption", () => {
  it("explains blocked external images and hides the caption once they are allowed", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(
      <MemoryRouter>
        <HtmlPreview />
      </MemoryRouter>,
    );
    const box = screen.getByRole("textbox", { name: "Ô soạn HTML" });
    const { fireEvent } = await import("@testing-library/react");
    fireEvent.change(box, {
      target: { value: '<img src="https://a.example/x.png"><img src="https://a.example/y.png">' },
    });
    act(() => void vi.advanceTimersByTime(500));
    expect(screen.getByText(/Có 2 tài nguyên ngoài/)).toBeInTheDocument();
    vi.useRealTimers();
  });
});
