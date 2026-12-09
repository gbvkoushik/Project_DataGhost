import { AlertTriangle, RefreshCw } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface ErrorBannerProps {
  title?: string;
  message: string;
  errorCode?: string;
  details?: Record<string, unknown> | unknown;
  onRetry?: () => void;
}

export function ErrorBanner({
  title = "Request Failed",
  message,
  errorCode,
  details,
  onRetry,
}: ErrorBannerProps) {
  const detailEntries =
    details && typeof details === "object" && !Array.isArray(details)
      ? Object.entries(details as Record<string, unknown>).filter(
          ([, v]) => v !== undefined && v !== null
        )
      : [];

  return (
    <Alert variant="destructive" className="my-2">
      <AlertTriangle className="h-4 w-4" />
      <AlertTitle className="flex flex-wrap items-center gap-2">
        <span>{title}</span>
        {errorCode ? (
          <Badge variant="outline" className="border-destructive/40 text-[10px]">
            {errorCode}
          </Badge>
        ) : null}
      </AlertTitle>
      <AlertDescription className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <p>{message}</p>
          {detailEntries.length > 0 ? (
            <p className="text-xs opacity-90">
              {detailEntries
                .map(([key, val]) => `${key}: ${JSON.stringify(val)}`)
                .join(" • ")}
            </p>
          ) : null}
        </div>
        {onRetry ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRetry}
            className="border-destructive/40 bg-background text-foreground hover:bg-destructive/10"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </Button>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}
