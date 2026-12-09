import { useState } from "react";
import { Outlet } from "react-router-dom";
import { Info, RefreshCw } from "lucide-react";
import { Header } from "@/components/layout/Header";
import { Sidebar } from "@/components/layout/Sidebar";
import { GeminiKeyModal } from "@/components/shared/GeminiKeyModal";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useDataGhost } from "@/context/DataGhostContext";

export function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { healthStatus, healthError, refreshHealth } = useDataGhost();

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header onOpenMenu={() => setSidebarOpen(true)} />

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl space-y-6">
            {healthStatus === "offline" && healthError ? (
              <Alert variant="warning">
                <Info className="h-4 w-4" />
                <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <span>
                    <strong>Backend offline:</strong> {healthError}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void refreshHealth()}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retry Connection
                  </Button>
                </AlertDescription>
              </Alert>
            ) : null}

            <Outlet />
          </div>
        </main>
      </div>

      <GeminiKeyModal />
    </div>
  );
}
