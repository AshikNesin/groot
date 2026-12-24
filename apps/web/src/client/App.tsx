import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { useEffect, type ReactNode } from "react";
import { NuqsAdapter } from "nuqs/adapters/react-router";
import { Briefcase, CheckSquare, HardDrive, Settings as SettingsIcon } from "lucide-react";
import { useAuthStore } from "@groot/shell/store/auth";
import { ProtectedRoute } from "@groot/shell/components/ProtectedRoute";
import { Layout } from "@groot/shell/components/Layout";
import {
  type NavDestination,
  type ShellConfig,
  ShellProvider,
} from "@groot/shell/lib/shell-config";
import { Todos } from "./pages/todo/Todos";
import { Storage } from "@groot/shell/pages/storage/Storage";
import { Jobs, JobDetail } from "@groot/jobs/client";
import { Settings } from "@groot/shell/pages/settings/Settings";
import { Login } from "@groot/shell/pages/auth/Login";
import { Setup } from "@groot/shell/pages/auth/Setup";
import { Consent } from "@groot/shell/pages/oauth/Consent";
import { GrootUIProvider } from "@groot/ui/provider";

/**
 * Every page that has a place in the navigation, declared once: each entry
 * becomes a route and a sidebar (`primary`), account-menu and ⌘K entry.
 */
const PAGES: Array<NavDestination & { element: ReactNode; path?: string }> = [
  { label: "Todos", icon: CheckSquare, to: "/todos", primary: true, element: <Todos /> },
  { label: "Storage", icon: HardDrive, to: "/storage", element: <Storage /> },
  // The jobs API is admin-only; the server refuses other sessions with 403.
  { label: "Jobs", icon: Briefcase, to: "/jobs", adminOnly: true, element: <Jobs /> },
  {
    label: "Settings",
    icon: SettingsIcon,
    to: "/settings",
    // One sub-route per section (/settings/appearance); full page, no app sidebar.
    path: "/settings/*",
    fullPage: true,
    shortcut: "mod+,",
    element: <Settings />,
  },
];

const SHELL_CONFIG: ShellConfig = { nav: PAGES };

function App() {
  const checkAuth = useAuthStore((state) => state.checkAuth);

  useEffect(() => {
    void checkAuth();
  }, [checkAuth]);

  return (
    <BrowserRouter>
      <NuqsAdapter>
        <GrootUIProvider>
          <ShellProvider config={SHELL_CONFIG}>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/setup" element={<Setup />} />
              {/* MCP clients' OAuth consent: signed in, outside the app layout. */}
              <Route
                path="/connect"
                element={
                  <ProtectedRoute>
                    <Consent />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/"
                element={
                  <ProtectedRoute>
                    <Layout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<Navigate to="/todos" replace />} />
                {PAGES.map((page) => (
                  <Route
                    key={page.to}
                    path={page.path ?? page.to}
                    element={
                      // A page marked `adminOnly` is not for every signed-in account.
                      page.adminOnly ? (
                        <ProtectedRoute adminOnly fallback="/todos">
                          {page.element}
                        </ProtectedRoute>
                      ) : (
                        page.element
                      )
                    }
                  />
                ))}
                <Route
                  path="jobs/:jobId"
                  element={
                    <ProtectedRoute adminOnly fallback="/todos">
                      <JobDetail />
                    </ProtectedRoute>
                  }
                />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </ShellProvider>
        </GrootUIProvider>
      </NuqsAdapter>
    </BrowserRouter>
  );
}

export default App;
