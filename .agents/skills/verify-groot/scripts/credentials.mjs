// Helpers for the throwaway account each verification instance creates through
// the app's own first-run setup route. No credential lives in this repository.
import { randomBytes } from "node:crypto";

export function newUser(run) {
  return {
    email: `verify-${run}-${randomBytes(3).toString("hex")}@example.com`,
    password: randomBytes(24).toString("base64url"),
    name: "Verify User",
  };
}
