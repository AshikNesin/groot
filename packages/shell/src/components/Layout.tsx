import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import type { ReactNode } from "react";
import { useRef, useState } from "react";
import { useAuthStore } from "@groot/shell/store/auth";
import { useCommandPaletteStore } from "@groot/shell/store/command-palette";
import {
  CommandPaletteTrigger,
  CommandPaletteDialog,
  type CommandGroupEntry,
} from "./CommandPalette";
import { AccountMenu } from "./AccountMenu.internal";
import { SidebarNav } from "./SidebarNav";
import { Button } from "@groot/ui/button";
import { useHotkey } from "@groot/ui/hotkeys";
import { cn } from "@groot/ui/lib/utils";
import { isNavActive, useShellConfig } from "@groot/shell/lib/shell-config";
import { useSignOut } from "@groot/shell/hooks/useSignOut";
import { PanelLeftClose, PanelLeft } from "lucide-react";

const SIDEBAR_COLLAPSED_KEY = "groot.sidebar.collapsed";

export interface LayoutProps {
  /**
   * Custom header / nav. When set, the shell's sidebar, its offset and the
   * mobile top bar are not rendered, so the header owns the top of the page;
   * the ⌘K palette and the routed `<Outlet/>` stay.
   */
  header?: ReactNode;
  /** Extra ⌘K groups, listed after the `ShellConfig.nav` destinations and before Theme and Account. */
  commandGroups?: CommandGroupEntry[];
  /** Also list the palette's built-in Navigation, Theme and Account groups (default true). */
  commandBuiltIns?: boolean;
  /**
   * Whether `<main>` gets the shell's default horizontal + vertical padding.
   * Defaults to `true`. Set `false` when pages own their own padding (e.g. via
   * `PageContainer`).
   */
  padded?: boolean;
  /** Extra className merged onto `<main>` (e.g. `flex flex-col` for full-height pages). */
  mainClassName?: string;
  /** Extra className merged onto the outermost wrapper div. */
  className?: string;
}

/**
 * App shell: a dub.sh-style collapsible sidebar on the left, routed `<Outlet/>`
 * on the right. The sidebar collapses (desktop) into an icon rail with a
 * 300ms width animation; on mobile it slides in as an overlay drawer.
 */
export function Layout({
  header,
  commandGroups,
  commandBuiltIns,
  padded = true,
  mainClassName,
  className,
}: LayoutProps) {
  const user = useAuthStore((state) => state.user);
  const navigate = useNavigate();
  const location = useLocation();
  const { brand, nav } = useShellConfig();
  const signOut = useSignOut();
  const setPaletteOpen = useCommandPaletteStore((state) => state.setOpen);
  const openingPalette = useRef(false);

  // When a custom header is supplied the default sidebar (and its offset /
  // mobile bar) is disabled so the header owns the full top of the page.
  // Uses a nullish check so both `undefined` (omitted) and `null` (explicitly
  // cleared) render the default sidebar — matching the `{header ?? ...}` JSX.
  const useDefaultSidebar = header == null;

  // Mobile drawer state.
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // Desktop collapse state, persisted across reloads.
  // Lazy initializer reads localStorage synchronously to prevent hydration flash.
  const [collapsed, setCollapsed] = useState(() => {
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true";
  });

  const handleCollapsedChange = (next: boolean) => {
    setCollapsed(next);
    localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
  };

  const menuNav = nav.filter((item) => !item.primary);

  const fullPage = nav.some((item) => item.fullPage && isNavActive(location.pathname, item.to));
  const showSidebar = useDefaultSidebar && !fullPage;

  const userMenuFooter = (
    <AccountMenu
      user={user}
      collapsed={collapsed}
      menuNav={menuNav}
      openingPalette={openingPalette}
      onSignOut={signOut}
      onOpenPalette={() => setPaletteOpen(true)}
      onNavigate={(to) => void navigate(to)}
    />
  );
  return (
    <div className={cn("min-h-dvh bg-background text-foreground", className)}>
      {/* Single shared command palette dialog — mounted once. */}
      <CommandPaletteDialog groups={commandGroups} builtIns={commandBuiltIns} />
      {nav.map((item) =>
        item.shortcut ? <NavShortcut key={item.to} shortcut={item.shortcut} to={item.to} /> : null,
      )}

      {fullPage
        ? null
        : (header ?? (
            <SidebarNav
              items={nav.filter((item) => item.primary)}
              brand={brand}
              pathname={location.pathname}
              open={sidebarOpen}
              onOpenChange={setSidebarOpen}
              collapsed={collapsed}
              onCollapsedChange={handleCollapsedChange}
              footer={userMenuFooter}
            />
          ))}

      {/* Main column: sidebar offset on desktop (animated with the sidebar),
          full-width on mobile. Only applies when the default sidebar renders. */}
      <div
        className={cn(
          "transition-[padding] duration-300 ease-in-out",
          showSidebar && (collapsed ? "lg:pl-16" : "lg:pl-56"),
        )}
      >
        {/* Top bar — mobile (sidebar toggle + brand + search icon). */}
        {showSidebar && (
          <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background px-4 lg:hidden">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSidebarOpen((o) => !o)}
              aria-label="Toggle sidebar"
            >
              {sidebarOpen ? (
                <PanelLeftClose className="size-4" />
              ) : (
                <PanelLeft className="size-4" />
              )}
            </Button>
            <Link to={brand.to} className="text-sm font-semibold">
              {brand.label}
            </Link>
            <div className="ml-auto">
              <CommandPaletteTrigger />
            </div>
          </header>
        )}

        <main
          className={cn(
            // dvh, not vh: on mobile the URL bar eats into 100vh and the
            // min-height would overflow the visible area (100dvh tracks it).
            // The 3.5rem offset only exists where the mobile top bar renders.
            "w-full",
            showSidebar && "min-h-[calc(100dvh-3.5rem)]",
            padded && !fullPage && "px-4 pb-10 pt-6 sm:px-6 lg:px-8",
            mainClassName,
          )}
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
}

/**
 * Binds a `NavDestination.shortcut` to navigating there: a global hotkey, so
 * it does not fire while a dialog (the ⌘K palette included) is open, and a
 * combo without a modifier does not fire in a text field.
 */
function NavShortcut({ shortcut, to }: { shortcut: string; to: string }) {
  const navigate = useNavigate();
  useHotkey(shortcut, () => void navigate(to));
  return null;
}
