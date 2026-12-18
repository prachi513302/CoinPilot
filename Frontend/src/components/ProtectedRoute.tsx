import { useEffect, useState } from "react";
import { Navigate, Outlet } from "react-router-dom";
import { AlertPopup } from "./pop/AlertPopup";

export function ProtectedRoute() {
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem("token")
  );

  useEffect(() => {
    const syncAuth = () => {
      setToken(localStorage.getItem("token"));
    };
    window.addEventListener("coinpilot:unauthorized", syncAuth);
    window.addEventListener("storage", syncAuth);
    return () => {
      window.removeEventListener("coinpilot:unauthorized", syncAuth);
      window.removeEventListener("storage", syncAuth);
    };
  }, []);

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  return (
    <>
      <AlertPopup />
      <Outlet />
    </>
  );
}