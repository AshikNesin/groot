import { startRegistration } from "@simplewebauthn/browser";
import { passkeyContract, type PasskeySummary } from "@groot/core/passkey/passkey.schema";
import { contractClient } from "@groot/shell/lib/contract-client";
import { describeWebAuthnError } from "@groot/shell/lib/feedback";

/** A passkey as the server presents it. */
type Passkey = PasskeySummary;

const passkeyApi = contractClient(passkeyContract);

class PasskeyService {
  /**
   * Register a new passkey for the authenticated user
   */
  async registerPasskey(credentialName?: string): Promise<Passkey> {
    try {
      // 1. Get registration options from server
      const optionsJSON = await passkeyApi.registerOptions();

      // 2. Start WebAuthn registration
      const response = await startRegistration({ optionsJSON });

      // 3. Verify registration with server
      return await passkeyApi.registerVerify({ body: { response, credentialName } });
    } catch (error: unknown) {
      // Reword a WebAuthn failure from the shell's one table, keeping the
      // browser's error as the cause.
      const message = describeWebAuthnError(error);
      if (message) throw new Error(message, { cause: error });
      throw error;
    }
  }

  /**
   * List all passkeys for the authenticated user
   */
  async listPasskeys(): Promise<Passkey[]> {
    return passkeyApi.list();
  }

  /**
   * Delete a passkey
   */
  async deletePasskey(passkeyId: number): Promise<void> {
    await passkeyApi.remove({ params: { id: passkeyId } });
  }

  /**
   * Update passkey name
   */
  async updatePasskeyName(passkeyId: number, credentialName: string): Promise<Passkey> {
    return passkeyApi.rename({ params: { id: passkeyId }, body: { credentialName } });
  }
}

// Export singleton instance
export const passkeyService = new PasskeyService();
export type { Passkey };
