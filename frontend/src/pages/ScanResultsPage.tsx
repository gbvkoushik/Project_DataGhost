import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  CheckCircle2,
  Download,
  FileSearch,
  Layers,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorBanner } from "@/components/shared/ErrorBanner";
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
import type { FindingItem, ScanResponse } from "@/types/api";

export function ScanResultsPage() {
  const { scanId } = useParams<{ scanId?: string }>();
  const navigate = useNavigate();
  const {
    scans,
    findingsByScan,
    sanitizedByDoc,
    fetchScanById,
    fetchFindingsForScan,
    runSanitization,
    removeDocument,
  } = useDataGhost();

  const [lookupId, setLookupId] = useState(scanId ?? "");
  const [activeScan, setActiveScan] = useState<ScanResponse | null>(null);
  const [findings, setFindings] = useState<FindingItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSanitizing, setIsSanitizing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteSuccess, setDeleteSuccess] = useState<string | null>(null);
  const [apiError, setApiError] = useState<ApiClientError | null>(null);

  const loadScanDetails = useCallback(
    async (targetScanId: string) => {
      if (!targetScanId) return;
      setIsLoading(true);
      setApiError(null);
      setDeleteSuccess(null);

      try {
        const [scanData, findingsData] = await Promise.all([
          fetchScanById(targetScanId),
          fetchFindingsForScan(targetScanId).catch(() => []),
        ]);
        setActiveScan(scanData);
        setFindings(findingsData);
      } catch (err) {
        setApiError(
          err instanceof ApiClientError
            ? err
            : new ApiClientError("Unable to load scan details.")
        );
        const cached = scans.find((s) => s.id === targetScanId) ?? null;
        setActiveScan(cached);
        setFindings(findingsByScan[targetScanId] ?? []);
      } finally {
        setIsLoading(false);
      }
    },
    [fetchScanById, fetchFindingsForScan, scans, findingsByScan]
  );

  useEffect(() => {
    const targetId = scanId || scans[0]?.id;
    if (targetId) {
      setLookupId(targetId);
      void loadScanDetails(targetId);
    } else {
      setActiveScan(null);
      setFindings([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scanId]);

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = lookupId.trim();
    if (!trimmed) return;
    navigate(`/scans/${encodeURIComponent(trimmed)}`);
  };

  const handleQuickSanitize = async () => {
    if (!activeScan) return;
    setIsSanitizing(true);
    setApiError(null);
    try {
      await runSanitization(activeScan.document_id, {
        redact_pii: true,
        strip_metadata: true,
        remove_hidden_data: true,
        replacement_token: "[REDACTED]",
      });
    } catch (err) {
      setApiError(
        err instanceof ApiClientError
          ? err
          : new ApiClientError("Document sanitization failed.")
      );
    } finally {
      setIsSanitizing(false);
    }
  };

  const handleDelete = async () => {
    if (!activeScan) return;
    setIsDeleting(true);
    setApiError(null);
    try {
      const res = await removeDocument(activeScan.document_id);
      setActiveScan(null);
      setFindings([]);
      setDeleteSuccess(res.message);
      navigate("/scans", { replace: true });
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

  const sanitizedRecord = activeScan
    ? sanitizedByDoc[activeScan.document_id]
    : undefined;
  const aiAnalysis = activeScan?.summary.ai_analysis;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Scan Results"
        description="Inspect scan status, privacy risk score, category & severity summary, Gemini AI analysis, and detected findings."
        actions={
          <form onSubmit={handleLookupSubmit} className="flex gap-2">
            <Input
              value={lookupId}
              onChange={(e) => setLookupId(e.target.value)}
              placeholder="Enter scan UUID..."
              aria-label="Scan ID lookup"
              className="w-48 sm:w-64"
            />
            <Button type="submit" variant="outline">
              <Search className="h-4 w-4" />
              Lookup
            </Button>
          </form>
        }
      />

      {deleteSuccess ? (
        <Alert variant="success">
          <CheckCircle2 className="h-4 w-4" />
          <AlertTitle>Data Deleted</AlertTitle>
          <AlertDescription>{deleteSuccess}</AlertDescription>
        </Alert>
      ) : null}

      {apiError ? (
        <ErrorBanner
          title="Failed to Fetch Scan"
          message={apiError.message}
          errorCode={apiError.errorCode}
          details={apiError.details}
          onRetry={
            activeScan || scanId
              ? () => void loadScanDetails(scanId || activeScan!.id)
              : undefined
          }
        />
      ) : null}

      {scans.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            Recent Scans:
          </span>
          {scans.map((s) => (
            <Button
              key={s.id}
              size="sm"
              variant={activeScan?.id === s.id ? "default" : "outline"}
              onClick={() => navigate(`/scans/${s.id}`)}
            >
              {s.filename}
            </Button>
          ))}
        </div>
      ) : null}

      {isLoading ? (
        <LoadingState label="Retrieving scan status and summary..." />
      ) : !activeScan ? (
        <EmptyState
          icon={FileSearch}
          title="No scan selected"
          description="Upload a document or enter an existing Scan UUID above to inspect privacy risks."
          action={
            <Button asChild>
              <Link to="/upload">Upload Document</Link>
            </Button>
          }
        />
      ) : (
        <div className="space-y-6">
          {sanitizedRecord ? (
            <Alert variant="success">
              <CheckCircle2 className="h-4 w-4" />
              <AlertTitle>{sanitizedRecord.message}</AlertTitle>
              <AlertDescription className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <span>
                  Generated <strong>{sanitizedRecord.sanitized_filename}</strong>{" "}
                  — {sanitizedRecord.redactions_applied} redactions,{" "}
                  {sanitizedRecord.metadata_fields_removed} metadata fields
                  removed, {sanitizedRecord.hidden_elements_removed} hidden
                  elements removed.
                </span>
                <Button asChild size="sm">
                  <a
                    href={getSanitizedDownloadUrl(
                      activeScan.document_id,
                      sanitizedRecord.download_url
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    download={sanitizedRecord.sanitized_filename}
                  >
                    <Download className="h-4 w-4" />
                    Download Sanitized File
                  </a>
                </Button>
              </AlertDescription>
            </Alert>
          ) : null}

          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle>{activeScan.filename}</CardTitle>
                    <Badge variant="outline">
                      {activeScan.file_type.toUpperCase()}
                    </Badge>
                    <ScanStatusBadge status={activeScan.status} />
                  </div>
                  <CardDescription className="mt-1">
                    Scan ID: <code>{activeScan.id}</code> • Document ID:{" "}
                    <code>{activeScan.document_id}</code>
                  </CardDescription>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void loadScanDetails(activeScan.id)}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh
                </Button>
              </CardHeader>
              <CardContent className="space-y-5">
                {activeScan.error_message ? (
                  <ErrorBanner
                    title="Scan Processing Error"
                    message={activeScan.error_message}
                  />
                ) : null}

                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Category Summary
                  </p>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-lg border p-3">
                      <p className="text-xs text-muted-foreground">PII</p>
                      <p className="mt-1 text-xl font-bold tabular-nums">
                        {activeScan.pii_count}
                      </p>
                    </div>
                    <div className="rounded-lg border p-3">
                      <p className="text-xs text-muted-foreground">Secrets</p>
                      <p className="mt-1 text-xl font-bold tabular-nums">
                        {activeScan.secret_count}
                      </p>
                    </div>
                    <div className="rounded-lg border p-3">
                      <p className="text-xs text-muted-foreground">Metadata</p>
                      <p className="mt-1 text-xl font-bold tabular-nums">
                        {activeScan.metadata_leak_count}
                      </p>
                    </div>
                    <div className="rounded-lg border p-3">
                      <p className="text-xs text-muted-foreground">
                        Hidden Data
                      </p>
                      <p className="mt-1 text-xl font-bold tabular-nums">
                        {activeScan.hidden_data_count}
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Severity Breakdown
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="danger">
                      Critical: {activeScan.summary.by_severity.critical}
                    </Badge>
                    <Badge variant="orange">
                      High: {activeScan.summary.by_severity.high}
                    </Badge>
                    <Badge variant="warning">
                      Medium: {activeScan.summary.by_severity.medium}
                    </Badge>
                    <Badge variant="info">
                      Low: {activeScan.summary.by_severity.low}
                    </Badge>
                  </div>
                </div>

                {activeScan.summary.metadata_keys_found.length > 0 ||
                activeScan.summary.hidden_leak_indicators.length > 0 ? (
                  <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <Layers className="h-4 w-4 text-primary" />
                      Metadata & Hidden Leakage Indicators
                    </div>
                    {activeScan.summary.metadata_keys_found.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="font-medium text-muted-foreground">
                          Metadata keys:
                        </span>
                        {activeScan.summary.metadata_keys_found.map((k) => (
                          <Badge key={k} variant="secondary">
                            {k}
                          </Badge>
                        ))}
                      </div>
                    ) : null}
                    {activeScan.summary.hidden_leak_indicators.length > 0 ? (
                      <ul className="list-disc pl-4 text-xs text-muted-foreground space-y-1">
                        {activeScan.summary.hidden_leak_indicators.map(
                          (ind, idx) => (
                            <li key={idx}>{ind}</li>
                          )
                        )}
                      </ul>
                    ) : null}
                  </div>
                ) : null}

                {aiAnalysis ? (
                  <div className="rounded-lg border bg-primary/5 p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-sm font-semibold">
                        <Sparkles className="h-4 w-4 text-primary" />
                        Gemini AI Contextual Analysis
                      </div>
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
                    {aiAnalysis.executive_summary ? (
                      <p className="text-sm text-foreground">
                        {aiAnalysis.executive_summary}
                      </p>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        {aiAnalysis.error_message
                          ? aiAnalysis.error_message
                          : "AI analysis was skipped (configure a Gemini API key in AI Settings to enable)."}
                      </p>
                    )}
                    {aiAnalysis.recommendations.length > 0 ? (
                      <ul className="list-disc pl-4 text-xs text-muted-foreground space-y-1 pt-1">
                        {aiAnalysis.recommendations.map((rec, i) => (
                          <li key={i}>{rec}</li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Privacy Risk Score</CardTitle>
                <CardDescription>
                  Total findings detected:{" "}
                  <strong className="text-foreground">
                    {activeScan.total_findings}
                  </strong>
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <RiskScoreMeter
                  score={activeScan.risk_score}
                  level={activeScan.risk_level}
                />

                <div className="space-y-2 border-t pt-4">
                  <Button
                    className="w-full"
                    disabled={isSanitizing}
                    onClick={() => void handleQuickSanitize()}
                  >
                    <ShieldCheck className="h-4 w-4" />
                    {isSanitizing
                      ? "Sanitizing Document..."
                      : "Sanitize Document"}
                  </Button>

                  {sanitizedRecord ? (
                    <Button asChild variant="secondary" className="w-full">
                      <a
                        href={getSanitizedDownloadUrl(
                          activeScan.document_id,
                          sanitizedRecord.download_url
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        download={sanitizedRecord.sanitized_filename}
                      >
                        <Download className="h-4 w-4" />
                        Download Sanitized File
                      </a>
                    </Button>
                  ) : null}

                  <Button asChild variant="outline" className="w-full">
                    <Link to={`/reports?scanId=${activeScan.id}`}>
                      View Consolidated Report
                    </Link>
                  </Button>

                  <Button
                    type="button"
                    variant="destructive"
                    className="w-full"
                    disabled={isDeleting}
                    onClick={() => void handleDelete()}
                  >
                    <Trash2 className="h-4 w-4" />
                    {isDeleting
                      ? "Deleting Data..."
                      : "Delete Document & History"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Detected Findings ({findings.length})</CardTitle>
                <CardDescription>
                  Retrieved from{" "}
                  <code>GET /api/v1/scans/{activeScan.id}/findings</code>.
                </CardDescription>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link to={`/findings?scanId=${activeScan.id}`}>
                  Open Interactive Findings Explorer
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {findings.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No findings returned for this scan.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Entity Type</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Severity</TableHead>
                      <TableHead>Location</TableHead>
                      <TableHead>Masked Value</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {findings.map((finding) => (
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
