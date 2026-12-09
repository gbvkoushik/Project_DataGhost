import { useState } from "react";
import { Link } from "react-router-dom";
import {
  CheckCircle2,
  Download,
  Loader2,
  ShieldCheck,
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorBanner } from "@/components/shared/ErrorBanner";
import { formatBytes } from "@/components/shared/FileDropzone";
import { PageHeader } from "@/components/shared/PageHeader";
import { RiskLevelBadge } from "@/components/shared/StatusBadges";
import { useDataGhost } from "@/context/DataGhostContext";
import { ApiClientError } from "@/services/api";
import { getSanitizedDownloadUrl } from "@/services/documentService";
import type { SanitizeDocumentResponse } from "@/types/api";

export function SanitizationPage() {
  const {
    documents,
    scans,
    sanitizedByDoc,
    runSanitization,
    removeDocument,
  } = useDataGhost();

  const availableDocs =
    documents.length > 0
      ? documents.map((d) => ({
          id: d.id,
          filename: d.filename,
          scan: scans.find((s) => s.document_id === d.id),
        }))
      : scans.map((s) => ({
          id: s.document_id,
          filename: s.filename,
          scan: s,
        }));

  const [selectedDocId, setSelectedDocId] = useState(
    availableDocs[0]?.id ?? ""
  );
  const [customDocId, setCustomDocId] = useState("");
  const [redactPii, setRedactPii] = useState(true);
  const [stripMetadata, setStripMetadata] = useState(true);
  const [removeHiddenData, setRemoveHiddenData] = useState(true);
  const [replacementToken, setReplacementToken] = useState("[REDACTED]");

  const [isSanitizing, setIsSanitizing] = useState(false);
  const [deletingDocId, setDeletingDocId] = useState<string | null>(null);
  const [deleteMessage, setDeleteMessage] = useState<string | null>(null);
  const [apiError, setApiError] = useState<ApiClientError | null>(null);
  const [result, setResult] = useState<SanitizeDocumentResponse | null>(null);

  const targetDocumentId = customDocId.trim() || selectedDocId;

  const handleSanitize = async () => {
    if (!targetDocumentId) {
      setApiError(
        new ApiClientError(
          "Please select a document or enter a valid document UUID."
        )
      );
      return;
    }

    setIsSanitizing(true);
    setApiError(null);
    setResult(null);
    setDeleteMessage(null);

    try {
      const response = await runSanitization(targetDocumentId, {
        redact_pii: redactPii,
        strip_metadata: stripMetadata,
        remove_hidden_data: removeHiddenData,
        replacement_token: replacementToken.trim() || "[REDACTED]",
      });
      setResult(response);
    } catch (err) {
      setApiError(
        err instanceof ApiClientError
          ? err
          : new ApiClientError("Failed to sanitize document.")
      );
    } finally {
      setIsSanitizing(false);
    }
  };

  const handleDelete = async (docId: string) => {
    setDeletingDocId(docId);
    setApiError(null);
    setDeleteMessage(null);
    try {
      const res = await removeDocument(docId);
      if (result?.document_id === docId) setResult(null);
      if (selectedDocId === docId) setSelectedDocId("");
      setDeleteMessage(res.message);
    } catch (err) {
      setApiError(
        err instanceof ApiClientError
          ? err
          : new ApiClientError("Failed to delete document.")
      );
    } finally {
      setDeletingDocId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Document Sanitization & Privacy Cleanup"
        description="Sanitize documents via POST /api/v1/documents/{document_id}/sanitize, download clean files, or permanently delete uploaded data."
      />

      {apiError ? (
        <ErrorBanner
          title="Sanitization / Cleanup Failed"
          message={apiError.message}
          errorCode={apiError.errorCode}
          details={apiError.details}
          onRetry={targetDocumentId ? () => void handleSanitize() : undefined}
        />
      ) : null}

      {deleteMessage ? (
        <Alert variant="success" data-testid="delete-success-alert">
          <CheckCircle2 className="h-4 w-4" />
          <AlertTitle>Uploaded Data Removed</AlertTitle>
          <AlertDescription>{deleteMessage}</AlertDescription>
        </Alert>
      ) : null}

      {result ? (
        <Alert variant="success" data-testid="sanitization-success-alert">
          <CheckCircle2 className="h-4 w-4" />
          <AlertTitle>{result.message}</AlertTitle>
          <AlertDescription className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p>
                Sanitized output: <strong>{result.sanitized_filename}</strong> (
                {result.file_type.toUpperCase()}, {formatBytes(result.file_size)})
              </p>
              <p className="text-xs">
                Redactions applied: <strong>{result.redactions_applied}</strong>{" "}
                • Metadata fields removed:{" "}
                <strong>{result.metadata_fields_removed}</strong> • Hidden
                elements removed:{" "}
                <strong>{result.hidden_elements_removed}</strong>
              </p>
            </div>
            <Button asChild size="sm">
              <a
                href={getSanitizedDownloadUrl(
                  result.document_id,
                  result.download_url
                )}
                target="_blank"
                rel="noopener noreferrer"
                download={result.sanitized_filename}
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
          <CardHeader>
            <CardTitle>Sanitization Options</CardTitle>
            <CardDescription>
              Configure <code>redact_pii</code>, <code>strip_metadata</code>,{" "}
              <code>remove_hidden_data</code>, and{" "}
              <code>replacement_token</code>.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {availableDocs.length > 0 ? (
              <div className="space-y-1.5">
                <label
                  htmlFor="sanitize-doc-select"
                  className="text-sm font-medium"
                >
                  Select Session Document
                </label>
                <Select
                  value={selectedDocId}
                  onValueChange={(val) => {
                    setSelectedDocId(val);
                    setCustomDocId("");
                  }}
                >
                  <SelectTrigger id="sanitize-doc-select">
                    <SelectValue placeholder="Choose a document" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableDocs.map((doc) => (
                      <SelectItem key={doc.id} value={doc.id}>
                        {doc.filename} ({doc.id})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="custom-document-id"
                  className="text-sm font-medium"
                >
                  Or Enter Document UUID Directly
                </label>
                <Input
                  id="custom-document-id"
                  value={customDocId}
                  onChange={(e) => setCustomDocId(e.target.value)}
                  placeholder="e.g. 6f52c87b-4f16-4f5f-9464-4821a774bb18"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="replacement-token-input"
                  className="text-sm font-medium"
                >
                  Replacement Token
                </label>
                <Input
                  id="replacement-token-input"
                  value={replacementToken}
                  onChange={(e) => setReplacementToken(e.target.value)}
                  placeholder="[REDACTED]"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <label className="flex items-center justify-between rounded-lg border p-3.5 text-sm cursor-pointer">
                <div>
                  <p className="font-medium">Redact PII & Secrets</p>
                  <p className="text-xs text-muted-foreground">
                    <code>redact_pii</code>
                  </p>
                </div>
                <input
                  type="checkbox"
                  aria-label="Redact PII"
                  checked={redactPii}
                  onChange={(e) => setRedactPii(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
              </label>

              <label className="flex items-center justify-between rounded-lg border p-3.5 text-sm cursor-pointer">
                <div>
                  <p className="font-medium">Strip Metadata</p>
                  <p className="text-xs text-muted-foreground">
                    <code>strip_metadata</code>
                  </p>
                </div>
                <input
                  type="checkbox"
                  aria-label="Strip metadata"
                  checked={stripMetadata}
                  onChange={(e) => setStripMetadata(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
              </label>

              <label className="flex items-center justify-between rounded-lg border p-3.5 text-sm cursor-pointer">
                <div>
                  <p className="font-medium">Remove Hidden Data</p>
                  <p className="text-xs text-muted-foreground">
                    <code>remove_hidden_data</code>
                  </p>
                </div>
                <input
                  type="checkbox"
                  aria-label="Remove hidden data"
                  checked={removeHiddenData}
                  onChange={(e) => setRemoveHiddenData(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
              </label>
            </div>

            <div className="flex flex-wrap justify-between gap-3">
              <Button
                type="button"
                variant="destructive"
                disabled={
                  !targetDocumentId ||
                  isSanitizing ||
                  deletingDocId === targetDocumentId
                }
                onClick={() => void handleDelete(targetDocumentId)}
              >
                <Trash2 className="h-4 w-4" />
                {deletingDocId === targetDocumentId
                  ? "Deleting..."
                  : "Delete Uploaded Data"}
              </Button>

              <Button
                type="button"
                size="lg"
                disabled={!targetDocumentId || isSanitizing}
                onClick={() => void handleSanitize()}
              >
                {isSanitizing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Sanitizing Document...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    Sanitize Document
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Document Queue</CardTitle>
            <CardDescription>
              Download sanitized outputs or delete documents from storage &
              database.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {availableDocs.length === 0 ? (
              <EmptyState
                icon={ShieldCheck}
                title="No documents loaded"
                description="Upload a document first to sanitize it or remove uploaded data."
                action={
                  <Button asChild size="sm">
                    <Link to="/upload">Upload Document</Link>
                  </Button>
                }
              />
            ) : (
              <ul className="space-y-3">
                {availableDocs.map((item) => {
                  const sanitizedInfo = sanitizedByDoc[item.id];
                  return (
                    <li
                      key={item.id}
                      className="rounded-lg border p-3 text-sm space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-medium">
                            {item.filename}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            ID: <code>{item.id}</code>
                          </p>
                        </div>
                        {item.scan ? (
                          <RiskLevelBadge level={item.scan.risk_level} />
                        ) : null}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <Badge
                          variant={sanitizedInfo ? "success" : "secondary"}
                        >
                          {sanitizedInfo
                            ? sanitizedInfo.sanitized_filename
                            : "Needs Sanitization"}
                        </Badge>
                        <div className="flex items-center gap-1.5">
                          {sanitizedInfo ? (
                            <Button asChild size="sm" variant="outline">
                              <a
                                href={getSanitizedDownloadUrl(
                                  item.id,
                                  sanitizedInfo.download_url
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                download={sanitizedInfo.sanitized_filename}
                              >
                                <Download className="h-3.5 w-3.5" />
                                Download
                              </a>
                            </Button>
                          ) : null}
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label={`Delete ${item.filename}`}
                            disabled={deletingDocId === item.id}
                            onClick={() => void handleDelete(item.id)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
