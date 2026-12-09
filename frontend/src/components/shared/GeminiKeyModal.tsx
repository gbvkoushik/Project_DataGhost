import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDataGhost } from "@/context/DataGhostContext";
import { ApiClientError } from "@/services/api";

export function GeminiKeyModal() {
  const {
    aiModalOpen,
    setAiModalOpen,
    dismissAiModal,
    geminiApiKey,
    geminiKeyModel,
    healthInfo,
    saveAndValidateGeminiKey,
    clearGeminiKey,
  } = useDataGhost();

  const [inputKey, setInputKey] = useState(geminiApiKey ?? "");
  const [showKey, setShowKey] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (aiModalOpen) {
      setInputKey(geminiApiKey ?? "");
      setErrorMessage(null);
      setSuccessMessage(null);
    }
  }, [aiModalOpen, geminiApiKey]);

  const handleValidateAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsValidating(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await saveAndValidateGeminiKey(inputKey);
      setSuccessMessage(res.message);
    } catch (err) {
      const normalized =
        err instanceof ApiClientError
          ? err
          : new ApiClientError("Gemini API key validation failed.");
      setErrorMessage(normalized.message);
    } finally {
      setIsValidating(false);
    }
  };

  const handleClear = () => {
    clearGeminiKey();
    setInputKey("");
    setErrorMessage(null);
    setSuccessMessage("Gemini API key cleared from this browser session.");
  };

  return (
    <Dialog.Root
      open={aiModalOpen}
      onOpenChange={(open) => {
        if (!open) dismissAiModal();
        else setAiModalOpen(true);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs" />
        <Dialog.Content
          aria-describedby="gemini-byok-description"
          className="fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-xl border bg-card p-6 text-card-foreground shadow-2xl focus:outline-none"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <Dialog.Title className="text-lg font-semibold leading-tight">
                  Google Gemini AI Analysis (Optional BYOK)
                </Dialog.Title>
                <p className="text-xs text-muted-foreground">
                  Bring Your Own Key • Stored only in browser sessionStorage
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={dismissAiModal}
              aria-label="Close AI settings modal"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          <div
            id="gemini-byok-description"
            className="mt-4 space-y-3 text-sm text-muted-foreground"
          >
            <p>
              Enter your own Google Gemini API key to enable contextual & visual
              AI privacy reasoning during scans. Your key is sent only via the{" "}
              <code>X-Gemini-Api-Key</code> header and is never stored on the
              server.
            </p>

            <Alert variant="default" className="bg-muted/40">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <AlertTitle className="text-xs font-semibold">
                Works offline without a Gemini key
              </AlertTitle>
              <AlertDescription className="text-xs">
                Presidio + spaCy PII detection, regex secret scanning, EXIF &
                document metadata extraction, hidden artifact inspection,
                sanitization, and reporting all work without any AI key.
              </AlertDescription>
            </Alert>
          </div>

          <form onSubmit={handleValidateAndSave} className="mt-5 space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="gemini-api-key-input"
                  className="text-sm font-medium text-foreground"
                >
                  Gemini API Key
                </label>
                {geminiApiKey ? (
                  <Badge variant="success">
                    BYOK Active{geminiKeyModel ? ` (${geminiKeyModel})` : ""}
                  </Badge>
                ) : healthInfo?.gemini_configured ? (
                  <Badge variant="info">Server Key Configured</Badge>
                ) : (
                  <Badge variant="secondary">Not Configured</Badge>
                )}
              </div>

              <div className="relative flex items-center">
                <KeyRound className="pointer-events-none absolute left-3 h-4 w-4 text-muted-foreground" />
                <Input
                  id="gemini-api-key-input"
                  type={showKey ? "text" : "password"}
                  value={inputKey}
                  onChange={(e) => setInputKey(e.target.value)}
                  placeholder="AIza..."
                  className="pl-9 pr-10"
                  autoComplete="off"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((prev) => !prev)}
                  className="absolute right-3 text-muted-foreground hover:text-foreground"
                  aria-label={showKey ? "Hide API key" : "Show API key"}
                >
                  {showKey ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {errorMessage ? (
              <Alert variant="destructive">
                <AlertDescription>{errorMessage}</AlertDescription>
              </Alert>
            ) : null}

            {successMessage ? (
              <Alert variant="success">
                <CheckCircle2 className="h-4 w-4" />
                <AlertDescription>{successMessage}</AlertDescription>
              </Alert>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleClear}
                disabled={isValidating || (!geminiApiKey && !inputKey)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear Key
              </Button>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={dismissAiModal}
                >
                  Continue Without Key
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isValidating || !inputKey.trim()}
                >
                  {isValidating ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Validating...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      Test & Save Key
                    </>
                  )}
                </Button>
              </div>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
