import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axios from "axios";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("@react-oauth/google", () => ({
  GoogleOAuthProvider: ({ children }: { children: unknown }) => children,
  GoogleLogin: ({
    onSuccess,
  }: {
    onSuccess?: (response: { credential?: string }) => void;
  }) => (
    <button
      type="button"
      onClick={() => onSuccess?.({ credential: "google-id-token" })}
    >
      Continue with Google
    </button>
  ),
}));

import { AppRoutes } from "../App";

describe("LoginPage Terms checkbox validation", () => {
  it("allows Google sign-in without checking the Terms of Service checkbox", async () => {
    const user = userEvent.setup();
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input) => {
        const url = String(input);
        if (url.endsWith("/api/auth/google")) {
          return new Response(
            JSON.stringify({
              success: true,
              message: "Google login successful",
              token: "google-jwt-123",
              user: {
                id: "u-google",
                fullName: "Google User",
                email: "googleuser@gmail.com",
                role: "user",
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(JSON.stringify({ success: false }), { status: 404 });
      });

    vi.spyOn(axios.Axios.prototype, "request").mockResolvedValue({
      data: {
        success: true,
        data: {
          symbol: "BTCUSDT",
          lastPrice: "92000",
          priceChange: "1200",
          priceChangePercent: "1.32",
          weightedAvgPrice: "91000",
          highPrice: "93000",
          lowPrice: "90000",
          volume: "10000",
          quoteVolume: "920000000",
        },
      },
    });

    render(
      <MemoryRouter initialEntries={["/login"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    const termsCheckbox = screen.getByRole("checkbox", {
      name: /terms of service/i,
    });
    expect(termsCheckbox).not.toBeChecked();

    await user.click(
      screen.getByRole("button", { name: /continue with google/i })
    );

    await waitFor(() => {
      expect(localStorage.getItem("token")).toBe("google-jwt-123");
    });
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringMatching(/\/auth\/google$/),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ credential: "google-id-token" }),
      })
    );
    expect(
      screen.queryByText(/please agree to the coinpilot terms of service/i)
    ).not.toBeInTheDocument();
  });

  it("requires Terms of Service checkbox when signing in with email and password", async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    render(
      <MemoryRouter initialEntries={["/login"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText(/email address/i), "mahi@gmail.com");
    await user.type(
      screen.getByPlaceholderText(/enter your password/i),
      "Password123!"
    );
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(localStorage.getItem("token")).toBeNull();
  });
});
