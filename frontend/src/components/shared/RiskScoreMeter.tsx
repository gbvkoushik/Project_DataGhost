import { Progress } from "@/components/ui/progress";
import { RiskLevelBadge } from "@/components/shared/StatusBadges";
import type { RiskLevel } from "@/types/api";
import { cn } from "@/lib/utils";

interface RiskScoreMeterProps {
  score: number;
  level: RiskLevel;
  compact?: boolean;
}

export function RiskScoreMeter({
  score,
  level,
  compact = false,
}: RiskScoreMeterProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));

  const barColor =
    clamped >= 80
      ? "bg-rose-600"
      : clamped >= 60
        ? "bg-orange-500"
        : clamped >= 35
          ? "bg-amber-500"
          : clamped > 0
            ? "bg-sky-500"
            : "bg-emerald-500";

  const riskGuidance =
    level === "critical"
      ? "Critical exposure detected — do not share this file without sanitizing."
      : level === "high"
        ? "High leakage exposure — redact sensitive entries and metadata before sharing."
        : level === "medium"
          ? "Moderate exposure — review detected entities and hidden properties."
          : "Minimal leakage risk detected across scanned layers.";

  if (compact) {
    return (
      <div className="flex items-center gap-2.5">
        <span className="w-11 text-sm font-semibold tabular-nums">
          {clamped}/100
        </span>
        <Progress
          value={clamped}
          className="h-2 w-20"
          indicatorClassName={barColor}
        />
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-1.5">
          <span className="text-3xl font-extrabold tracking-tight tabular-nums">
            {clamped}
          </span>
          <span className="text-sm font-medium text-muted-foreground">/ 100</span>
        </div>
        <RiskLevelBadge level={level} />
      </div>
      <Progress
        value={clamped}
        className={cn("h-3")}
        indicatorClassName={barColor}
      />
      <p className="text-xs leading-relaxed text-muted-foreground">
        {riskGuidance}
      </p>
    </div>
  );
}
