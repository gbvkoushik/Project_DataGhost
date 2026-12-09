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

  if (compact) {
    return (
      <div className="flex items-center gap-2.5">
        <span className="w-10 text-sm font-semibold tabular-nums">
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
          <span className="text-3xl font-bold tabular-nums">{clamped}</span>
          <span className="text-sm text-muted-foreground">/ 100</span>
        </div>
        <RiskLevelBadge level={level} />
      </div>
      <Progress
        value={clamped}
        className={cn("h-3")}
        indicatorClassName={barColor}
      />
      <p className="text-xs text-muted-foreground">
        Composite privacy leakage risk calculated across detected PII,
        credentials, and hidden metadata.
      </p>
    </div>
  );
}
