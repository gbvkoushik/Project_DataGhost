import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "@/components/layout/AppLayout";
import { DataGhostProvider } from "@/context/DataGhostContext";
import { DashboardPage } from "@/pages/DashboardPage";
import { FindingsPage } from "@/pages/FindingsPage";
import { ReportsPage } from "@/pages/ReportsPage";
import { SanitizationPage } from "@/pages/SanitizationPage";
import { ScanResultsPage } from "@/pages/ScanResultsPage";
import { UploadPage } from "@/pages/UploadPage";

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/upload" element={<UploadPage />} />
        <Route path="/scans" element={<ScanResultsPage />} />
        <Route path="/scans/:scanId" element={<ScanResultsPage />} />
        <Route path="/findings" element={<FindingsPage />} />
        <Route path="/sanitization" element={<SanitizationPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <DataGhostProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </DataGhostProvider>
  );
}
