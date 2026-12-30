import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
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
import { GrootUIProvider } from "@groot/ui/provider";

/**
 * A page loaded when its route is first opened, so the first visit downloads
 * only the shell and the page it lands on. The jobs dashboard alone carries
 * a console viewer and a code editor most visits never open.
 *
 * Not React.lazy: a Suspense fallback, once shown, holds the page back for
 * 300ms even when its chunk arrived in 10. This renders nothing until the
 * chunk is in, then the page at once. A chunk that fails to load throws to
 * the nearest error boundary, as lazy does.
 */
function page<M>(load: () => Promise<M>, pick: (module: M) => ComponentType): ReactNode {
  let loaded: ComponentType | undefined;
  let loading: Promise<void> | undefined;
  function Page() {
    const [state, setState] = useState<{ Component?: ComponentType; error?: unknown }>({
      Component: loaded,
    });
    useEffect(() => {
      if (loaded) return;
      let mounted = true;
      loading ??= load().then((module) => {
        loaded = pick(module);
      });
      loading.then(
        () => mounted && setState({ Component: loaded }),
        (error: unknown) => {
          loading = undefined; // the next visit to the page tries again
          if (mounted) setState({ error });
        },
      );
      return () => {
        mounted = false;
      };
    }, []);
    if (state.error) throw state.error;
    return state.Component ? <state.Component /> : null;
  }
  return <Page />;
}

const jobs = () => import("@groot/jobs/client");
const Storage = page(
  () => import("@groot/shell/pages/storage/Storage"),
  (m) => m.Storage,
);
const Jobs = page(jobs, (m) => m.Jobs);
const JobDetail = page(jobs, (m) => m.JobDetail);
const Settings = page(
  () => import("@groot/shell/pages/settings/Settings"),
  (m) => m.Settings,
);
const Login = page(
  () => import("@groot/shell/pages/auth/Login"),
  (m) => m.Login,
);
const Setup = page(
  () => import("@groot/shell/pages/auth/Setup"),
  (m) => m.Setup,
);
const Consent = page(
  () => import("@groot/shell/pages/oauth/Consent"),
  (m) => m.Consent,
);

/**
 * Every page that has a place in the navigation, declared once: each entry
 * becomes a route and a sidebar (`primary`), account-menu and ⌘K entry.
 */
const PAGES: Array<NavDestination & { element: ReactNode; path?: string }> = [
  { label: "Todos", icon: CheckSquare, to: "/todos", primary: true, element: <Todos /> },
  { label: "Storage", icon: HardDrive, to: "/storage", element: Storage },
  // The jobs API is admin-only; the server refuses other sessions with 403.
  { label: "Jobs", icon: Briefcase, to: "/jobs", adminOnly: true, element: Jobs },
  {
    label: "Settings",
    icon: SettingsIcon,
    to: "/settings",
    // One sub-route per section (/settings/appearance); full page, no app sidebar.
    path: "/settings/*",
    fullPage: true,
    shortcut: "mod+,",
    element: Settings,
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
              <Route path="/login" element={Login} />
              <Route path="/setup" element={Setup} />
              {/* MCP clients' OAuth consent: signed in, outside the app layout. */}
              <Route path="/connect" element={<ProtectedRoute>{Consent}</ProtectedRoute>} />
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
                      {JobDetail}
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
