import { useState } from "react";
import { Search } from "lucide-react";
import { Card } from "@groot/ui/card";
import { Input } from "@groot/ui/input";
import { cn } from "@groot/ui/lib/utils";
import type { AppSetting } from "@groot/shell/hooks/useAppSettingsData";

/** The settings by key, with a filter box. Choosing one asks the parent, which may refuse. */
export function SettingsKeyList({
  settings,
  selectedKey,
  onSelect,
}: {
  settings: AppSetting[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const filteredSettings = settings.filter((setting) =>
    setting.key.toLowerCase().includes(searchQuery.toLowerCase()),
  );
  return (
    <Card className="gap-0 p-0">
      <div className="border-b border-border p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search settings…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>
      </div>
      <div className="min-h-[120px] flex-1 p-1.5">
        {settings.length === 0 ? (
          <p className="px-3 py-8 text-center text-sm text-muted-foreground">No settings yet.</p>
        ) : filteredSettings.length === 0 ? (
          <p className="px-3 py-8 text-center text-sm text-muted-foreground">No matches.</p>
        ) : (
          <div className="space-y-0.5">
            {filteredSettings.map((setting) => {
              const active = selectedKey === setting.key;
              return (
                <button
                  type="button"
                  key={setting.key}
                  onClick={() => onSelect(setting.key)}
                  className={cn(
                    "w-full rounded-xl px-3 py-2 text-left",
                    active ? "bg-muted" : "hover:bg-muted",
                  )}
                >
                  <div
                    className={cn(
                      "truncate text-sm font-medium",
                      active ? "text-primary" : "text-foreground",
                    )}
                  >
                    {setting.key}
                  </div>
                  {setting.metadata?.description && (
                    <div className="mt-0.5 truncate text-xs text-muted-foreground">
                      {setting.metadata.description}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </Card>
  );
}
