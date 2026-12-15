import { Navigate, Outlet } from "react-router-dom";
import { useAuthContext } from "./AuthContext.js";

export const ProtectedRoute = () => {
  const { isAuthenticated, isRestoring } = useAuthContext();
  if (isRestoring) {
    return (
      <p role="status" className="p-6 text-sm text-muted-foreground">
        Signing you in…
      </p>
    );
  }
  return isAuthenticated ? <Outlet /> : <Navigate to="/" replace />;
};
