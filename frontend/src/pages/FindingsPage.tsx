import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertTriangle, Search } from "lucide-react";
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
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import {
  CategoryBadge,
  SeverityBadge,
} from "@/components/shared/StatusBadges";
import { useDataGhost } from "@/context/DataGhostContext";
import { ApiClientError } from "@/services/api";
import type {
  FindingCategory,
  FindingItem,
  SeverityLevel,
} from "@/types/api";

export function FindingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { scans, findingsByScan, fetchFindingsForScan } = useDataGhost();

  const initialScanId = searchParams.get("scanId") || scans[0]?.id || "";
  const [selectedScanId, setSelectedScanId] = useState(initialScanId);
  const [manualScanId, setManualScanId] = useState(initialScanId);
  const [findings, setFindings] = useState<FindingItem[]>(
    initialScanId ? findingsByScan[initialScanId] ?? [] : []
  );

  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [severityFilter, setSeverityFilter] = useState<string>("all");
  const [query, setQuery] = useState("");

  const [isLoading, setIsLoading] = useState(false);
  const [apiError, setApiError] = useState<ApiClientError | null>(null);

  const loadFindings = useCallback(
    async (scanId: string, category: string, severity: string) => {
      if (!scanId.trim()) return;
      setIsLoading(true);
      setApiError(null);
      try {
        const items = await fetchFindingsForScan(scanId, {
          category:
            category !== "all" ? (category as FindingCategory) : undefined,
          severity:
            severity !== "all" ? (severity as SeverityLevel) : undefined,
        });
        setFindings(items);
      } catch (err) {
        setApiError(
          err instanceof ApiClientError
            ? err
            : new ApiClientError("Failed to fetch findings.")
        );
        setFindings(findingsByScan[scanId] ?? []);
      } finally {
        setIsLoading(false);
      }
    },
    [fetchFindingsForScan, findingsByScan]
  );

  useEffect(() => {
    if (selectedScanId) {
      void loadFindings(selectedScanId, categoryFilter, severityFilter);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedScanId, categoryFilter, severityFilter]);

  const filteredFindings = useMemo(() => {
    if (!query.trim()) return findings;
    const q = query.toLowerCase();
    return findings.filter(
      (item) =>
        item.entity_type.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        item.masked_value.toLowerCase().includes(q) ||
        item.context_excerpt.toLowerCase().includes(q) ||
        item.remediation.toLowerCase().includes(q)
    );
  }, [findings, query]);

  const handleScanSelect = (scanId: string) => {
    setSelectedScanId(scanId);
    setManualScanId(scanId);
    setSearchParams({ scanId });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sensitive Data Findings"
        description="Interactive findings table backed by GET /api/v1/scans/{scan_id}/findings with category and severity filters."
        actions={
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (manualScanId.trim()) handleScanSelect(manualScanId.trim());
            }}
            className="flex gap-2"
          >
            <Input
              value={manualScanId}
              onChange={(e) => setManualScanId(e.target.value)}
              placeholder="Fetch findings by scan UUID..."
              aria-label="Fetch findings by scan ID"
              className="w-56"
            />
            <Button type="submit" variant="outline">
              Load
            </Button>
          </form>
        }
      />

      {apiError ? (
        <ErrorBanner
          title="Unable to Load Findings"
          message={apiError.message}
          errorCode={apiError.errorCode}
          details={apiError.details}
          onRetry={
            selectedScanId
              ? () =>
                  void loadFindings(
                    selectedScanId,
                    categoryFilter,
                    severityFilter
                  )
              : undefined
          }
        />
      ) : null}

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <CardTitle>Findings Explorer</CardTitle>
              <CardDescription>
                {selectedScanId
                  ? `Showing ${filteredFindings.length} findings for scan ${selectedScanId}`
                  : "Select a scan or enter a Scan UUID to inspect findings."}
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {scans.length > 0 ? (
                <Select value={selectedScanId} onValueChange={handleScanSelect}>
                  <SelectTrigger className="w-52" aria-label="Select scan">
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

              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="w-40" aria-label="Filter by category">
                  <SelectValue placeholder="Category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  <SelectItem value="pii">PII</SelectItem>
                  <SelectItem value="secret">Secret</SelectItem>
                  <SelectItem value="metadata">Metadata</SelectItem>
                  <SelectItem value="hidden_data">Hidden Data</SelectItem>
                </SelectContent>
              </Select>

              <Select value={severityFilter} onValueChange={setSeverityFilter}>
                <SelectTrigger className="w-36" aria-label="Filter by severity">
                  <SelectValue placeholder="Severity" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Severities</SelectItem>
                  <SelectItem value="critical">Critical</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="low">Low</SelectItem>
                </SelectContent>
              </Select>

              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search entities..."
                  className="w-44 pl-8"
                  aria-label="Search findings"
                />
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <LoadingState label="Fetching scan findings..." />
          ) : !selectedScanId ? (
            <EmptyState
              icon={AlertTriangle}
              title="No scan selected"
              description="Upload and scan a document first, or enter an existing Scan UUID above."
              action={
                <Button asChild>
                  <Link to="/upload">Upload Document</Link>
                </Button>
              }
            />
          ) : filteredFindings.length === 0 ? (
            <EmptyState
              icon={AlertTriangle}
              title="No matching findings"
              description="No findings matched the selected category, severity, or search filter."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Entity</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Severity</TableHead>
                  <TableHead>Confidence</TableHead>
                  <TableHead>Location</TableHead>
                  <TableHead>Masked Value</TableHead>
                  <TableHead>Context & Remediation</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredFindings.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium">
                      {item.entity_type}
                    </TableCell>
                    <TableCell>
                      <CategoryBadge category={item.category} />
                    </TableCell>
                    <TableCell>
                      <SeverityBadge severity={item.severity} />
                    </TableCell>
                    <TableCell className="tabular-nums text-muted-foreground">
                      {Math.round(item.confidence * 100)}%
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {item.location}
                    </TableCell>
                    <TableCell>
                      <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
                        {item.masked_value}
                      </code>
                    </TableCell>
                    <TableCell className="max-w-xs space-y-1 text-xs">
                      {item.context_excerpt ? (
                        <p className="text-foreground/80">
                          {item.context_excerpt}
                        </p>
                      ) : null}
                      <p className="text-muted-foreground">
                        {item.remediation}
                      </p>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
