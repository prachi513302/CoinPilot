import type { Page } from "@playwright/test";

export const E2E_API_URL =
  process.env.E2E_API_URL || "http://localhost:5000/api";

export const TEST_USER = {
  id: "e2e-user-1",
  fullName: "CoinPilot E2E User",
  email: "e2e-user@coinpilot.io",
  role: "user" as const,
};

export const TEST_TOKEN = "e2e-mock-jwt-token";

/**
 * Seeds localStorage with an authenticated test user before page scripts run.
 */
export async function seedAuthenticatedSession(page: Page): Promise<void> {
  await page.addInitScript(
    ({ token, user }) => {
      localStorage.setItem("token", token);
      localStorage.setItem("user", JSON.stringify(user));
    },
    { token: TEST_TOKEN, user: TEST_USER }
  );
}

/**
 * Blocks Socket.IO polling/websocket requests during deterministic mocked UI tests
 * so offline backend runs stay fast and free of connection-refused noise.
 */
export async function mockSocketIoIdle(page: Page): Promise<void> {
  await page.route("**/socket.io/**", async (route) => {
    await route.abort();
  });
}
