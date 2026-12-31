import { Plug, Trash2 } from "lucide-react";
import { Button } from "@groot/ui/button";
import { Card, CardHeader, CardTitle } from "@groot/ui/card";
import { EmptyState } from "@groot/ui/empty-state";
import { listRowClass } from "@groot/ui/list-row";
import { SkeletonList } from "@groot/ui/loading-skeleton";
import { cn } from "@groot/ui/lib/utils";
import type { McpConnection } from "@groot/core/mcp/mcp.schema";
import { useAction } from "@groot/shell/lib/feedback";
import { QueryView, usePageQuery } from "@groot/shell/lib/query-view";
import { formatDisplayDate } from "@groot/shell/lib/utils";
import { mcpAccountApi } from "@groot/shell/services/mcp";

const CONNECTIONS_KEY = ["mcp", "connections"] as const;

/** The apps connected through OAuth, each with a way to cut it off. */
export function ConnectionsCard() {
  const connections = usePageQuery({
    queryKey: CONNECTIONS_KEY,
    queryFn: () => mcpAccountApi.listConnections(),
  });

  const disconnect = useAction(
    (connection: McpConnection) =>
      mcpAccountApi.deleteConnection({ params: { id: connection.id } }),
    {
      confirm: (connection) => ({
        title: `Disconnect “${connection.clientName}”?`,
        description: "It loses access at once. It can ask to connect again.",
        confirmLabel: "Disconnect",
        destructive: true,
      }),
      errorTitle: "Disconnect failed",
      fallback: "Unable to disconnect the app",
      invalidate: [CONNECTIONS_KEY],
    },
  );

  return (
    <Card className="gap-0 pb-0">
      <CardHeader className="border-b px-5 pb-4">
        <CardTitle className="flex items-center gap-2">
          <Plug className="size-4 text-primary" />
          Connected apps
        </CardTitle>
      </CardHeader>
      <QueryView
        query={connections}
        loading={<SkeletonList rows={1} leading="circle" secondaryLine trailing={false} />}
        subject="connected apps"
        empty={
          <EmptyState
            icon={Plug}
            title="No connected apps"
            description="An MCP client you approve through OAuth appears here."
          />
        }
      >
        {(apps) => (
          <ul className="divide-y divide-border">
            {apps.map((connection) => (
              <li key={connection.id} className={cn(listRowClass, "justify-between px-5 py-4")}>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{connection.clientName}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span>Connected {formatDisplayDate(connection.createdAt)}</span>
                    <span>
                      {connection.lastUsedAt
                        ? `Last used ${formatDisplayDate(connection.lastUsedAt)}`
                        : "Never used"}
                    </span>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void disconnect.run(connection)}
                  disabled={disconnect.isPending}
                  className="text-destructive hover:text-destructive"
                >
                  <Trash2 className="size-3.5" />
                  Disconnect
                </Button>
              </li>
            ))}
          </ul>
        )}
      </QueryView>
    </Card>
  );
}
