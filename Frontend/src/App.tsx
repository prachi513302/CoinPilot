import { lazy, Suspense } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
} from "react-router-dom";

import { ProtectedRoute } from "./components/ProtectedRoute";
import { PublicRoute } from "./components/PublicRoute";

import { AppLayout } from "./components/layout/AppLayout";
import { AuthLayout } from "./components/layout/AuthLayout";
import { ErrorBoundary } from "./components/ui/ErrorBoundary";
import { LoadingState } from "./components/ui/LoadingState";

import { CoinComparisonPage } from "./pages/CoinComparisonPage";
import { CoinExplanationPage } from "./pages/CoinExplanationPage";
import { DailySummaryPage } from "./pages/DailySummaryPage";
import { DashboardPage } from "./pages/DashboardPage";
import { LoginPage } from "./pages/LoginPage";
import { MarketsPage } from "./pages/MarketsPage";
import { PortfolioPage } from "./pages/PortfolioPage";
import { RegisterPage } from "./pages/RegisterPage";
import { ScannerPage } from "./pages/ScannerPage";
import { TransactionHistoryPage } from "./pages/TransactionHistoryPage";
import { WatchlistPage } from "./pages/WatchlistPage";

const AlertHistoryPage = lazy(() =>
  import("./pages/AlertHistoryPage").then((m) => ({ default: m.AlertHistoryPage }))
);
const CoinDetailPage = lazy(() =>
  import("./pages/CoinDetailPage").then((m) => ({ default: m.CoinDetailPage }))
);
const NotFoundPage = lazy(() =>
  import("./pages/NotFoundPage").then((m) => ({ default: m.NotFoundPage }))
);
const SavedReportsPage = lazy(() =>
  import("./pages/SavedReportsPage").then((m) => ({ default: m.SavedReportsPage }))
);
const ForgotPasswordPage = lazy(() =>
  import("./pages/ForgotPassword").then((m) => ({ default: m.ForgotPasswordPage }))
);

import "./App.css";

export function AppRoutes() {
  return (
    <Routes>

      {/* Protected Application Routes */}
      <Route element={<ProtectedRoute />}>

        {/* Root URL */}
        <Route
          path="/"
          element={<Navigate to="/dashboard" replace />}
        />

        {/* Main Application Layout */}
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/markets" element={<MarketsPage />} />
          <Route path="/markets/:symbol" element={<CoinDetailPage />} />
          <Route path="/explain" element={<CoinExplanationPage />} />
          <Route path="/compare" element={<CoinComparisonPage />} />
          <Route path="/daily-summary" element={<DailySummaryPage />} />
          <Route path="/reports" element={<SavedReportsPage />} />
          <Route path="/reports/:id" element={<SavedReportsPage />} />
          <Route path="/scanner" element={<ScannerPage />} />
          <Route path="/watchlist" element={<WatchlistPage />} />
          <Route path="/portfolio" element={<PortfolioPage />} />
          <Route path="/transactions" element={<TransactionHistoryPage />} />
          <Route path="/alerts/history" element={<AlertHistoryPage />} />
        </Route>

        {/* Unknown URLs */}
        <Route path="*" element={<NotFoundPage />} />

      </Route>

      {/* Public Authentication Routes */}
      <Route element={<PublicRoute />}>
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route
            path="/forgot-password"
            element={
              <Suspense fallback={<LoadingState message="Loading..." />}>
                <ForgotPasswordPage />
              </Suspense>
            }
          />
        </Route>
      </Route>

    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ErrorBoundary>
        <AppRoutes />
      </ErrorBoundary>
    </BrowserRouter>
  );
}