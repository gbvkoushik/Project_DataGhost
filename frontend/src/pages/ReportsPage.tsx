import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  CheckCircle,
  Download,
  FileBarChart2,
  Printer,
  RefreshCw,
  Sparkles,
  Trash2,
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
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorBanner } from "@/components/shared/ErrorBanner";
import { formatBytes } from "@/components/shared/FileDropzone";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { RiskScoreMeter } from "@/components/shared/RiskScoreMeter";
import {
  CategoryBadge,
  ScanStatusBadge,
  SeverityBadge,
} from "@/components/shared/StatusBadges";
import { useDataGhost } from "@/context/DataGhostContext";
import { ApiClientError } from "@/services/api";
import { getSanitizedDownloadUrl } from "@/services/documentService";
import type { ScanReportResponse } from "@/types/api";

export function ReportsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    scans,
    reportsByScan,
    fetchReportForScan,
    removeDocument,
  } = useDataGhost();

  const initialScanId = searchParams.get("scanId") || scans[0]?.id || "";
  const [selectedScanId, setSelectedScanId] = useState(initialScanId);
  const [manualScanId, setManualScanId] = useState(initialScanId);
  const [report, setReport] = useState<ScanReportResponse | null>(
    initialScanId ? reportsByScan[initialScanId] ?? null : null
  );
  const [isLoading, setIsLoading] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [apiError, setApiError] = useState<ApiClientError | null>(null);

  const loadReport = useCallback(
    async (scanId: string) => {
      if (!scanId.trim()) return;
      setIsLoading(true);
      setApiError(null);
      try {
        const data = await fetchReportForScan(scanId);
        setReport(data);
      } catch (err) {
        setApiError(
          err instanceof ApiClientError
            ? err
            : new ApiClientError("Failed to generate compliance report.")
        );
        setReport(reportsByScan[scanId] ?? null);
      } finally {
        setIsLoading(false);
      }
    },
    [fetchReportForScan, reportsByScan]
  );

  useEffect(() => {
    if (selectedScanId) {
      void loadReport(selectedScanId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedScanId]);

  const handleSelectScan = (scanId: string) => {
    setSelectedScanId(scanId);
    setManualScanId(scanId);
    setSearchParams({ scanId });
  };

  const handleExportJson = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `dataghost-report-${report.scan_id}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteDocument = async () => {
    if (!report) return;
    setIsDeleting(true);
    setApiError(null);
    try {
      await removeDocument(report.document.id);
      setReport(null);
      setSelectedScanId("");
      setManualScanId("");
      setSearchParams({});
    } catch (err) {
      setApiError(
        err instanceof ApiClientError
          ? err
          : new ApiClientError("Failed to delete document.")
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const aiAnalysis = report?.summary.ai_analysis;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Privacy Intelligence Reports"
        description="Consolidated document metadata, sanitization state, AI executive summary, findings, and recommendations via GET /api/v1/reports/{scan_id}."
        actions={
          <div className="flex flex-wrap gap-2">
            {scans.length > 0 ? (
              <Select value={selectedScanId} onValueChange={handleSelectScan}>
                <SelectTrigger className="w-56" aria-label="Select report scan">
                  <SelectValue placeholder="Choose a scan" />
                </SelectTrigger>
                <SelectContent>
                  {scans.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.filename}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (manualScanId.trim()) handleSelectScan(manualScanId.trim());
              }}
              className="flex gap-2"
            >
              <Input
                value={manualScanId}
                onChange={(e) => setManualScanId(e.target.value)}
                placeholder="Enter scan UUID..."
                aria-label="Report scan ID"
                className="w-44"
              />
              <Button type="submit" variant="outline">
                Fetch Report
              </Button>
            </form>
          </div>
        }
      />

      {apiError ? (
        <ErrorBanner
          title="Unable to Load Report"
          message={apiError.message}
          errorCode={apiError.errorCode}
          details={apiError.details}
          onRetry={
            selectedScanId ? () => void loadReport(selectedScanId) : undefined
          }
        />
      ) : null}

      {isLoading ? (
        <LoadingState label="Loading consolidated privacy report..." />
      ) : !report ? (
        <EmptyState
          icon={FileBarChart2}
          title="No report loaded"
          description="Select a completed scan or enter a Scan UUID to view its consolidated privacy intelligence report."
          action={
            <Button asChild>
              <Link to="/upload">Upload Document</Link>
            </Button>
          }
        />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-5">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold">
                  {report.document.filename}
                </h2>
                <Badge variant="outline">
                  {report.document.file_type.toUpperCase()}
                </Badge>
                <ScanStatusBadge status={report.status} />
                <Badge
                  variant={
                    report.document.is_sanitized ? "success" : "secondary"
                  }
                >
                  {report.document.is_sanitized
                    ? `Sanitized: ${report.document.sanitized_filename ?? "Yes"}`
                    : "Not Yet Sanitized"}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Report ID: <code>{report.report_id}</code> • Scan ID:{" "}
                <code>{report.scan_id}</code> • Generated:{" "}
                {new Date(report.generated_at).toLocaleString()}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {report.document.is_sanitized && report.document.download_url ? (
                <Button asChild size="sm">
                  <a
                    href={getSanitizedDownloadUrl(
                      report.document.id,
                      report.document.download_url
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    download={report.document.sanitized_filename ?? undefined}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Sanitized File
                  </a>
                </Button>
              ) : null}
              <Button
                variant="outline"
                size="sm"
                onClick={() => void loadReport(report.scan_id)}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </Button>
              <Button variant="outline" size="sm" onClick={handleExportJson}>
                <Download className="h-3.5 w-3.5" />
                Export JSON
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.print()}
              >
                <Printer className="h-3.5 w-3.5" />
                Print
              </Button>
              <Button
                variant="destructive"
                size="sm"
                disabled={isDeleting}
                onClick={() => void handleDeleteDocument()}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {isDeleting ? "Deleting..." : "Delete Data"}
              </Button>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Document & Exposure Summary</CardTitle>
                <CardDescription>
                  Size: {formatBytes(report.document.file_size)} • SHA-256:{" "}
                  <code className="text-xs">
                    {report.document.sha256_hash.slice(0, 16)}...
                  </code>
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                {aiAnalysis ? (
                  <div className="rounded-lg border bg-primary/5 p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                        <Sparkles className="h-4 w-4 text-primary" />
                        AI Executive Summary
                      </span>
                      <Badge
                        variant={
                          aiAnalysis.status === "completed"
                            ? "success"
                            : aiAnalysis.status === "error" ||
                                aiAnalysis.status === "failed"
                              ? "danger"
                              : "secondary"
                        }
                      >
                        {aiAnalysis.status}
                        {aiAnalysis.model ? ` • ${aiAnalysis.model}` : ""}
                      </Badge>
                    </div>
                    <p className="text-sm text-foreground">
                      {aiAnalysis.executive_summary ||
                        aiAnalysis.error_message ||
                        "Gemini AI analysis was skipped for this scan."}
                    </p>
                  </div>
                ) : null}

                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Severity Breakdown ({report.total_findings} Total)
                  </p>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-lg border p-3 text-center">
                      <p className="text-xs text-muted-foreground">Critical</p>
                      <p className="mt-1 text-xl font-bold text-rose-600">
                        {report.summary.by_severity.critical}
                      </p>
                    </div>
                    <div className="rounded-lg border p-3 text-center">
                      <p className="text-xs text-muted-foreground">High</p>
                      <p className="mt-1 text-xl font-bold text-orange-600">
                        {report.summary.by_severity.high}
                      </p>
                    </div>
                    <div className="rounded-lg border p-3 text-center">
                      <p className="text-xs text-muted-foreground">Medium</p>
                      <p className="mt-1 text-xl font-bold text-amber-600">
                        {report.summary.by_severity.medium}
                      </p>
                    </div>
                    <div className="rounded-lg border p-3 text-center">
                      <p className="text-xs text-muted-foreground">Low</p>
                      <p className="mt-1 text-xl font-bold text-sky-600">
                        {report.summary.by_severity.low}
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Category Distribution
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="secondary">
                      PII: {report.summary.by_category.pii}
                    </Badge>
                    <Badge variant="secondary">
                      Secrets: {report.summary.by_category.secret}
                    </Badge>
                    <Badge variant="secondary">
                      Metadata: {report.summary.by_category.metadata}
                    </Badge>
                    <Badge variant="secondary">
                      Hidden Data: {report.summary.by_category.hidden_data}
                    </Badge>
                  </div>
                </div>

                {Object.keys(report.summary.by_entity_type).length > 0 ? (
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Detected Entity Types
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {Object.entries(report.summary.by_entity_type).map(
                        ([entity, count]) => (
                          <Badge key={entity} variant="outline">
                            {entity}: {count}
                          </Badge>
                        )
                      )}
                    </div>
                  </div>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Overall Risk & Recommendations</CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <RiskScoreMeter
                  score={report.risk_score}
                  level={report.risk_level}
                />

                <div className="space-y-3 border-t pt-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Prioritized Recommendations
                  </p>
                  {report.recommendations.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No immediate remediation actions listed.
                    </p>
                  ) : (
                    <ul className="space-y-2.5 text-sm">
                      {report.recommendations.map((rec, i) => (
                        <li key={i} className="flex gap-2">
                          <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                          <span>{rec}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Report Findings ({report.findings.length})</CardTitle>
            </CardHeader>
            <CardContent>
              {report.findings.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No findings recorded in this report.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Entity</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Severity</TableHead>
                      <TableHead>Location</TableHead>
                      <TableHead>Masked Value</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {report.findings.map((finding) => (
                      <TableRow key={finding.id}>
                        <TableCell className="font-medium">
                          {finding.entity_type}
                        </TableCell>
                        <TableCell>
                          <CategoryBadge category={finding.category} />
                        </TableCell>
                        <TableCell>
                          <SeverityBadge severity={finding.severity} />
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {finding.location}
                        </TableCell>
                        <TableCell>
                          <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
                            {finding.masked_value}
                          </code>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
