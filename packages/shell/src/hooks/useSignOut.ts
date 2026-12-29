import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useAuthStore } from "@groot/shell/store/auth";

/** The one sign-out action every shell surface uses: end the session and go to /login. */
export function useSignOut(): () => void {
  const logout = useAuthStore((state) => state.logout);
  const navigate = useNavigate();
  return () => {
    void logout().catch(reportSignOutFailure);
    void navigate("/login");
  };
}

/** The server may still hold the session (offline, 5xx): say so instead of failing silently. */
function reportSignOutFailure(): void {
  toast.error("Sign out failed", {
    description: "The session may still be active. Check your connection and try again.",
  });
}
