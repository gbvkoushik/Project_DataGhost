import React, { useRef, useState } from "react";
import { AlertCircle, FileText, UploadCloud, X } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  ALLOWED_DOCUMENT_EXTENSIONS,
  validateDocumentFile,
} from "@/services/documentService";
import { cn } from "@/lib/utils";

interface FileDropzoneProps {
  selectedFile: File | null;
  onFileSelect: (file: File | null) => void;
  uploadProgress?: number | null;
  isUploading?: boolean;
  validationError?: string | null;
  onValidationError?: (message: string | null) => void;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function FileDropzone({
  selectedFile,
  onFileSelect,
  uploadProgress,
  isUploading = false,
  validationError,
  onValidationError,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleCandidateFile = (file: File | undefined | null) => {
    if (!file) return;
    const err = validateDocumentFile(file);
    if (err) {
      onValidationError?.(err);
      onFileSelect(null);
      return;
    }
    onValidationError?.(null);
    onFileSelect(file);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isUploading) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (isUploading) return;
    const file = e.dataTransfer.files?.[0];
    handleCandidateFile(file);
  };

  return (
    <div className="space-y-4">
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          "relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition-all",
          isDragging
            ? "border-primary bg-primary/10 ring-4 ring-primary/15"
            : "border-muted-foreground/25 bg-muted/15 hover:border-primary/60 hover:bg-muted/35",
          isUploading && "pointer-events-none opacity-75"
        )}
      >
        <input
          ref={inputRef}
          id="document-file-input"
          data-testid="document-file-input"
          type="file"
          className="sr-only"
          accept={ALLOWED_DOCUMENT_EXTENSIONS.join(",")}
          disabled={isUploading}
          onChange={(e) => {
            const file = e.target.files?.[0];
            handleCandidateFile(file);
            e.target.value = "";
          }}
        />

        <div className="mb-3 rounded-2xl bg-gradient-to-br from-primary/20 to-cyan-500/15 p-4 text-primary ring-1 ring-primary/25">
          <UploadCloud className="h-7 w-7" />
        </div>
        <h3 className="text-base font-semibold tracking-tight">
          Drop your document here, or browse
        </h3>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">
          Inspects visible text, credentials, document properties, EXIF GPS tags,
          and hidden layers up to 25 MB.
        </p>

        <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
          {["PDF", "DOCX", "XLSX", "PPTX", "JPG", "PNG"].map((fmt) => (
            <span
              key={fmt}
              className="rounded-md border bg-background/80 px-2 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground"
            >
              {fmt}
            </span>
          ))}
        </div>

        <Button
          type="button"
          variant="outline"
          className="mt-4"
          disabled={isUploading}
          onClick={() => inputRef.current?.click()}
        >
          Choose Document
        </Button>
      </div>

      {validationError ? (
        <Alert variant="destructive" data-testid="file-validation-error">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{validationError}</AlertDescription>
        </Alert>
      ) : null}

      {selectedFile ? (
        <div className="rounded-lg border bg-card p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="rounded-md bg-primary/10 p-2 text-primary">
                <FileText className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {selectedFile.name}
                </p>
                <p className="text-xs text-muted-foreground">
                  {formatBytes(selectedFile.size)}
                  {selectedFile.type ? ` • ${selectedFile.type}` : ""}
                </p>
              </div>
            </div>
            {!isUploading ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Remove selected file"
                onClick={() => {
                  onFileSelect(null);
                  onValidationError?.(null);
                }}
              >
                <X className="h-4 w-4" />
              </Button>
            ) : null}
          </div>

          {typeof uploadProgress === "number" ? (
            <div className="mt-3 space-y-1.5">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Uploading document...</span>
                <span className="font-medium tabular-nums">
                  {uploadProgress}%
                </span>
              </div>
              <Progress value={uploadProgress} aria-label="Upload progress" />
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
