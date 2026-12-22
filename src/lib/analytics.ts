// Anonymous usage counts sent to KunHub. Only static tool names and actions leave the page,
// never input, output, file names, query strings or hashes.
const SITE_ORIGIN = "https://kunkit.quanman22102000.workers.dev";
const ENDPOINT = "https://kunhub.quanman22102000.workers.dev/v1/events";

/** Tools counted on their own, with the action that means "used". Everything else is "other". */
const ACTIONS = {
  "qr-code": "generate",
  "json-formatter": "format",
  "xml-formatter": "format",
  // The regex tester runs as you type, so only its page views are counted.
  "regex-tester": "test",
} as const;

type Tool = keyof typeof ACTIONS;
type Client = ReturnType<typeof import("./vendor/kunhub.js").createAnalytics>;

let client: Promise<Client | null> | undefined;

const isTool = (id: string): id is Tool => Object.hasOwn(ACTIONS, id);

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
      }),
    )
    .catch(() => null);
  void client.then((analytics) => {
    if (analytics) send(analytics);
  });
}

export function trackPage(pathname: string) {
  const id = pathname.match(/^\/tools\/([^/]+)\/?$/)?.[1] ?? "";
  withClient((analytics) => analytics.page(isTool(id) ? id : "other", pathname));
}

export function trackUse(id: string) {
  if (!isTool(id)) return;
  withClient((analytics) => analytics.track("tool_used", { tool: id, action: ACTIONS[id] }));
}

export function trackOutput(id: Tool, action: "copy" | "download_requested") {
  withClient((analytics) => analytics.track("output_action", { tool: id, action }));
}
