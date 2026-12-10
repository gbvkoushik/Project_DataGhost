import { useState } from "react";
import { Outlet } from "react-router-dom";
import { Bug, ExternalLink, Github, Info, RefreshCw } from "lucide-react";
import { Header } from "@/components/layout/Header";
import { Sidebar } from "@/components/layout/Sidebar";
import { GeminiKeyModal } from "@/components/shared/GeminiKeyModal";
import { GitHubNoticeModal } from "@/components/shared/GitHubNoticeModal";
import { ReportIssueModal } from "@/components/shared/ReportIssueModal";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useDataGhost } from "@/context/DataGhostContext";

const CONTRIBUTORS = [
  {
    initials: "GK",
    name: "G.B.V.Koushik",
    handle: "@gbvkoushik",
    role: "Backend & AI",
    url: "https://github.com/gbvkoushik",
    accent: "from-primary to-cyan-500",
  },
  {
    initials: "CA",
    name: "Ch.Anvith",
    handle: "@anvith1904",
    role: "Frontend & UI",
    url: "https://github.com/anvith1904",
    accent: "from-violet-500 to-fuchsia-500",
  },
] as const;

export function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const {
    healthStatus,
    healthError,
    refreshHealth,
    startupNoticeOpen,
    closeStartupNotice,
    issueModalOpen,
    openIssueModal,
    closeIssueModal,
  } = useDataGhost();

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="bg-cyber-grid flex min-w-0 flex-1 flex-col">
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

        <footer className="border-t bg-card/90 px-4 py-6 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-7xl flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                Made with care by the DataGhost Team
              </p>
              <div className="flex flex-wrap gap-3">
                {CONTRIBUTORS.map((person) => (
                  <a
                    key={person.handle}
                    href={person.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-center gap-3 rounded-xl border bg-background/80 px-3.5 py-2.5 shadow-xs transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:bg-primary/5 hover:shadow-md"
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${person.accent} font-mono text-xs font-bold text-white shadow-sm`}
                    >
                      {person.initials}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground group-hover:text-primary">
                        <span>{person.name}</span>
                        <ExternalLink className="h-3 w-3 opacity-60 transition-opacity group-hover:opacity-100" />
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Github className="h-3 w-3" />
                        <span className="font-mono">{person.handle}</span>
                        <span>•</span>
                        <span>{person.role}</span>
                      </div>
                    </div>
                  </a>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button asChild variant="outline" size="default">
                <a
                  href="https://github.com/gbvkoushik/Project_DataGhost"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Github className="h-4 w-4" />
                  View Source on GitHub
                </a>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="default"
                onClick={openIssueModal}
                className="border-rose-500/35 bg-rose-500/10 text-rose-600 hover:border-rose-500/60 hover:bg-rose-500/20 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300"
              >
                <Bug className="h-4 w-4" />
                Report an Issue
              </Button>
            </div>
          </div>
        </footer>
      </div>

      <GeminiKeyModal />
      <GitHubNoticeModal
        open={startupNoticeOpen}
        onClose={closeStartupNotice}
        onOpenReportForm={openIssueModal}
      />
      <ReportIssueModal
        open={issueModalOpen}
        onOpenChange={(open) => {
          if (!open) closeIssueModal();
          else openIssueModal();
        }}
      />
    </div>
  );
}
