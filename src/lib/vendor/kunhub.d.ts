export function createAnalytics(options: {
  projectId: string;
  endpoint: string;
  environment: "development" | "production";
  tool: string;
  autoTrackPageViews?: boolean;
  tools?: Record<string, string>;
}): {
  page(tool: string, navigationId?: string): void;
  track(name: "tool_used" | "output_action", data: { tool: string; action: string }): void;
};
