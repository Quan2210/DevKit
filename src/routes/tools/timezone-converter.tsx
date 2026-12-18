import { TimezoneConverter } from "../../features/timezone-converter/TimezoneConverter";
import { toolMeta } from "../../lib/seo";
import { getTool } from "../../registry/tools.meta";

export const meta = () => toolMeta(getTool("timezone"));

/** One failing tool must not take down the rest of the app (SD-10). */
export { ToolErrorBoundary as ErrorBoundary } from "../../components/common/ToolErrorBoundary";

export default function TimezoneConverterRoute() {
  return <TimezoneConverter />;
}
