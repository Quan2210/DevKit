import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi as vitest } from "vitest";
import { vi } from "../../i18n/locales/vi";
import { STORAGE_KEYS, storage } from "../../lib/storage";
import { BotLauncher } from "./BotLauncher";
import { BotLayer, resetBotSession } from "./BotLayer";
import { BotSettings } from "./BotSettings";
import { BOT_IDS, LINES_PER_BOT, botKey, lineKeys, moodKey, parseSelected } from "./bots";

const MOODS = ["happy", "wow", "wink", "hype", "sad", "sleepy"] as const;

// The storage keeps a copy in memory as well, so clearing localStorage alone is not enough.
const BOT_KEYS = [
  STORAGE_KEYS.botEnabled,
  STORAGE_KEYS.botSelected,
  STORAGE_KEYS.botMode,
  STORAGE_KEYS.botFreq,
  STORAGE_KEYS.botAnim,
  STORAGE_KEYS.botContext,
];
const resetStorage = () => {
  BOT_KEYS.forEach((key) => storage.remove(key));
  storage.remove(STORAGE_KEYS.botLauncher);
};

beforeEach(() => {
  resetStorage();
  resetBotSession();
});
afterEach(resetStorage);

describe("bot catalog", () => {
  it("has a name, every line and every mood line for each bot", () => {
    for (const id of BOT_IDS) {
      for (const key of [botKey(id, "name"), botKey(id, "special")]) {
        expect(vi[key], key).toBeTruthy();
      }
      expect(lineKeys(id)).toHaveLength(LINES_PER_BOT);
      for (const key of lineKeys(id)) expect(vi[key], key).toBeTruthy();
      for (const mood of MOODS) expect(vi[moodKey(id, mood)], `${id} ${mood}`).toBeTruthy();
    }
  });

  it("keeps only known bots in the stored list and never returns an empty list", () => {
    expect(parseSelected("pig,unknown,dog")).toEqual(["dog", "pig"]);
    expect(parseSelected("")).toEqual(["mochi"]);
    expect(parseSelected("nope")).toEqual(["mochi"]);
  });
});

describe("BotLayer by default", () => {
  it("keeps T1 Con on screen, walking all the time", () => {
    render(<BotLayer />);
    const bots = screen.getAllByRole("button", { name: /trợ lý nhỏ của Kun/ });
    expect(bots).toHaveLength(1);
    expect(bots[0]).toHaveAccessibleName(/T1 Con/);
    expect(document.querySelector('[data-bot="mochi"]')).toHaveClass("kb-loop");
  });

  it("stands still in the corner when walking is switched off", () => {
    storage.write(STORAGE_KEYS.botAnim, false);
    render(<BotLayer />);
    expect(document.querySelector('[data-bot="mochi"]')).toHaveClass("kb-parked");
  });
});

describe("BotLayer parked in the corner", () => {
  const park = (ids: string) => {
    storage.write(STORAGE_KEYS.botFreq, "click");
    storage.write(STORAGE_KEYS.botSelected, ids);
    storage.write(STORAGE_KEYS.botMode, "all");
  };

  it("shows every selected bot as a button and says a line when one is clicked", async () => {
    park("dog,mochi");
    const user = userEvent.setup();
    render(<BotLayer />);
    const buttons = screen.getAllByRole("button", { name: /trợ lý nhỏ của Kun/ });
    expect(buttons).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: /Gà Mẹ/ }));
    const status = screen
      .getAllByRole("status")
      .find((node) => /Gà Mẹ: /.test(node.textContent ?? ""));
    expect(status).toBeDefined();
    expect(screen.getByRole("button", { name: "Đóng lời thoại" })).toBeInTheDocument();
  });

  it("closes the line with the close button and with Escape", async () => {
    park("pig");
    const user = userEvent.setup();
    render(<BotLayer />);
    await user.click(screen.getByRole("button", { name: /Heo Mập/ }));
    await user.click(screen.getByRole("button", { name: "Đóng lời thoại" }));
    expect(screen.queryByRole("button", { name: "Đóng lời thoại" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Heo Mập/ }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("button", { name: "Đóng lời thoại" })).not.toBeInTheDocument();
  });

  it("does its special line on the fifth quick click", async () => {
    park("pup");
    const user = userEvent.setup();
    render(<BotLayer />);
    const bot = screen.getByRole("button", { name: /Mốc Xì/ });
    for (let i = 0; i < 5; i += 1) await user.click(bot);
    const layer = screen.getByTestId("bot-layer");
    expect(
      within(layer)
        .getAllByRole("status")
        .some((n) => n.textContent?.includes(vi["bot.pup.special"])),
    ).toBe(true);
  });

  it("shows nothing when the bots are switched off", () => {
    park("dog");
    storage.write(STORAGE_KEYS.botEnabled, false);
    render(<BotLayer />);
    expect(screen.queryByRole("button", { name: /trợ lý nhỏ của Kun/ })).not.toBeInTheDocument();
  });

  it("does not start a visit while the user is typing", () => {
    vitest.useFakeTimers();
    storage.write(STORAGE_KEYS.botFreq, "often");
    render(
      <>
        <input aria-label="gõ" />
        <BotLayer />
      </>,
    );
    screen.getByLabelText("gõ").focus();
    act(() => {
      vitest.advanceTimersByTime(120_000);
    });
    expect(screen.queryByRole("button", { name: /trợ lý nhỏ của Kun/ })).not.toBeInTheDocument();
    vitest.useRealTimers();
  });
});

describe("BotSettings", () => {
  it("keeps at least one bot selected and says why", async () => {
    storage.write(STORAGE_KEYS.botSelected, "dog");
    const user = userEvent.setup();
    render(<BotSettings />);
    const dog = screen.getByRole("checkbox", { name: "Bật Gà Mẹ" });
    expect(dog).toBeChecked();
    await user.click(dog);
    expect(dog).toBeChecked();
    expect(screen.getByRole("status")).toHaveTextContent("Cần giữ ít nhất 1 bot");
  });

  it("saves the chosen bots, mode and frequency", async () => {
    const user = userEvent.setup();
    render(<BotSettings />);
    await user.click(screen.getByRole("checkbox", { name: "Bật Heo Mập" }));
    await user.click(screen.getByRole("radio", { name: /Luân phiên/ }));
    await user.selectOptions(screen.getByLabelText("Cách xuất hiện"), "rare");
    expect(
      storage.read(
        STORAGE_KEYS.botSelected,
        (raw) => (typeof raw === "string" ? raw : undefined),
        "",
      ),
    ).toBe("pig,mochi");
    expect(
      storage.read(STORAGE_KEYS.botMode, (raw) => (typeof raw === "string" ? raw : undefined), ""),
    ).toBe("rotate");
    expect(
      storage.read(STORAGE_KEYS.botFreq, (raw) => (typeof raw === "string" ? raw : undefined), ""),
    ).toBe("rare");
  });

  it("greys out the options when the bots are off", async () => {
    const user = userEvent.setup();
    render(<BotSettings />);
    await user.click(screen.getByRole("checkbox", { name: "Bật bot Kun" }));
    expect(screen.getByRole("checkbox", { name: "Bật Gà Mẹ" })).toBeDisabled();
    expect(screen.getByLabelText("Cách xuất hiện")).toBeDisabled();
  });
});

describe("BotLauncher", () => {
  it("opens the settings on a click and moves with Shift+arrows, keeping its place", async () => {
    const user = userEvent.setup();
    const onOpen = vitest.fn();
    render(<BotLauncher onOpen={onOpen} />);
    const button = screen.getByRole("button", { name: "Cấu hình bot Kun" });
    await user.click(button);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(button).toHaveStyle({ right: "12px", bottom: "84px" });
    button.focus();
    await user.keyboard("{Shift>}{ArrowLeft}{ArrowUp}{/Shift}");
    expect(button).toHaveStyle({ right: "28px", bottom: "100px" });
    expect(storage.read(STORAGE_KEYS.botLauncher, (raw) => String(raw), "")).toBe("28,100");
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});

describe("BotLauncher below the top bar", () => {
  it("is pulled back under the top bar when it was saved higher up", () => {
    const bar = document.createElement("header");
    bar.dataset.region = "topnav";
    bar.getBoundingClientRect = () => ({ bottom: 56 }) as DOMRect;
    document.body.append(bar);
    storage.write(STORAGE_KEYS.botLauncher, "12,9999");
    render(<BotLauncher onOpen={() => {}} />);
    const button = screen.getByRole("button", { name: "Cấu hình bot Kun" });
    expect(parseInt(button.style.bottom, 10)).toBe(window.innerHeight - 56 - 56 - 4);
    bar.remove();
  });
});
