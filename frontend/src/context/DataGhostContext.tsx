import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  clearStoredGeminiKey,
  getStoredGeminiKey,
  hasDismissedGeminiPrompt,
  setDismissedGeminiPrompt,
  setStoredGeminiKey,
  validateGeminiKey,
} from "@/services/aiService";
import { ApiClientError, checkHealth } from "@/services/api";
import {
  deleteDocument,
  sanitizeDocument,
  uploadDocument,
} from "@/services/documentService";
import {
  createScan,
  getScan,
  getScanFindings,
  getScanReport,
} from "@/services/scanService";
import type {
  DeleteDocumentResponse,
  DocumentResponse,
  FindingItem,
  FindingsQueryParams,
  HealthResponse,
  SanitizeDocumentRequest,
  SanitizeDocumentResponse,
  ScanReportResponse,
  ScanResponse,
  UploadProgressEvent,
  ValidateGeminiKeyResponse,
} from "@/types/api";

export type HealthState = "checking" | "online" | "degraded" | "offline";

interface DataGhostContextValue {
  healthStatus: HealthState;
  healthInfo: HealthResponse | null;
  healthError: string | null;
  refreshHealth: () => Promise<void>;

  geminiApiKey: string | null;
  geminiKeyModel: string | null;
  aiModalOpen: boolean;
  setAiModalOpen: (open: boolean) => void;
  dismissAiModal: () => void;
  saveAndValidateGeminiKey: (key: string) => Promise<ValidateGeminiKeyResponse>;
  clearGeminiKey: () => void;

  documents: DocumentResponse[];
  scans: ScanResponse[];
  findingsByScan: Record<string, FindingItem[]>;
  sanitizedByDoc: Record<string, SanitizeDocumentResponse>;
  reportsByScan: Record<string, ScanReportResponse>;

  uploadAndScanDocument: (
    file: File,
    options?: {
      autoScan?: boolean;
      includeMetadata?: boolean;
      includeHiddenData?: boolean;
      useGemini?: boolean;
      onProgress?: (progress: UploadProgressEvent) => void;
    }
  ) => Promise<{ document: DocumentResponse; scan?: ScanResponse }>;

  triggerScan: (
    documentId: string,
    options?: {
      includeMetadata?: boolean;
      includeHiddenData?: boolean;
      useGemini?: boolean;
    }
  ) => Promise<ScanResponse>;
  fetchScanById: (scanId: string) => Promise<ScanResponse>;
  fetchFindingsForScan: (
    scanId: string,
    params?: FindingsQueryParams
  ) => Promise<FindingItem[]>;
  runSanitization: (
    documentId: string,
    payload?: SanitizeDocumentRequest
  ) => Promise<SanitizeDocumentResponse>;
  removeDocument: (documentId: string) => Promise<DeleteDocumentResponse>;
  fetchReportForScan: (scanId: string) => Promise<ScanReportResponse>;
}

const DataGhostContext = createContext<DataGhostContextValue | undefined>(
  undefined
);

export function DataGhostProvider({ children }: { children: React.ReactNode }) {
  const [healthStatus, setHealthStatus] = useState<HealthState>("checking");
  const [healthInfo, setHealthInfo] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);

  const [geminiApiKey, setGeminiApiKey] = useState<string | null>(() =>
    getStoredGeminiKey()
  );
  const [geminiKeyModel, setGeminiKeyModel] = useState<string | null>(null);
  const [aiModalOpen, setAiModalOpen] = useState<boolean>(false);

  const [documents, setDocuments] = useState<DocumentResponse[]>([]);
  const [scans, setScans] = useState<ScanResponse[]>([]);
  const [findingsByScan, setFindingsByScan] = useState<
    Record<string, FindingItem[]>
  >({});
  const [sanitizedByDoc, setSanitizedByDoc] = useState<
    Record<string, SanitizeDocumentResponse>
  >({});
  const [reportsByScan, setReportsByScan] = useState<
    Record<string, ScanReportResponse>
  >({});

  const refreshHealth = useCallback(async () => {
    setHealthStatus("checking");
    setHealthError(null);
    try {
      const result = await checkHealth();
      setHealthInfo(result);
      setHealthStatus(result.status === "ok" ? "online" : "degraded");

      if (
        result.ai_byok_supported &&
        !result.gemini_configured &&
        !getStoredGeminiKey() &&
        !hasDismissedGeminiPrompt()
      ) {
        setAiModalOpen(true);
      }
    } catch (err) {
      const apiErr =
        err instanceof ApiClientError
          ? err
          : new ApiClientError("Health check failed.");
      setHealthInfo(null);
      setHealthStatus("offline");
      setHealthError(apiErr.message);
    }
  }, []);

  useEffect(() => {
    void refreshHealth();
  }, [refreshHealth]);

  const dismissAiModal = useCallback(() => {
    setDismissedGeminiPrompt(true);
    setAiModalOpen(false);
  }, []);

  const saveAndValidateGeminiKey = useCallback(async (key: string) => {
    const result = await validateGeminiKey(key);
    setStoredGeminiKey(key);
    setGeminiApiKey(key.trim());
    setGeminiKeyModel(result.model);
    setDismissedGeminiPrompt(true);
    return result;
  }, []);

  const clearGeminiKey = useCallback(() => {
    clearStoredGeminiKey();
    setGeminiApiKey(null);
    setGeminiKeyModel(null);
  }, []);

  const upsertScan = useCallback((scan: ScanResponse) => {
    setScans((prev) => {
      const idx = prev.findIndex((s) => s.id === scan.id);
      if (idx === -1) return [scan, ...prev];
      const next = [...prev];
      next[idx] = scan;
      return next;
    });
  }, []);

  const triggerScan = useCallback(
    async (
      documentId: string,
      options?: {
        includeMetadata?: boolean;
        includeHiddenData?: boolean;
        useGemini?: boolean;
      }
    ) => {
      const useGemini = options?.useGemini ?? true;
      const activeKey = useGemini ? geminiApiKey : null;
      const scan = await createScan(
        {
          document_id: documentId,
          include_metadata: options?.includeMetadata ?? true,
          include_hidden_data: options?.includeHiddenData ?? true,
          use_gemini: useGemini,
        },
        activeKey
      );
      upsertScan(scan);
      return scan;
    },
    [geminiApiKey, upsertScan]
  );

  const uploadAndScanDocument = useCallback(
    async (
      file: File,
      options?: {
        autoScan?: boolean;
        includeMetadata?: boolean;
        includeHiddenData?: boolean;
        useGemini?: boolean;
        onProgress?: (progress: UploadProgressEvent) => void;
      }
    ) => {
      const doc = await uploadDocument(file, {
        onProgress: options?.onProgress,
      });
      setDocuments((prev) => [doc, ...prev]);

      if (options?.autoScan === false) {
        return { document: doc };
      }

      const scan = await triggerScan(doc.id, {
        includeMetadata: options?.includeMetadata,
        includeHiddenData: options?.includeHiddenData,
        useGemini: options?.useGemini,
      });
      return { document: doc, scan };
    },
    [triggerScan]
  );

  const fetchScanById = useCallback(
    async (scanId: string) => {
      const scan = await getScan(scanId);
      upsertScan(scan);
      return scan;
    },
    [upsertScan]
  );

  const fetchFindingsForScan = useCallback(
    async (scanId: string, params?: FindingsQueryParams) => {
      const response = await getScanFindings(scanId, params);
      if (!params?.category && !params?.severity) {
        setFindingsByScan((prev) => ({ ...prev, [scanId]: response.findings }));
      }
      return response.findings;
    },
    []
  );

  const runSanitization = useCallback(
    async (documentId: string, payload?: SanitizeDocumentRequest) => {
      const res = await sanitizeDocument(documentId, payload);
      setSanitizedByDoc((prev) => ({ ...prev, [documentId]: res }));
      return res;
    },
    []
  );

  const removeDocument = useCallback(
    async (documentId: string) => {
      const removedScanIds = new Set(
        scans.filter((s) => s.document_id === documentId).map((s) => s.id)
      );

      const res = await deleteDocument(documentId);

      setDocuments((prev) => prev.filter((d) => d.id !== documentId));
      setScans((prev) => prev.filter((s) => s.document_id !== documentId));
      setSanitizedByDoc((prev) => {
        const next = { ...prev };
        delete next[documentId];
        return next;
      });
      setFindingsByScan((prev) => {
        const next: Record<string, FindingItem[]> = {};
        for (const [scanId, items] of Object.entries(prev)) {
          if (!removedScanIds.has(scanId)) next[scanId] = items;
        }
        return next;
      });
      setReportsByScan((prev) => {
        const next: Record<string, ScanReportResponse> = {};
        for (const [scanId, rep] of Object.entries(prev)) {
          if (!removedScanIds.has(scanId)) next[scanId] = rep;
        }
        return next;
      });

      return res;
    },
    [scans]
  );

  const fetchReportForScan = useCallback(async (scanId: string) => {
    const report = await getScanReport(scanId);
    setReportsByScan((prev) => ({ ...prev, [scanId]: report }));
    return report;
  }, []);

  return (
    <DataGhostContext.Provider
      value={{
        healthStatus,
        healthInfo,
        healthError,
        refreshHealth,
        geminiApiKey,
        geminiKeyModel,
        aiModalOpen,
        setAiModalOpen,
        dismissAiModal,
        saveAndValidateGeminiKey,
        clearGeminiKey,
        documents,
        scans,
        findingsByScan,
        sanitizedByDoc,
        reportsByScan,
        uploadAndScanDocument,
        triggerScan,
        fetchScanById,
        fetchFindingsForScan,
        runSanitization,
        removeDocument,
        fetchReportForScan,
      }}
    >
      {children}
    </DataGhostContext.Provider>
  );
}

export function useDataGhost() {
  const ctx = useContext(DataGhostContext);
  if (!ctx) {
    throw new Error("useDataGhost must be used within a DataGhostProvider");
  }
  return ctx;
}
