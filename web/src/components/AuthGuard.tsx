import { Navigate, Outlet, useLocation } from "react-router";
import { useAuthStore } from "@/stores/auth";

const CAPTURE_PARAMS = [
  "content",
  "domain",
  "source_url",
  "source_title",
  "mode",
  "language_hint",
  "capture_key",
];
const CAPTURE_STORAGE_KEY = "memogenesis-capture-params";

export function AuthGuard() {
  const { isLoading, session } = useAuthStore();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!session) {
    // Preserve extension capture params across login redirect
    if (location.search) {
      const params = new URLSearchParams(location.search);
      if (CAPTURE_PARAMS.some((key) => params.has(key))) {
        sessionStorage.setItem(CAPTURE_STORAGE_KEY, location.search);
      }
    }
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}
