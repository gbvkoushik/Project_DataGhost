import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "@/App";
import { DataGhostProvider } from "@/context/DataGhostContext";
import * as apiModule from "@/services/api";

describe("Page Navigation & BYOK Modal", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    vi.spyOn(apiModule, "checkHealth").mockResolvedValue({
      status: "ok",
      service: "DataGhost API",
      version: "1.0.0",
      environment: "development",
      database: "connected",
      nlp_engine: "presidio+spacy",
      gemini_configured: false,
      ai_byok_supported: true,
      timestamp: "2026-12-08T14:45:00Z",
    });
  });

  function renderApp(initialPath = "/") {
    return render(
      <DataGhostProvider>
        <MemoryRouter initialEntries={[initialPath]}>
          <AppRoutes />
        </MemoryRouter>
      </DataGhostProvider>
    );
  }

  it("shows Gemini BYOK launch modal on startup and navigates across all DataGhost pages", async () => {
    const user = userEvent.setup();
    renderApp("/");

    expect(
      await screen.findByRole("heading", {
        name: /google gemini ai analysis/i,
      })
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /continue without key/i })
    );

    expect(
      await screen.findByRole("heading", {
        name: /privacy intelligence overview/i,
      })
    ).toBeInTheDocument();

    const nav = screen.getByRole("navigation", { name: /main navigation/i });

    await user.click(
      nav.querySelector('a[href="/upload"]') as HTMLAnchorElement
    );
    expect(
      await screen.findByRole("heading", { name: /upload & scan document/i })
    ).toBeInTheDocument();

    await user.click(
      nav.querySelector('a[href="/scans"]') as HTMLAnchorElement
    );
    expect(
      await screen.findByRole("heading", { name: /scan results/i })
    ).toBeInTheDocument();

    await user.click(
      nav.querySelector('a[href="/findings"]') as HTMLAnchorElement
    );
    expect(
      await screen.findByRole("heading", { name: /sensitive data findings/i })
    ).toBeInTheDocument();

    await user.click(
      nav.querySelector('a[href="/sanitization"]') as HTMLAnchorElement
    );
    expect(
      await screen.findByRole("heading", {
        name: /document sanitization & privacy cleanup/i,
      })
    ).toBeInTheDocument();

    await user.click(
      nav.querySelector('a[href="/reports"]') as HTMLAnchorElement
    );
    expect(
      await screen.findByRole("heading", {
        name: /privacy intelligence reports/i,
      })
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/API:\s*Healthy/i)).toBeInTheDocument();
    });
  });
});
