import { Server } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@groot/ui/card";
import { Skeleton } from "@groot/ui/loading-skeleton";
import { cn } from "@groot/ui/lib/utils";
import { monoClass } from "@groot/ui/typography";
import { QueryView, usePageQuery } from "@groot/shell/lib/query-view";
import { mcpAccountApi } from "@groot/shell/services/mcp";
import { CopyButton } from "./CopyButton.internal";

const SERVER_KEY = ["mcp", "server"] as const;

/** The MCP endpoint's URL, to paste into a client. */
export function ServerCard() {
  const server = usePageQuery({ queryKey: SERVER_KEY, queryFn: () => mcpAccountApi.server() });
  return (
    <Card>
      <CardHeader className="border-b px-5 pb-4">
        <CardTitle aria-level={2} className="flex items-center gap-2">
          <Server className="size-4 text-primary" />
          MCP server
        </CardTitle>
        <CardDescription>
          Add this URL to an MCP client (Claude, ChatGPT, Cursor, VS Code…). Clients that support
          OAuth sign you in through this app; others take an API key.
        </CardDescription>
      </CardHeader>
      <CardContent className="px-5">
        <QueryView
          query={server}
          loading={<Skeleton className="h-9 w-full rounded-xl" />}
          subject="the server URL"
          compact
        >
          {({ url }) => (
            <div className="flex items-center gap-2">
              <code
                className={cn(
                  monoClass,
                  "min-w-0 flex-1 truncate rounded-xl border bg-muted/50 px-3 py-2",
                )}
              >
                {url}
              </code>
              <CopyButton value={url} label="Copy MCP server URL" />
            </div>
          )}
        </QueryView>
      </CardContent>
    </Card>
  );
}
