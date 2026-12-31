import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@groot/ui/dropdown-menu";
import { formatShortcut, useIsMac } from "@groot/ui/hotkeys";
import { cn } from "@groot/ui/lib/utils";
import type { NavDestination } from "@groot/shell/lib/shell-config";
import type { SessionUser } from "@groot/shell/store/auth";
import { LogOut, MoreHorizontal, SquareTerminal } from "lucide-react";

/** Account-menu row: Amp-like spacing between the icon and the label. */
const MENU_ROW = "gap-2.5";

/** The sidebar's account row and the menu it opens: sign out, the palette, and the menu destinations. */
export function AccountMenu({
  user,
  collapsed,
  menuNav,
  openingPalette,
  onSignOut,
  onOpenPalette,
  onNavigate,
}: {
  user: SessionUser | null;
  collapsed: boolean;
  menuNav: NavDestination[];
  openingPalette: { current: boolean };
  onSignOut: () => void;
  onOpenPalette: () => void;
  onNavigate: (to: string) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={(triggerProps) => (
          <button
            {...triggerProps}
            type="button"
            title={collapsed ? (user?.name ?? user?.email ?? "Account") : undefined}
            className={cn(
              "flex h-10 w-full items-center gap-2 rounded-xl px-1.5 text-left text-sm outline-none hover:bg-sidebar-accent focus-visible:ring-1 focus-visible:ring-sidebar-ring",
              collapsed && "lg:size-10 lg:justify-center lg:px-0",
            )}
          />
        )}
      >
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">
          {user?.name?.[0]?.toUpperCase() ?? user?.email?.[0]?.toUpperCase() ?? "?"}
        </span>
        <span
          className={cn("flex min-w-0 flex-1 items-center leading-tight", collapsed && "lg:hidden")}
        >
          <span className="truncate">
            {user?.name?.trim() || user?.email?.toLowerCase() || "Account"}
          </span>
        </span>
        <MoreHorizontal
          className={cn("size-4 shrink-0 text-muted-foreground", collapsed && "lg:hidden")}
        />
      </DropdownMenuTrigger>
      {/* Opens upward, so the last group sits next to the trigger and Log out
          is the row farthest from it. */}
      <DropdownMenuContent
        align="start"
        side="top"
        sideOffset={8}
        className="w-64"
        finalFocus={() => {
          // The palette takes focus; handing it back to the trigger would
          // pull it out of the dialog.
          if (!openingPalette.current) return true;
          openingPalette.current = false;
          return false;
        }}
      >
        <DropdownMenuItem onSelect={onSignOut} className={MENU_ROW}>
          <LogOut />
          <span>Log out</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => {
            openingPalette.current = true;
            onOpenPalette();
          }}
          className={MENU_ROW}
        >
          <SquareTerminal />
          <span>Command palette</span>
          <ShortcutHint shortcut="mod+k" />
        </DropdownMenuItem>
        {menuNav.length > 0 && <DropdownMenuSeparator />}
        {menuNav.map(({ to, label, icon: Icon, shortcut }) => (
          <DropdownMenuItem key={to} onSelect={() => onNavigate(to)} className={MENU_ROW}>
            {Icon ? <Icon /> : null}
            <span>{label}</span>
            {shortcut ? <ShortcutHint shortcut={shortcut} /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Plain muted key glyphs ("⌘ ,"), not key caps, at a menu row's trailing edge. */
function ShortcutHint({ shortcut }: { shortcut: string }) {
  const mac = useIsMac();
  return (
    <DropdownMenuShortcut aria-hidden className="font-normal">
      {formatShortcut(shortcut, mac).join(" ")}
    </DropdownMenuShortcut>
  );
}
