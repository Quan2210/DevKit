import { useEffect } from "react";
import { Outlet, useLocation } from "react-router";
import { trackPage } from "../../lib/analytics";
import { AppShell } from "./AppShell";

/** Layout route: every page lives inside the shell. */
export default function AppShellRoute() {
  const { pathname } = useLocation();
  useEffect(() => trackPage(pathname), [pathname]);

  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}
