// Anonymous usage counts sent to KunHub. Only static tool names and actions leave the page,
// never input, output, file names, query strings or hashes.
//
// What counts as a use:
// - explicit results (format JSON/XML, take a generated QR out, read a QR) count every time;
// - otherwise the first thing done on a tool counts once per page visit;
// - every copy or download is also counted as an output.
import { listedTools } from "../registry/tools.meta";

const SITE_ORIGIN = "https://kunkit.quanman22102000.workers.dev";
const ENDPOINT = "https://kunhub.quanman22102000.workers.dev/v1/events";

const ACTIONS: Record<string, string> = {
  "qr-code": "generate",
  "json-formatter": "format",
  "xml-formatter": "format",
};
/** Tools where typing alone is not a use: the result has to be asked for or taken out. */
const NEEDS_RESULT = new Set(Object.keys(ACTIONS));

/** Must match the tools registered for "kunkit" in KunHub (at most 50), or events are refused. */
export const TRACKED_TOOLS: Record<string, string> = {
  ...Object.fromEntries(listedTools().map((tool) => [tool.slug, ACTIONS[tool.slug] ?? "use"])),
  other: "visit",
};

type Client = ReturnType<typeof import("./vendor/kunhub.js").createAnalytics>;

let client: Promise<Client | null> | undefined;
/** Whether the current page visit already has a use. */
let used = false;

/** Runs `send` only on the deployed site; local, preview and test builds never load the SDK. */
function withClient(send: (analytics: Client) => void) {
  if (typeof window === "undefined" || window.location.origin !== SITE_ORIGIN) return;
  client ??= import("./vendor/kunhub.js")
    .then((sdk) =>
      sdk.createAnalytics({
        projectId: "kunkit",
        endpoint: ENDPOINT,
        environment: "production",
        tool: "other",
        autoTrackPageViews: false,
        tools: TRACKED_TOOLS,
      }),
    )
    .catch(() => null);
  void client.then((analytics) => {
    if (analytics) send(analytics);
  });
}

export function toolFromPath(pathname: string): string {
  const slug = pathname.match(/\/tools\/([^/]+)\/?$/)?.[1] ?? "";
  return slug !== "other" && Object.hasOwn(TRACKED_TOOLS, slug) ? slug : "other";
}

const currentTool = () => toolFromPath(window.location.pathname);

export function trackPage(pathname: string) {
  used = false;
  withClient((analytics) => analytics.page(toolFromPath(pathname), pathname));
}

/** An explicit result on the current tool. */
export function trackUse() {
  const tool = currentTool();
  if (tool === "other") return;
  used = true;
  withClient((analytics) => analytics.track("tool_used", { tool, action: TRACKED_TOOLS[tool]! }));
}

/** Typing, choosing, dropping a file: a use once per visit for tools that answer as you go. */
export function trackInteraction() {
  if (!used && !NEEDS_RESULT.has(currentTool())) trackUse();
}

/** A successful copy or download. */
export function trackOutput(action: "copy" | "download_requested") {
  const tool = currentTool();
  if (tool === "other") return;
  if (!used) trackUse();
  withClient((analytics) => analytics.track("output_action", { tool, action }));
}

/** Listens on the page area so every tool is covered. Reads no values. */
export function watchInteractions(root: HTMLElement): () => void {
  const onEvent = (event: Event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    // Help, the status bar and dialogs are not work on the tool.
    if (target.closest('dialog, [role="dialog"], [data-region="status"]')) return;
    if (event.type === "click" && !target.closest("button")) return;
    if (event.type === "pointerdown" && !target.closest('.react-colorful, [role="slider"]')) return;
    trackInteraction();
  };
  const types = ["input", "change", "paste", "drop", "click", "pointerdown"];
  for (const type of types) root.addEventListener(type, onEvent, true);
  return () => {
    for (const type of types) root.removeEventListener(type, onEvent, true);
  };
}
