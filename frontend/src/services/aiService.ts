import {
  apiClient,
  ApiClientError,
  assertNonEmptyResponse,
} from "@/services/api";
import type { ValidateGeminiKeyResponse } from "@/types/api";

const GEMINI_KEY_STORAGE = "dataghost_gemini_api_key";
const GEMINI_PROMPT_DISMISSED_STORAGE = "dataghost_gemini_prompt_dismissed";

export function getStoredGeminiKey(): string | null {
  try {
    const val = window.sessionStorage.getItem(GEMINI_KEY_STORAGE);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

export function setStoredGeminiKey(apiKey: string): void {
  try {
    window.sessionStorage.setItem(GEMINI_KEY_STORAGE, apiKey.trim());
  } catch {
    // Ignore sessionStorage errors in restricted contexts
  }
}

export function clearStoredGeminiKey(): void {
  try {
    window.sessionStorage.removeItem(GEMINI_KEY_STORAGE);
  } catch {
    // Ignore sessionStorage errors
  }
}

export function hasDismissedGeminiPrompt(): boolean {
  try {
    return (
      window.sessionStorage.getItem(GEMINI_PROMPT_DISMISSED_STORAGE) === "true"
    );
  } catch {
    return false;
  }
}

export function setDismissedGeminiPrompt(dismissed: boolean): void {
  try {
    if (dismissed) {
      window.sessionStorage.setItem(GEMINI_PROMPT_DISMISSED_STORAGE, "true");
    } else {
      window.sessionStorage.removeItem(GEMINI_PROMPT_DISMISSED_STORAGE);
    }
  } catch {
    // Ignore sessionStorage errors
  }
}

export async function validateGeminiKey(
  apiKey: string
): Promise<ValidateGeminiKeyResponse> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    throw new ApiClientError("Please enter a Google Gemini API key.", {
      status: 400,
      errorCode: "CLIENT_VALIDATION_ERROR",
    });
  }

  const response = await apiClient.post<ValidateGeminiKeyResponse>(
    "/api/v1/ai/validate-key",
    { api_key: trimmed },
    {
      headers: {
        "X-Gemini-Api-Key": trimmed,
      },
    }
  );

  return assertNonEmptyResponse(response.data, "Gemini API key validation");
}
