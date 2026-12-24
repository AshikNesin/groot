import { useEffect, useState } from "react";
import { authContract } from "@groot/core/auth/auth.schema";
import { contractClient } from "@groot/shell/lib/contract-client";

const authApi = contractClient(authContract);

/**
 * Whether the first account still needs creating (`GET /auth/setup`):
 * `undefined` while loading, then `true` or `false`. A failed request reads
 * as `false`, so sign-in stays reachable when the server is unhappy.
 */
export function useSetupStatus(): boolean | undefined {
  const [needsSetup, setNeedsSetup] = useState<boolean>();

  useEffect(() => {
    let live = true;
    authApi.setupStatus().then(
      (status) => live && setNeedsSetup(status.needsSetup),
      () => live && setNeedsSetup(false),
    );
    return () => {
      live = false;
    };
  }, []);

  return needsSetup;
}
