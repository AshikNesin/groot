import { Navigate, useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import { LoadingSpinner } from "@groot/ui/loading-spinner";
import { selectAuthStatus, useAuthStore } from "@groot/shell/store/auth";

interface ProtectedRouteProps {
  children: ReactNode;
  /**
   * The page is for admins only (a destination marked `adminOnly`). A session
   * that is signed in but not an admin is sent to `fallback` rather than to
   * login, which would only bounce them straight back.
   */
  adminOnly?: boolean;
  /** Where a non-admin is sent instead. Defaults to `/`. */
  fallback?: string;
}

export function ProtectedRoute({
  children,
  adminOnly = false,
  fallback = "/",
}: ProtectedRouteProps) {
  // Select primitives: zustand re-renders on a changed selection, and
  // `selectAuthStatus` returns a new object on every call.
  const status = useAuthStore((state) => selectAuthStatus(state).status);
  const isAdmin = useAuthStore((state) => state.user?.isAdmin === true);
  const location = useLocation();

  if (status === "unknown") {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-muted/40">
        <LoadingSpinner size="md" />
      </div>
    );
  }

  if (status === "signedOut") {
    // Remember where the visitor was headed so login can send them back.
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (adminOnly && !isAdmin) {
    return <Navigate to={fallback} replace />;
  }

  return <>{children}</>;
}
