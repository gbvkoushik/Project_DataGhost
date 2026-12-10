import { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  tone?: "default" | "danger" | "warning" | "success" | "info";
}

const toneClasses: Record<NonNullable<StatCardProps["tone"]>, string> = {
  default: "bg-primary/12 text-primary ring-1 ring-primary/20",
  danger: "bg-rose-500/12 text-rose-500 ring-1 ring-rose-500/20",
  warning: "bg-amber-500/12 text-amber-500 ring-1 ring-amber-500/20",
  success: "bg-emerald-500/12 text-emerald-500 ring-1 ring-emerald-500/20",
  info: "bg-sky-500/12 text-sky-500 ring-1 ring-sky-500/20",
};

const accentLineClasses: Record<NonNullable<StatCardProps["tone"]>, string> = {
  default: "from-primary/60 via-primary/20 to-transparent",
  danger: "from-rose-500/70 via-rose-500/20 to-transparent",
  warning: "from-amber-500/70 via-amber-500/20 to-transparent",
  success: "from-emerald-500/70 via-emerald-500/20 to-transparent",
  info: "from-sky-500/70 via-sky-500/20 to-transparent",
};

export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = "default",
}: StatCardProps) {
  return (
    <Card className="relative overflow-hidden transition-all hover:border-primary/30 hover:shadow-md">
      <div
        className={cn(
          "h-0.5 w-full bg-gradient-to-r",
          accentLineClasses[tone]
        )}
      />
      <CardContent className="flex items-start justify-between p-5">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {title}
          </p>
          <p className="text-2xl font-bold tracking-tight tabular-nums">
            {value}
          </p>
          {subtitle ? (
            <p className="text-xs text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
        <div className={cn("rounded-xl p-2.5", toneClasses[tone])}>
          <Icon className="h-5 w-5" />
        </div>
      </CardContent>
    </Card>
  );
}
