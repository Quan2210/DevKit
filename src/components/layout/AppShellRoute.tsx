import { useEffect } from "react";
import { Outlet, useLocation } from "react-router";
import { trackPage, watchInteractions } from "../../lib/analytics";
import { AppShell } from "./AppShell";

/** Layout route: every page lives inside the shell. */
export default function AppShellRoute() {
  const { pathname } = useLocation();
  useEffect(() => trackPage(pathname), [pathname]);
  useEffect(() => {
    const main = document.getElementById("main");
    if (main) return watchInteractions(main);
  }, []);

  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}
