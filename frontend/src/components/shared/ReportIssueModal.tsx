import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Bug,
  Check,
  Copy,
  ExternalLink,
  Github,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useDataGhost } from "@/context/DataGhostContext";

interface ReportIssueModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const REPO_ISSUES_NEW_URL =
  "https://github.com/gbvkoushik/Project_DataGhost/issues/new";

const ISSUE_CATEGORIES = [
  { value: "bug", label: "Bug / Error" },
  { value: "detection", label: "Detection / Redaction Gap" },
  { value: "ui", label: "UI / UX Feedback" },
  { value: "enhancement", label: "Feature Request" },
] as const;

export function ReportIssueModal({
  open,
  onOpenChange,
}: ReportIssueModalProps) {
  const { healthInfo, healthStatus } = useDataGhost();

  const [category, setCategory] = useState<string>("bug");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [includeEnv, setIncludeEnv] = useState(true);
  const [copied, setCopied] = useState(false);

  const buildIssueBody = () => {
    const categoryLabel =
      ISSUE_CATEGORIES.find((c) => c.value === category)?.label ?? category;

    const sections = [
      `### Issue Type\n${categoryLabel}`,
      `### Description / Steps to Reproduce\n${
        description.trim() || "_Describe what happened and expected behavior._"
      }`,
    ];

    if (includeEnv) {
      sections.push(
        [
          "### Environment Details",
          `- **Page:** \`${window.location.pathname}\``,
          `- **API Status:** \`${healthStatus}\``,
          `- **Backend Version:** \`${healthInfo?.version ?? "unknown"}\``,
          `- **NLP Engine:** \`${healthInfo?.nlp_engine ?? "unknown"}\``,
        ].join("\n")
      );
    }

    return sections.join("\n\n");
  };

  const buildGitHubIssueUrl = () => {
    const params = new URLSearchParams();
    const prefix =
      category === "enhancement"
        ? "[Feature] "
        : category === "detection"
          ? "[Detection] "
          : category === "ui"
            ? "[UI] "
            : "[Bug] ";

    params.set(
      "title",
      title.trim() ? `${prefix}${title.trim()}` : `${prefix}Issue report`
    );
    params.set("body", buildIssueBody());
    return `${REPO_ISSUES_NEW_URL}?${params.toString()}`;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    window.open(buildGitHubIssueUrl(), "_blank", "noopener,noreferrer");
    onOpenChange(false);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(
        `Title: ${title.trim() || "DataGhost Issue"}\n\n${buildIssueBody()}`
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard errors in restricted environments
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs" />
        <Dialog.Content
          aria-describedby="report-issue-description"
          className="fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-xl border bg-card p-6 text-card-foreground shadow-2xl focus:outline-none"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/15 text-rose-500 ring-1 ring-rose-500/25">
                <Bug className="h-5 w-5" />
              </div>
              <div>
                <Dialog.Title className="text-lg font-semibold leading-tight">
                  Report an Issue on GitHub
                </Dialog.Title>
                <p
                  id="report-issue-description"
                  className="text-xs text-muted-foreground"
                >
                  Found a bug or detection gap? Submit a pre-filled issue to{" "}
                  <span className="font-mono">gbvkoushik/Project_DataGhost</span>.
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => onOpenChange(false)}
              aria-label="Close issue report modal"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="issue-category-select"
                className="text-sm font-medium"
              >
                Category
              </label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger id="issue-category-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ISSUE_CATEGORIES.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="issue-title-input" className="text-sm font-medium">
                Issue Title
              </label>
              <Input
                id="issue-title-input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Sanitized PDF missing redaction on multi-column table"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="issue-description-textarea"
                className="text-sm font-medium"
              >
                Details / Steps to Reproduce
              </label>
              <textarea
                id="issue-description-textarea"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={4}
                placeholder="Describe what file format you used, what happened, and what you expected..."
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              />
            </div>

            <label className="flex items-center justify-between gap-3 rounded-lg border bg-muted/40 px-3.5 py-2.5 text-xs cursor-pointer">
              <div>
                <p className="font-medium text-foreground">
                  Include non-sensitive system diagnostics
                </p>
                <p className="text-muted-foreground">
                  Appends API status &amp; NLP engine only (never files or API keys).
                </p>
              </div>
              <input
                type="checkbox"
                checked={includeEnv}
                onChange={(e) => setIncludeEnv(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleCopy()}
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Details
                  </>
                )}
              </Button>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onOpenChange(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm">
                  <Github className="h-4 w-4" />
                  Open Issue on GitHub
                  <ExternalLink className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
