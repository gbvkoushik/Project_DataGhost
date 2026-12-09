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
  const { healthStatus, healthInfo, geminiApiKey, setAiModalOpen } =
    useDataGhost();

  const navContent = (
    <div className="flex h-full flex-col bg-card">
      <div className="flex h-16 items-center justify-between border-b px-5">
        <NavLink
          to="/"
          onClick={onClose}
          className="flex items-center gap-2.5 font-semibold tracking-tight"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
            <Ghost className="h-5 w-5" />
          </div>
          <div>
            <span className="block text-base leading-none">DataGhost</span>
            <span className="text-[11px] font-normal text-muted-foreground">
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
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t p-4 space-y-2.5">
        <div className="rounded-lg bg-muted/60 p-3 text-xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="font-medium text-foreground">Backend API</span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  healthStatus === "online"
                    ? "bg-emerald-500"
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
              <p className="text-[11px] text-muted-foreground">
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
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[80vw] border-r shadow-xl">
            {navContent}
          </aside>
        </div>
      ) : null}
    </>
  );
}
