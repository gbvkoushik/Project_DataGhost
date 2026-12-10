import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  FileBarChart2,
  FileSearch,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/shared/EmptyState";
import { PageHeader } from "@/components/shared/PageHeader";
import { RiskScoreMeter } from "@/components/shared/RiskScoreMeter";
import { StatCard } from "@/components/shared/StatCard";
import { ScanStatusBadge } from "@/components/shared/StatusBadges";
import { useDataGhost } from "@/context/DataGhostContext";

export function DashboardPage() {
  const { scans, documents, sanitizedByDoc, geminiApiKey, setAiModalOpen } =
    useDataGhost();

  const totalScans = scans.length;
  const totalFindings = scans.reduce((acc, s) => acc + s.total_findings, 0);
  const avgRiskScore =
    totalScans > 0
      ? Math.round(scans.reduce((acc, s) => acc + s.risk_score, 0) / totalScans)
      : 0;
  const sanitizedCount = Object.keys(sanitizedByDoc).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Privacy Intelligence Overview"
        description="Monitor multi-format document scans, hidden metadata exposure, and leakage prevention."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setAiModalOpen(true)}
            >
              <KeyRound className="h-4 w-4" />
              {geminiApiKey ? "Gemini AI Active" : "Configure Gemini AI"}
            </Button>
            <Button asChild>
              <Link to="/upload">
                <Upload className="h-4 w-4" />
                Scan New Document
              </Link>
            </Button>
          </div>
        }
      />

      {scans.length === 0 ? (
        <Card className="overflow-hidden border-primary/25 bg-gradient-to-br from-card via-card to-primary/10">
          <CardContent className="grid gap-6 p-6 lg:grid-cols-12 lg:items-center">
            <div className="space-y-3 lg:col-span-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                <Lock className="h-3.5 w-3.5" />
                Zero-Leakage Document Sanitizer
              </div>
              <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
                Check files for hidden PII, secrets, and EXIF GPS before sharing
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Upload resumes, contracts, spreadsheets, slide decks, or photos.
                DataGhost inspects visible text, document properties, speaker
                notes, and hidden worksheets—then generates a clean sanitized copy.
              </p>
              <div className="flex flex-wrap gap-2.5 pt-1">
                <Button asChild>
                  <Link to="/upload">
                    <Upload className="h-4 w-4" />
                    Start First Scan
                  </Link>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAiModalOpen(true)}
                >
                  <Sparkles className="h-4 w-4" />
                  {geminiApiKey ? "Gemini Key Ready" : "Enable Gemini AI (BYOK)"}
                </Button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3 lg:col-span-7">
              <div className="rounded-xl border bg-background/70 p-4 space-y-1.5">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-primary/15 font-mono text-xs font-bold text-primary">
                  01
                </span>
                <p className="text-sm font-semibold">Upload Any Format</p>
                <p className="text-xs text-muted-foreground">
                  PDF, DOCX, XLSX, PPTX, JPG, or PNG — or try our 1-click sample resume PDF.
                </p>
              </div>
              <div className="rounded-xl border bg-background/70 p-4 space-y-1.5">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/15 font-mono text-xs font-bold text-amber-500">
                  02
                </span>
                <p className="text-sm font-semibold">Uncover Hidden Leaks</p>
                <p className="text-xs text-muted-foreground">
                  Presidio + spaCy + optional Gemini AI inspect text, EXIF GPS, and hidden tabs.
                </p>
              </div>
              <div className="rounded-xl border bg-background/70 p-4 space-y-1.5">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 font-mono text-xs font-bold text-emerald-500">
                  03
                </span>
                <p className="text-sm font-semibold">Sanitize & Download</p>
                <p className="text-xs text-muted-foreground">
                  Redact sensitive values, strip metadata, download clean files, and purge session data.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Documents Scanned"
          value={totalScans}
          subtitle={`${documents.length} uploaded in session`}
          icon={FileSearch}
          tone="info"
        />
        <StatCard
          title="Avg. Privacy Risk"
          value={`${avgRiskScore}/100`}
          subtitle={
            avgRiskScore >= 60 ? "Elevated leakage exposure" : "Within threshold"
          }
          icon={ShieldAlert}
          tone={
            avgRiskScore >= 60
              ? "danger"
              : avgRiskScore >= 35
                ? "warning"
                : "success"
          }
        />
        <StatCard
          title="Sensitive Findings"
          value={totalFindings}
          subtitle="PII, secrets, metadata & hidden data"
          icon={AlertTriangle}
          tone={totalFindings > 0 ? "warning" : "default"}
        />
        <StatCard
          title="Sanitized Documents"
          value={sanitizedCount}
          subtitle="Sanitized in current session"
          icon={ShieldCheck}
          tone="success"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Recent Document Scans</CardTitle>
              <CardDescription>
                Latest privacy intelligence scans and risk assessments.
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link to="/scans">
                View all
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {scans.length === 0 ? (
              <EmptyState
                icon={FileSearch}
                title="No document scans yet"
                description="Upload a PDF, DOCX, XLSX, PPTX, JPG, or PNG file to detect PII, secrets, metadata, and hidden data leakage."
                action={
                  <Button asChild>
                    <Link to="/upload">Upload Document</Link>
                  </Button>
                }
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Document</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Risk Score</TableHead>
                    <TableHead>Findings</TableHead>
                    <TableHead className="text-right">Inspect</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {scans.slice(0, 6).map((scan) => (
                    <TableRow key={scan.id}>
                      <TableCell>
                        <div className="font-medium">{scan.filename}</div>
                        <div className="flex flex-wrap gap-1 pt-1">
                          {scan.pii_count > 0 ? (
                            <Badge variant="secondary" className="text-[10px]">
                              PII: {scan.pii_count}
                            </Badge>
                          ) : null}
                          {scan.secret_count > 0 ? (
                            <Badge variant="secondary" className="text-[10px]">
                              Secret: {scan.secret_count}
                            </Badge>
                          ) : null}
                          {scan.metadata_leak_count > 0 ? (
                            <Badge variant="secondary" className="text-[10px]">
                              Metadata: {scan.metadata_leak_count}
                            </Badge>
                          ) : null}
                          {scan.hidden_data_count > 0 ? (
                            <Badge variant="secondary" className="text-[10px]">
                              Hidden: {scan.hidden_data_count}
                            </Badge>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell>
                        <ScanStatusBadge status={scan.status} />
                      </TableCell>
                      <TableCell>
                        <RiskScoreMeter
                          score={scan.risk_score}
                          level={scan.risk_level}
                          compact
                        />
                      </TableCell>
                      <TableCell className="font-medium tabular-nums">
                        {scan.total_findings}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button asChild variant="outline" size="sm">
                          <Link to={`/scans/${scan.id}`}>Results</Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Workflow Shortcuts</CardTitle>
            <CardDescription>
              Jump directly to DataGhost privacy protection pipelines.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Link
              to="/upload"
              className="flex items-center justify-between rounded-lg border p-3.5 transition-colors hover:bg-muted/60"
            >
              <div className="flex items-center gap-3">
                <div className="rounded-md bg-primary/10 p-2 text-primary">
                  <Upload className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-medium">Upload & Scan</p>
                  <p className="text-xs text-muted-foreground">
                    Multipart upload + AI PII & leak scan
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground" />
            </Link>

            <Link
              to="/findings"
              className="flex items-center justify-between rounded-lg border p-3.5 transition-colors hover:bg-muted/60"
            >
              <div className="flex items-center gap-3">
                <div className="rounded-md bg-amber-500/10 p-2 text-amber-600">
                  <AlertTriangle className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-medium">Inspect Findings</p>
                  <p className="text-xs text-muted-foreground">
                    Filter by category & severity
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground" />
            </Link>

            <Link
              to="/sanitization"
              className="flex items-center justify-between rounded-lg border p-3.5 transition-colors hover:bg-muted/60"
            >
              <div className="flex items-center gap-3">
                <div className="rounded-md bg-emerald-500/10 p-2 text-emerald-600">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-medium">Sanitize Documents</p>
                  <p className="text-xs text-muted-foreground">
                    Redact PII, metadata & hidden data
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground" />
            </Link>

            <Link
              to="/reports"
              className="flex items-center justify-between rounded-lg border p-3.5 transition-colors hover:bg-muted/60"
            >
              <div className="flex items-center gap-3">
                <div className="rounded-md bg-sky-500/10 p-2 text-sky-600">
                  <FileBarChart2 className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-medium">Intelligence Reports</p>
                  <p className="text-xs text-muted-foreground">
                    Consolidated summary & recommendations
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground" />
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
