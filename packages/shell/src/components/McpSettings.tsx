import { Alert, AlertDescription, AlertTitle } from "@groot/ui/alert";
import { ApiKeysCard } from "./McpApiKeysCard.internal";
import { ConnectionsCard } from "./McpConnectionsCard.internal";
import { ServerCard } from "./McpServerCard.internal";

/** Settings → MCP: the endpoint URL, API keys, and the apps connected through OAuth. */
export function McpSettings() {
  return (
    <div className="space-y-6">
      <ServerCard />
      <ApiKeysCard />
      <ConnectionsCard />
      <Alert>
        <AlertTitle>Everything an MCP client does, it does as you</AlertTitle>
        <AlertDescription>
          Delete a key or disconnect an app as soon as you stop using it.
        </AlertDescription>
      </Alert>
    </div>
  );
}
