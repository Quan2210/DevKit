import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QrCodeGenerator } from "./QrCodeGenerator";

const WIFI = "WIFI:T:WPA;S:Nha;P:SUPER-SECRET-pw;;";

// The reading itself is covered by decode.test.ts and the e2e suite: here the worker just answers.
let answer: string | null = null;
let latin1: true | undefined;
/** When set, replies are kept here instead of being sent. */
let held: Array<() => void> | null = null;
let posted = 0;
class FakeWorker {
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: unknown;
  postMessage({ id }: { id: number }) {
    posted += 1;
    const found = answer === null ? null : { text: answer, latin1 };
    const reply = () => this.onmessage?.({ data: { id, found } });
    if (held) held.push(reply);
    else queueMicrotask(reply);
  }
  terminate() {}
}

const bitmapClose = vi.fn();
/** Alpha of every pixel the fake canvas reports. */
let alpha = 255;

function fakeStream(deviceId = "back") {
  const listeners: Array<() => void> = [];
  const track = {
    stop: vi.fn(),
    getSettings: () => ({ deviceId }),
    addEventListener: (_: string, listener: () => void) => listeners.push(listener),
    end: () => listeners.forEach((listener) => listener()),
  };
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  return { stream: stream as unknown as MediaStream, track };
}

const getUserMedia = vi.fn();
const enumerateDevices = vi.fn();

beforeEach(() => {
  answer = null;
  latin1 = undefined;
  held = null;
  alpha = 255;
  posted = 0;
  localStorage.clear();
  sessionStorage.clear();
  vi.stubGlobal("Worker", FakeWorker);
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn(async () => ({ width: 100, height: 100, close: bitmapClose })),
  );
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia, enumerateDevices },
  });
  enumerateDevices.mockResolvedValue([{ kind: "videoinput", deviceId: "back" }]);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    () =>
      ({
        fillRect: vi.fn(),
        drawImage: vi.fn(),
        getImageData: (_x: number, _y: number, width: number, height: number) => ({
          data: new Uint8ClampedArray([0, 0, 0, alpha]),
          width,
          height,
        }),
      }) as unknown as GPUCanvasContext,
  );
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(HTMLVideoElement.prototype, "videoWidth", "get").mockReturnValue(640);
  vi.spyOn(HTMLVideoElement.prototype, "videoHeight", "get").mockReturnValue(480);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  getUserMedia.mockReset();
  bitmapClose.mockReset();
  delete (document as { hidden?: boolean }).hidden;
});

async function openReader() {
  const user = userEvent.setup({ applyAccept: false });
  const view = render(
    <MemoryRouter>
      <QrCodeGenerator />
    </MemoryRouter>,
  );
  await user.click(screen.getByRole("radio", { name: "Đọc mã" }));
  return { user, ...view };
}

const png = () => {
  const bytes = new Uint8Array(32);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  bytes[19] = 100;
  bytes[23] = 100;
  return new File([bytes], "qr.png", { type: "image/png" });
};
const picker = () => document.querySelector<HTMLInputElement>('input[type="file"]')!;
const raw = () => screen.findByRole("group", { name: "Nội dung gốc" });
const startButton = () => screen.getByRole("button", { name: "Quét bằng camera" });
const live = () => screen.findByText("Đưa mã QR vào khung hình.");

describe("QR reader: mode and files", () => {
  it("keeps what was typed in create mode while reading", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <QrCodeGenerator />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText("Văn bản"), { target: { value: "giữ lại" } });
    await user.click(screen.getByRole("radio", { name: "Đọc mã" }));
    expect(screen.queryByLabelText("Văn bản")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Chia sẻ cài đặt" })).not.toBeInTheDocument();
    expect(getUserMedia).not.toHaveBeenCalled();
    await user.click(screen.getByRole("radio", { name: "Tạo mã" }));
    expect(screen.getByLabelText("Văn bản")).toHaveValue("giữ lại");
  });

  it("reads a picked picture, closes the bitmap and clears on request", async () => {
    answer = "https://example.com/x";
    const { user, container } = await openReader();
    await user.upload(picker(), png());
    expect(await screen.findByRole("group", { name: "Nội dung gốc" })).toHaveTextContent(answer);
    expect(screen.getByRole("group", { name: "Loại nội dung" })).toHaveTextContent("URL");
    expect(container.querySelector("a[href^='https://example.com']")).toBeNull();
    expect(bitmapClose).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Xóa" }));
    expect(screen.queryByRole("group", { name: "Nội dung gốc" })).not.toBeInTheDocument();
  });

  it("hides the Wi-Fi password, also in the raw content, until asked", async () => {
    answer = WIFI;
    const { user } = await openReader();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await user.upload(picker(), png());
    await screen.findByRole("group", { name: "Nội dung gốc" });
    expect(document.body.textContent).not.toContain("SUPER-SECRET");
    expect(screen.queryByRole("button", { name: "Sao chép Nội dung gốc" })).not.toBeInTheDocument();
    expect(writeText).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Sao chép Mật khẩu Wi-Fi" }));
    expect(writeText).toHaveBeenLastCalledWith("SUPER-SECRET-pw");
    await user.click(screen.getByRole("checkbox", { name: "Hiện mật khẩu" }));
    expect(screen.getByRole("group", { name: "Nội dung gốc" })).toHaveTextContent(WIFI);
    for (const store of [localStorage, sessionStorage]) {
      expect(JSON.stringify({ ...store })).not.toContain("SUPER-SECRET");
    }
  });

  it("reads a pasted picture", async () => {
    answer = "dán";
    await openReader();
    const file = png();
    fireEvent.paste(document.body, { clipboardData: { files: [file] } });
    expect(await screen.findByRole("group", { name: "Nội dung gốc" })).toHaveTextContent("dán");
  });

  it.each([
    [new File(["<svg/>"], "a.svg", { type: "image/svg+xml" }), /Chỉ đọc được ảnh PNG/],
    [new File([new Uint8Array(10 * 1024 * 1024 + 1)], "a.png", { type: "image/png" }), /10 MB/],
    [new File(["not a picture"], "a.png", { type: "image/png" }), /Chỉ đọc được ảnh PNG/],
  ])("refuses a wrong file %#", async (file, message) => {
    const { user } = await openReader();
    await user.upload(picker(), file);
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(posted).toBe(0);
  });

  it("says so when there is no code, after trying several sizes", async () => {
    const { user } = await openReader();
    await user.upload(picker(), png());
    expect(await screen.findByRole("alert")).toHaveTextContent("Không tìm thấy mã QR");
    expect(posted).toBeGreaterThan(1);
  });

  it("says so when the picture cannot be opened", async () => {
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(async () => {
        throw new Error("bad");
      }),
    );
    const { user } = await openReader();
    await user.upload(picker(), png());
    expect(await screen.findByRole("alert")).toHaveTextContent("Không mở được ảnh");
  });
});

describe("QR reader: passwords, encodings and order", () => {
  it.each([
    ["WIFI:S:dup;T:WPA;P:DupSecret55;P:;;", "DupSecret55"],
    ["WIFI:T:WPA; S:sp; P:SpaceSecret44;;", "SpaceSecret44"],
    ["WIFI:S:home;\nP:NewlineSecret;;", "NewlineSecret"],
    ["WIFI:S:home\nP:GluedSecret;;", "GluedSecret"],
    ["WIFI:S:home;P:ab;TailSecret;;", "TailSecret"],
    ["WIFI:S:home;P:ab;a:KeyLikeSecret", "KeyLikeSecret"],
    ["WIFI:S:home;PWD:OtherSecret;;", "OtherSecret"],
  ])("never shows the password of %j before asking", async (code, secret) => {
    answer = code;
    const { user } = await openReader();
    await user.upload(picker(), png());
    await raw();
    expect(document.body.textContent).not.toContain(secret);
    expect(screen.queryByRole("button", { name: "Sao chép Nội dung gốc" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: "Hiện mật khẩu" }));
    expect(await raw()).toHaveTextContent(secret);
  });

  it("warns that bytes which are not UTF-8 may differ", async () => {
    answer = "caf\u00e9";
    latin1 = true;
    const { user } = await openReader();
    await user.upload(picker(), png());
    await raw();
    expect(screen.getByText(/không phải UTF-8/)).toBeInTheDocument();
  });

  it("announces that it is reading", async () => {
    held = [];
    const { user } = await openReader();
    await user.upload(picker(), png());
    await waitFor(() => expect(held).toHaveLength(1));
    expect(screen.getAllByRole("status").some((node) => node.textContent === "Đang đọc mã…")).toBe(
      true,
    );
  });

  it.each([
    [255, false],
    [0, true],
  ])("tries a dark background only for see-through pictures (alpha %i)", async (value, retried) => {
    alpha = value;
    const { user } = await openReader();
    await user.upload(picker(), png());
    await screen.findByRole("alert");
    // candidateSides of a 100 px picture: five sizes per background.
    expect(posted).toBe(retried ? 10 : 5);
  });

  it("ignores the answer for an earlier picture that arrives last", async () => {
    held = [];
    const { user } = await openReader();
    answer = "ảnh cũ";
    await user.upload(picker(), png());
    await waitFor(() => expect(held).toHaveLength(1));
    answer = "ảnh mới";
    await user.upload(picker(), png());
    await waitFor(() => expect(held).toHaveLength(2));
    await act(async () => held![1]!());
    await act(async () => held![0]!());
    expect(await raw()).toHaveTextContent("ảnh mới");
    expect(screen.queryByText("ảnh cũ")).not.toBeInTheDocument();
  });

  it("closes and ignores an earlier picture that is opened last", async () => {
    let openFirst: (value: ImageBitmap) => void = () => {};
    const slowClose = vi.fn();
    vi.mocked(createImageBitmap).mockReturnValueOnce(
      new Promise((resolve) => (openFirst = resolve)),
    );
    answer = "ảnh mới";
    const { user } = await openReader();
    await user.upload(picker(), png());
    await waitFor(() => expect(createImageBitmap).toHaveBeenCalledTimes(1));
    await user.upload(picker(), png());
    expect(await raw()).toHaveTextContent("ảnh mới");
    await act(async () => openFirst({ width: 100, height: 100, close: slowClose }));
    expect(slowClose).toHaveBeenCalled();
    expect(posted).toBe(1);
  });

  it("puts focus on the pick button after clearing", async () => {
    answer = "x";
    const { user } = await openReader();
    await user.upload(picker(), png());
    await raw();
    await user.click(screen.getByRole("button", { name: "Xóa" }));
    expect(screen.getByRole("button", { name: "Chọn ảnh" })).toHaveFocus();
  });

  it("reads a dropped picture and swallows a drop beside the zone", async () => {
    answer = "thả";
    await openReader();
    const dataTransfer = { types: ["Files"], files: [png()], dropEffect: "copy" };
    // false: preventDefault was called, so the browser does not open the file.
    expect(fireEvent.dragOver(document.body, { dataTransfer })).toBe(false);
    expect(fireEvent.drop(document.body, { dataTransfer })).toBe(false);
    expect(posted).toBe(0);
    fireEvent.drop(screen.getByTestId("qr-dropzone"), { dataTransfer });
    expect(await raw()).toHaveTextContent("thả");
  });
});

describe("QR reader: camera", () => {
  it.each([
    ["NotAllowedError", /từ chối quyền/],
    ["NotFoundError", /Không tìm thấy camera/],
    ["NotReadableError", /đang được ứng dụng khác/],
  ])("explains %s", async (name, message) => {
    getUserMedia.mockRejectedValue(new DOMException("x", name));
    const { user } = await openReader();
    await user.click(startButton());
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(startButton()).toBeInTheDocument();
  });

  it("explains a browser without camera support", async () => {
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: undefined });
    const { user } = await openReader();
    await user.click(startButton());
    expect(screen.getByRole("alert")).toHaveTextContent("không hỗ trợ camera");
  });

  it("asks for video only, and stops the tracks on the stop button", async () => {
    const { stream, track } = fakeStream();
    getUserMedia.mockResolvedValue(stream);
    const { user } = await openReader();
    await user.click(startButton());
    await live();
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: false,
      video: { facingMode: { ideal: "environment" } },
    });
    expect(screen.queryByRole("button", { name: "Đổi camera" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Dừng camera" }));
    expect(track.stop).toHaveBeenCalled();
    expect(startButton()).toBeInTheDocument();
  });

  it("stops the camera once a code is read", async () => {
    answer = "từ camera";
    const { stream, track } = fakeStream();
    getUserMedia.mockResolvedValue(stream);
    const { user } = await openReader();
    await user.click(startButton());
    expect(await screen.findByRole("group", { name: "Nội dung gốc" })).toHaveTextContent(answer);
    expect(track.stop).toHaveBeenCalled();
    expect(startButton()).toBeInTheDocument();
  });

  it.each([
    [
      "switching to create",
      async (user: ReturnType<typeof userEvent.setup>) => {
        await user.click(screen.getByRole("radio", { name: "Tạo mã" }));
      },
    ],
    [
      "a hidden tab",
      async () => {
        Object.defineProperty(document, "hidden", { configurable: true, value: true });
        fireEvent(document, new Event("visibilitychange"));
      },
    ],
    [
      "leaving the page",
      async () => {
        fireEvent(window, new Event("pagehide"));
      },
    ],
    [
      "picking a picture",
      async (user: ReturnType<typeof userEvent.setup>) => {
        await user.upload(picker(), png());
      },
    ],
  ])("stops the tracks on %s", async (_, leave) => {
    const { stream, track } = fakeStream();
    getUserMedia.mockResolvedValue(stream);
    const { user } = await openReader();
    await user.click(startButton());
    await live();
    await leave(user);
    expect(track.stop).toHaveBeenCalled();
  });

  it("stops the tracks on unmount", async () => {
    const { stream, track } = fakeStream();
    getUserMedia.mockResolvedValue(stream);
    const { user, unmount } = await openReader();
    await user.click(startButton());
    await live();
    unmount();
    expect(track.stop).toHaveBeenCalled();
  });

  it("reports and releases a camera that disconnects", async () => {
    const { stream, track } = fakeStream();
    getUserMedia.mockResolvedValue(stream);
    const { user } = await openReader();
    await user.click(startButton());
    await live();
    act(() => track.end());
    expect(screen.getByRole("alert")).toHaveTextContent("ngắt kết nối");
    expect(track.stop).toHaveBeenCalled();
  });

  it.each(["the stop button", "unmount"])(
    "stops a stream that arrives after %s (permission still pending)",
    async (how) => {
      const { stream, track } = fakeStream();
      let grant: (value: MediaStream) => void = () => {};
      getUserMedia.mockReturnValue(new Promise<MediaStream>((resolve) => (grant = resolve)));
      const { user, unmount } = await openReader();
      await user.click(startButton());
      if (how === "unmount") unmount();
      else await user.click(screen.getByRole("button", { name: "Dừng camera" }));
      await act(async () => grant(stream));
      expect(track.stop).toHaveBeenCalled();
      expect(screen.queryByText("Đưa mã QR vào khung hình.")).not.toBeInTheDocument();
    },
  );

  it.each(["picking a picture", "hiding the tab"])(
    "stops a stream granted after %s",
    async (how) => {
      const { stream, track } = fakeStream();
      let grant: (value: MediaStream) => void = () => {};
      getUserMedia.mockReturnValue(new Promise<MediaStream>((resolve) => (grant = resolve)));
      const { user } = await openReader();
      await user.click(startButton());
      if (how === "picking a picture") await user.upload(picker(), png());
      else {
        Object.defineProperty(document, "hidden", { configurable: true, value: true });
        fireEvent(document, new Event("visibilitychange"));
      }
      await act(async () => grant(stream));
      expect(track.stop).toHaveBeenCalled();
      expect(startButton()).toBeInTheDocument();
    },
  );

  it("switches between two cameras, stopping the first", async () => {
    const first = fakeStream("back");
    const second = fakeStream("front");
    getUserMedia.mockResolvedValueOnce(first.stream).mockResolvedValueOnce(second.stream);
    enumerateDevices.mockResolvedValue([
      { kind: "videoinput", deviceId: "back" },
      { kind: "videoinput", deviceId: "front" },
    ]);
    const { user } = await openReader();
    await user.click(startButton());
    const button = await screen.findByRole("button", { name: "Đổi camera" });
    await user.click(button);
    expect(button).toHaveFocus();
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2));
    expect(getUserMedia).toHaveBeenLastCalledWith({
      audio: false,
      video: { deviceId: { exact: "front" } },
    });
    expect(first.track.stop).toHaveBeenCalled();
    expect(second.track.stop).not.toHaveBeenCalled();
  });
});
