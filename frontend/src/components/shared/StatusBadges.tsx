import { Badge } from "@/components/ui/badge";
import type {
  FindingCategory,
  RiskLevel,
  ScanStatus,
  SeverityLevel,
} from "@/types/api";

export function SeverityBadge({ severity }: { severity: SeverityLevel }) {
  const config: Record<
    SeverityLevel,
    { label: string; variant: "danger" | "orange" | "warning" | "info" }
  > = {
    critical: { label: "Critical", variant: "danger" },
    high: { label: "High", variant: "orange" },
    medium: { label: "Medium", variant: "warning" },
    low: { label: "Low", variant: "info" },
  };
  const { label, variant } = config[severity] ?? config.medium;
  return <Badge variant={variant}>{label}</Badge>;
}

export function RiskLevelBadge({ level }: { level: RiskLevel }) {
  const config: Record<
    RiskLevel,
    { label: string; variant: "danger" | "orange" | "warning" | "info" }
  > = {
    critical: { label: "Critical Risk", variant: "danger" },
    high: { label: "High Risk", variant: "orange" },
    medium: { label: "Medium Risk", variant: "warning" },
    low: { label: "Low Risk", variant: "info" },
  };
  const { label, variant } = config[level] ?? config.medium;
  return <Badge variant={variant}>{label}</Badge>;
}

export function ScanStatusBadge({ status }: { status: ScanStatus }) {
  const config: Record<
    ScanStatus,
    { label: string; variant: "success" | "info" | "warning" | "danger" | "secondary" }
  > = {
    completed: { label: "Completed", variant: "success" },
    processing: { label: "Processing", variant: "info" },
    pending: { label: "Pending", variant: "secondary" },
    failed: { label: "Failed", variant: "danger" },
  };
  const { label, variant } = config[status] ?? config.pending;
  return <Badge variant={variant}>{label}</Badge>;
}

export function CategoryBadge({ category }: { category: FindingCategory }) {
  const labels: Record<FindingCategory, string> = {
    pii: "PII",
    secret: "Secret",
    metadata: "Metadata",
    hidden_data: "Hidden Data",
  };
  return <Badge variant="outline">{labels[category] ?? category}</Badge>;
}
