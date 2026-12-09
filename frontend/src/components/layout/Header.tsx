import { Link, useLocation } from "react-router-dom";
import { KeyRound, Menu, RefreshCw, Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useDataGhost } from "@/context/DataGhostContext";

const routeTitles: Record<string, string> = {
  "/": "Privacy Intelligence Dashboard",
  "/upload": "Document Upload & Scan",
  "/scans": "Scan Results",
  "/findings": "Sensitive Data Findings",
  "/sanitization": "Document Sanitization",
  "/reports": "Intelligence Reports",
};

function getRouteTitle(pathname: string): string {
  if (pathname.startsWith("/scans/")) return "Scan Inspection";
  return routeTitles[pathname] ?? "DataGhost";
}

export function Header({ onOpenMenu }: { onOpenMenu: () => void }) {
  const { pathname } = useLocation();
  const {
    healthStatus,
    healthInfo,
    refreshHealth,
    geminiApiKey,
    setAiModalOpen,
  } = useDataGhost();

  const aiModeLabel = geminiApiKey
    ? "AI: BYOK Active"
    : healthInfo?.gemini_configured
      ? "AI: Server Key"
      : "AI: Offline NLP";

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b bg-background/95 px-4 backdrop-blur sm:px-6">
      <div className="flex items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="lg:hidden"
          onClick={onOpenMenu}
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </Button>
        <div>
          <p className="text-sm font-semibold text-foreground sm:text-base">
            {getRouteTitle(pathname)}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-2.5">
        <Button
          type="button"
          variant={geminiApiKey ? "secondary" : "outline"}
          size="sm"
          onClick={() => setAiModalOpen(true)}
          title="Configure optional Google Gemini BYOK API key"
          className="hidden sm:inline-flex text-xs"
        >
          <KeyRound className="h-3.5 w-3.5" />
          {aiModeLabel}
        </Button>

        <div className="hidden items-center gap-1.5 md:flex">
          <Badge
            variant={
              healthStatus === "online"
                ? "success"
                : healthStatus === "degraded" || healthStatus === "checking"
                  ? "warning"
                  : "danger"
            }
            title={
              healthInfo
                ? `${healthInfo.service} v${healthInfo.version} • DB: ${healthInfo.database} • NLP: ${healthInfo.nlp_engine}`
                : undefined
            }
          >
            API:{" "}
            {healthStatus === "online"
              ? "Healthy"
              : healthStatus === "degraded"
                ? "Degraded"
                : healthStatus === "checking"
                  ? "Checking..."
                  : "Unavailable"}
          </Badge>
          {healthInfo?.nlp_engine ? (
            <Badge variant="outline" className="hidden xl:inline-flex">
              {healthInfo.nlp_engine}
            </Badge>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => void refreshHealth()}
            aria-label="Refresh API health"
            title="Check backend health (GET /api/v1/health)"
          >
            <RefreshCw
              className={
                healthStatus === "checking" ? "h-4 w-4 animate-spin" : "h-4 w-4"
              }
            />
          </Button>
        </div>

        <Button asChild size="sm">
          <Link to="/upload">
            <Upload className="h-4 w-4" />
            <span className="hidden sm:inline">Upload Document</span>
            <span className="sm:hidden">Upload</span>
          </Link>
        </Button>
      </div>
    </header>
  );
}
