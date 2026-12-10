import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "@/App";
import { DataGhostProvider } from "@/context/DataGhostContext";
import * as apiModule from "@/services/api";

describe("Page Navigation & BYOK Modal", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    try {
      window.localStorage.clear();
    } catch {
      // Ignore storage errors
    }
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

  afterEach(() => {
    vi.useRealTimers();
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

  it("shows Report Issue popup once per server boot_id and opens Gemini modal 5s after closing it", async () => {
    const checkHealthSpy = vi
      .spyOn(apiModule, "checkHealth")
      .mockResolvedValue({
        status: "ok",
        service: "DataGhost API",
        version: "1.0.0",
        environment: "development",
        database: "connected",
        nlp_engine: "presidio+spacy",
        gemini_configured: false,
        ai_byok_supported: true,
        boot_id: "server-boot-1",
        timestamp: "2026-12-10T14:30:00Z",
      });

    const firstRender = renderApp("/");

    expect(
      await screen.findByRole("heading", {
        name: /feedback & issue reporting/i,
      })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: /google gemini ai analysis/i })
    ).not.toBeInTheDocument();

    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: /got it, continue/i })
      );
    });

    expect(
      screen.queryByRole("heading", { name: /feedback & issue reporting/i })
    ).not.toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(4900);
    });
    expect(
      screen.queryByRole("heading", { name: /google gemini ai analysis/i })
    ).not.toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(150);
    });
    expect(
      screen.getByRole("heading", { name: /google gemini ai analysis/i })
    ).toBeInTheDocument();

    vi.useRealTimers();
    firstRender.unmount();

    // Refresh with same boot_id: notice popup should NOT open again
    const secondRender = renderApp("/");
    expect(
      await screen.findByRole("heading", { name: /google gemini ai analysis/i })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: /feedback & issue reporting/i })
    ).not.toBeInTheDocument();
    secondRender.unmount();

    // Server restarts with new boot_id: notice popup SHOULD open once again
    checkHealthSpy.mockResolvedValueOnce({
      status: "ok",
      service: "DataGhost API",
      version: "1.0.0",
      environment: "development",
      database: "connected",
      nlp_engine: "presidio+spacy",
      gemini_configured: false,
      ai_byok_supported: true,
      boot_id: "server-boot-2",
      timestamp: "2026-12-10T14:35:00Z",
    });
    renderApp("/");
    expect(
      await screen.findByRole("heading", {
        name: /feedback & issue reporting/i,
      })
    ).toBeInTheDocument();
  });
});
