import { UrlEncoder } from "../../features/url-encoder/UrlEncoder";
import { toolMeta } from "../../lib/seo";
import { getTool } from "../../registry/tools.meta";

export const meta = () => toolMeta(getTool("url-encoder"));

/** One failing tool must not take down the rest of the app (SD-10). */
export { ToolErrorBoundary as ErrorBoundary } from "../../components/common/ToolErrorBoundary";

export default function UrlEncoderRoute() {
  return <UrlEncoder />;
}
