import * as Dialog from "@radix-ui/react-dialog";
import { Bug, ExternalLink, Github, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface GitHubNoticeModalProps {
  open: boolean;
  onClose: () => void;
  onOpenReportForm?: () => void;
}

const REPO_ISSUES_URL =
  "https://github.com/gbvkoushik/Project_DataGhost/issues";

export function GitHubNoticeModal({
  open,
  onClose,
  onOpenReportForm,
}: GitHubNoticeModalProps) {
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs" />
        <Dialog.Content
          aria-describedby="github-notice-description"
          className="fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border bg-card p-6 text-card-foreground shadow-2xl focus:outline-none"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary ring-1 ring-primary/25">
                <Github className="h-5 w-5" />
              </div>
              <div>
                <Dialog.Title className="text-lg font-semibold leading-tight">
                  Feedback &amp; Issue Reporting
                </Dialog.Title>
                <p className="text-xs text-muted-foreground">
                  Open-source support via GitHub
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClose}
              aria-label="Close notice modal"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          <div
            id="github-notice-description"
            className="mt-4 space-y-3 text-sm leading-relaxed text-muted-foreground"
          >
            <p>
              If you encounter any bugs, unexpected scan results, or have
              suggestions while using <strong className="text-foreground">DataGhost</strong>,
              you can report them directly through{" "}
              <strong className="text-foreground">GitHub Issues</strong> anytime
              using the <strong className="text-foreground">Report an Issue</strong>{" "}
              button in the footer.
            </p>

            <div className="flex items-start gap-2.5 rounded-lg border bg-muted/40 p-3 text-xs">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
              <span>
                Your uploaded files and optional Gemini API keys stay private and
                are never included in GitHub issue links.
              </span>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm">
                <a
                  href={REPO_ISSUES_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  GitHub Issues
                </a>
              </Button>
              {onOpenReportForm ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    onClose();
                    onOpenReportForm();
                  }}
                >
                  <Bug className="h-3.5 w-3.5" />
                  Report Now
                </Button>
              ) : null}
            </div>

            <Button type="button" size="sm" onClick={onClose}>
              Got it, Continue
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
