import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { KeyRound, Menu, Moon, RefreshCw, Sun, Upload } from "lucide-react";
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

function getInitialTheme(): "dark" | "light" {
  try {
    const saved = window.localStorage.getItem("dataghost_theme");
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // Ignore storage access errors
  }
  return "dark";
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

  const [theme, setTheme] = useState<"dark" | "light">(getInitialTheme);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    try {
      window.localStorage.setItem("dataghost_theme", theme);
    } catch {
      // Ignore storage access errors
    }
  }, [theme]);

  const aiModeLabel = geminiApiKey
    ? "AI: BYOK Active"
    : healthInfo?.gemini_configured
      ? "AI: Server Key"
      : "AI: Offline NLP";

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b bg-background/85 px-4 backdrop-blur-md sm:px-6">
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
          <p className="text-sm font-semibold tracking-tight text-foreground sm:text-base">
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
          <span
            className={
              geminiApiKey
                ? "h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.75)]"
                : "h-2 w-2 rounded-full bg-muted-foreground/40"
            }
          />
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
            <Badge variant="outline" className="hidden xl:inline-flex font-mono text-[11px]">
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

        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => setTheme((prev) => (prev === "dark" ? "light" : "dark"))}
          aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          title={theme === "dark" ? "Light mode" : "Dark mode"}
        >
          {theme === "dark" ? (
            <Sun className="h-4 w-4 text-amber-400" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </Button>

        <Button asChild size="sm" className="shadow-sm">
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
