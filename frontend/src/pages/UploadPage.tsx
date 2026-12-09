import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  FileSearch,
  KeyRound,
  Loader2,
  Play,
  Shield,
  Sparkles,
  Upload,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ErrorBanner } from "@/components/shared/ErrorBanner";
import { FileDropzone, formatBytes } from "@/components/shared/FileDropzone";
import { PageHeader } from "@/components/shared/PageHeader";
import { useDataGhost } from "@/context/DataGhostContext";
import { ApiClientError } from "@/services/api";
import type { DocumentResponse, ScanResponse } from "@/types/api";

export function UploadPage() {
  const navigate = useNavigate();
  const {
    documents,
    geminiApiKey,
    healthInfo,
    setAiModalOpen,
    uploadAndScanDocument,
    triggerScan,
  } = useDataGhost();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [includeMetadata, setIncludeMetadata] = useState(true);
  const [includeHiddenData, setIncludeHiddenData] = useState(true);
  const [useGemini, setUseGemini] = useState(true);
  const [autoScan, setAutoScan] = useState(true);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [apiError, setApiError] = useState<ApiClientError | null>(null);

  const [lastUploadedDoc, setLastUploadedDoc] =
    useState<DocumentResponse | null>(null);
  const [lastCreatedScan, setLastCreatedScan] = useState<ScanResponse | null>(
    null
  );
  const [scanningDocId, setScanningDocId] = useState<string | null>(null);

  const handleUpload = async () => {
    if (!selectedFile) {
      setValidationError("Please choose a valid document before uploading.");
      return;
    }

    setIsSubmitting(true);
    setUploadProgress(0);
    setApiError(null);
    setLastUploadedDoc(null);
    setLastCreatedScan(null);

    try {
      const result = await uploadAndScanDocument(selectedFile, {
        autoScan,
        includeMetadata,
        includeHiddenData,
        useGemini,
        onProgress: (p) => setUploadProgress(p.percentage),
      });

      setLastUploadedDoc(result.document);
      if (result.scan) {
        setLastCreatedScan(result.scan);
      }
      setSelectedFile(null);
    } catch (err) {
      setApiError(
        err instanceof ApiClientError
          ? err
          : new ApiClientError("Failed to upload document.")
      );
    } finally {
      setIsSubmitting(false);
      setUploadProgress(null);
    }
  };

  const handleManualScan = async (documentId: string) => {
    setScanningDocId(documentId);
    setApiError(null);
    try {
      const scan = await triggerScan(documentId, {
        includeMetadata,
        includeHiddenData,
        useGemini,
      });
      navigate(`/scans/${scan.id}`);
    } catch (err) {
      setApiError(
        err instanceof ApiClientError
          ? err
          : new ApiClientError("Failed to trigger scan.")
      );
    } finally {
      setScanningDocId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Upload & Scan Document"
        description="Upload PDF, DOCX, XLSX, PPTX, JPG, or PNG files via multipart/form-data to detect sensitive data and hidden leaks."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setAiModalOpen(true)}
          >
            <KeyRound className="h-4 w-4" />
            {geminiApiKey ? "Gemini Key Active" : "Set Gemini API Key"}
          </Button>
        }
      />

      {apiError ? (
        <ErrorBanner
          title={
            apiError.status === 413
              ? "File Too Large (413)"
              : apiError.status === 415
                ? "Unsupported Media Type (415)"
                : apiError.status === 400
                  ? "Invalid Upload (400)"
                  : "Upload / Scan Error"
          }
          message={apiError.message}
          errorCode={apiError.errorCode}
          details={apiError.details}
          onRetry={selectedFile ? () => void handleUpload() : undefined}
        />
      ) : null}

      {lastUploadedDoc ? (
        <Alert variant="success" data-testid="upload-success-alert">
          <CheckCircle2 className="h-4 w-4" />
          <AlertTitle>
            {lastCreatedScan
              ? "Document uploaded & scan completed"
              : lastUploadedDoc.message}
          </AlertTitle>
          <AlertDescription className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p>
                <strong>{lastUploadedDoc.filename}</strong> (
                {lastUploadedDoc.file_type.toUpperCase()}, ID:{" "}
                <code>{lastUploadedDoc.id}</code>)
              </p>
              {lastCreatedScan ? (
                <p className="text-xs">
                  Scan <code>{lastCreatedScan.id}</code> — Status:{" "}
                  <strong>{lastCreatedScan.status}</strong>, Risk Score:{" "}
                  <strong>{lastCreatedScan.risk_score}</strong> (
                  {lastCreatedScan.total_findings} findings)
                </p>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2">
              {lastCreatedScan ? (
                <Button asChild size="sm">
                  <Link to={`/scans/${lastCreatedScan.id}`}>
                    <FileSearch className="h-4 w-4" />
                    View Scan Results
                  </Link>
                </Button>
              ) : (
                <Button
                  size="sm"
                  onClick={() => void handleManualScan(lastUploadedDoc.id)}
                  disabled={scanningDocId === lastUploadedDoc.id}
                >
                  <Play className="h-4 w-4" />
                  Start Privacy Scan
                </Button>
              )}
            </div>
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Document Ingestion</CardTitle>
            <CardDescription>
              Files are transmitted as <code>multipart/form-data</code> to{" "}
              <code>POST /api/v1/documents</code>.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <FileDropzone
              selectedFile={selectedFile}
              onFileSelect={setSelectedFile}
              uploadProgress={uploadProgress}
              isUploading={isSubmitting}
              validationError={validationError}
              onValidationError={setValidationError}
            />

            <div className="grid gap-4 rounded-lg border bg-muted/30 p-4 sm:grid-cols-2 lg:grid-cols-4">
              <label className="flex items-center justify-between gap-2 text-sm cursor-pointer">
                <div>
                  <p className="font-medium">Include Metadata</p>
                  <p className="text-xs text-muted-foreground">
                    EXIF & properties
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={includeMetadata}
                  onChange={(e) => setIncludeMetadata(e.target.checked)}
                  disabled={isSubmitting}
                  className="h-4 w-4 accent-primary"
                />
              </label>

              <label className="flex items-center justify-between gap-2 text-sm cursor-pointer">
                <div>
                  <p className="font-medium">Hidden Data</p>
                  <p className="text-xs text-muted-foreground">
                    Sheets, notes, tags
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={includeHiddenData}
                  onChange={(e) => setIncludeHiddenData(e.target.checked)}
                  disabled={isSubmitting}
                  className="h-4 w-4 accent-primary"
                />
              </label>

              <label className="flex items-center justify-between gap-2 text-sm cursor-pointer">
                <div>
                  <p className="font-medium flex items-center gap-1">
                    <Sparkles className="h-3.5 w-3.5 text-primary" />
                    Gemini AI
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {geminiApiKey
                      ? "Using BYOK key"
                      : healthInfo?.gemini_configured
                        ? "Using server key"
                        : "Skipped if no key"}
                  </p>
                </div>
                <input
                  type="checkbox"
                  aria-label="Use Gemini AI analysis"
                  checked={useGemini}
                  onChange={(e) => setUseGemini(e.target.checked)}
                  disabled={isSubmitting}
                  className="h-4 w-4 accent-primary"
                />
              </label>

              <label className="flex items-center justify-between gap-2 text-sm cursor-pointer">
                <div>
                  <p className="font-medium">Auto-start Scan</p>
                  <p className="text-xs text-muted-foreground">
                    POST /api/v1/scans
                  </p>
                </div>
                <input
                  type="checkbox"
                  aria-label="Auto-start scan after upload"
                  checked={autoScan}
                  onChange={(e) => setAutoScan(e.target.checked)}
                  disabled={isSubmitting}
                  className="h-4 w-4 accent-primary"
                />
              </label>
            </div>

            <div className="flex justify-end gap-3">
              <Button
                type="button"
                size="lg"
                disabled={!selectedFile || isSubmitting}
                onClick={() => void handleUpload()}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {uploadProgress !== null && uploadProgress < 100
                      ? `Uploading (${uploadProgress}%)...`
                      : "Scanning Document..."}
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4" />
                    {autoScan ? "Upload & Start Scan" : "Upload Document"}
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Supported Inspection Layers</CardTitle>
            <CardDescription>
              Multi-format leakage vectors evaluated by DataGhost.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="flex gap-3">
              <Shield className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div>
                <p className="font-medium">PII & Secret Detection</p>
                <p className="text-xs text-muted-foreground">
                  Emails, phone numbers, SSNs, credit cards, API keys, private
                  keys, and DB URLs via Presidio + spaCy.
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <Shield className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div>
                <p className="font-medium">Metadata & Hidden Artifacts</p>
                <p className="text-xs text-muted-foreground">
                  EXIF/GPS tags, PDF annotations, DOCX comments & tracked
                  deletions, hidden XLSX sheets/rows, and PPTX speaker notes.
                </p>
              </div>
            </div>
            <div className="rounded-lg border bg-muted/40 p-3">
              <p className="text-xs font-medium text-foreground">
                Session Uploaded Documents ({documents.length})
              </p>
              {documents.length === 0 ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  No documents uploaded in this session yet.
                </p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {documents.slice(0, 4).map((doc) => (
                    <li
                      key={doc.id}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">{doc.filename}</p>
                        <p className="text-muted-foreground">
                          {doc.file_type.toUpperCase()} •{" "}
                          {formatBytes(doc.file_size)}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={scanningDocId === doc.id}
                        onClick={() => void handleManualScan(doc.id)}
                      >
                        Scan
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
