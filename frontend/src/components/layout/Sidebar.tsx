import { NavLink } from "react-router-dom";
import {
  AlertTriangle,
  FileBarChart2,
  FileSearch,
  Ghost,
  KeyRound,
  LayoutDashboard,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDataGhost } from "@/context/DataGhostContext";
import { cn } from "@/lib/utils";

interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

const navItems = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/upload", label: "Upload Document", icon: Upload },
  { to: "/scans", label: "Scan Results", icon: FileSearch },
  { to: "/findings", label: "Findings", icon: AlertTriangle },
  { to: "/sanitization", label: "Sanitization", icon: ShieldCheck },
  { to: "/reports", label: "Reports", icon: FileBarChart2 },
];

export function Sidebar({ open, onClose }: SidebarProps) {
  const { healthStatus, healthInfo, geminiApiKey, setAiModalOpen, scans } =
    useDataGhost();

  const navContent = (
    <div className="flex h-full flex-col bg-card/95 backdrop-blur-md">
      <div className="flex h-16 items-center justify-between border-b px-5">
        <NavLink
          to="/"
          onClick={onClose}
          className="flex items-center gap-3 font-semibold tracking-tight"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary via-blue-500 to-cyan-400 text-white shadow-md shadow-primary/25">
            <Ghost className="h-5 w-5" />
          </div>
          <div>
            <span className="block text-base font-bold leading-none tracking-tight">
              DataGhost
            </span>
            <span className="text-[11px] font-medium text-muted-foreground">
              Privacy Intelligence
            </span>
          </div>
        </NavLink>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="lg:hidden"
          onClick={onClose}
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </Button>
      </div>

      <nav aria-label="Main navigation" className="flex-1 space-y-1 p-3">
        <p className="px-3 pb-1.5 pt-1 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/80">
          Workspace
        </p>
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onClose}
              className={({ isActive }) =>
                cn(
                  "group relative flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-all",
                  isActive
                    ? "bg-primary/12 text-primary shadow-xs ring-1 ring-primary/20"
                    : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span className="flex items-center gap-3">
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0 transition-transform group-hover:scale-105",
                        isActive ? "text-primary" : ""
                      )}
                    />
                    <span>{item.label}</span>
                  </span>
                  {item.to === "/scans" && scans.length > 0 ? (
                    <span className="rounded-full bg-primary/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-primary">
                      {scans.length}
                    </span>
                  ) : null}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t p-4 space-y-2.5">
        <div className="rounded-xl border bg-muted/40 p-3 text-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-foreground">System Status</span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  healthStatus === "online"
                    ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.7)]"
                    : healthStatus === "degraded" || healthStatus === "checking"
                      ? "bg-amber-500 animate-pulse"
                      : "bg-rose-500"
                )}
              />
              {healthStatus === "online"
                ? "Connected"
                : healthStatus === "degraded"
                  ? "Degraded"
                  : healthStatus === "checking"
                    ? "Checking"
                    : "Offline"}
            </span>
          </div>
          {healthInfo ? (
            <>
              <p className="font-mono text-[11px] text-muted-foreground">
                NLP: {healthInfo.nlp_engine}
              </p>
              <p className="text-[11px] text-muted-foreground">
                AI:{" "}
                {geminiApiKey
                  ? "Gemini BYOK active"
                  : healthInfo.gemini_configured
                    ? "Server Gemini key"
                    : "Offline NLP only"}
              </p>
            </>
          ) : (
            <p className="text-[11px] text-muted-foreground">
              Waiting for DataGhost FastAPI backend connection.
            </p>
          )}
        </div>

        <Button
          type="button"
          variant={geminiApiKey ? "secondary" : "outline"}
          size="sm"
          className="w-full justify-start text-xs"
          onClick={() => {
            setAiModalOpen(true);
            onClose();
          }}
        >
          <KeyRound className="h-3.5 w-3.5" />
          {geminiApiKey ? "Manage Gemini Key" : "Configure Gemini AI Key"}
        </Button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-64 shrink-0 border-r lg:block">
        {navContent}
      </aside>

      {open ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[80vw] border-r shadow-2xl">
            {navContent}
          </aside>
        </div>
      ) : null}
    </>
  );
}
