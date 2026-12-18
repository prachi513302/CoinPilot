import { test, expect } from "@playwright/test";

test("Forgot Password page loads correctly", async ({ page }) => {
  await page.goto("/forgot-password");

  await expect(page.locator("form")).toBeVisible();
  await expect(page.getByRole("button", { name: /send otp/i })).toBeVisible();
});

test("Forgot Password rejects empty and invalid email", async ({ page }) => {
  await page.goto("/forgot-password");

  await page.locator('form button[type="submit"]').click();
  await expect(page).toHaveURL(/\/forgot-password$/);

  const emailInput = page.getByRole("textbox", { name: /email/i });
  await emailInput.fill("invalid-email");
  await expect(emailInput).toHaveJSProperty("validity.typeMismatch", true);
});

test("Forgot Password completes 3-step OTP and password reset flow", async ({
  page,
}) => {
  await page.route("**/api/auth/forgot-password", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        message: "If the account exists, an OTP will be sent to your email.",
      }),
    });
  });

  await page.route("**/api/auth/verify-reset-otp", async (route) => {
    const body = route.request().postDataJSON() as { otp?: string };
    if (body.otp === "000000") {
      await route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({ success: false, message: "OTP has expired." }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        message: "OTP verified successfully",
        resetToken: "mock-reset-token-123",
      }),
    });
  });

  await page.route("**/api/auth/reset-password", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        message: "Password reset successfully. Please login.",
      }),
    });
  });

  await page.goto("/forgot-password");
  await page.getByRole("textbox", { name: /email/i }).fill("user@example.com");
  await page.getByRole("button", { name: /send otp/i }).click();

  const otpInput = page.getByRole("textbox", { name: /verification code/i });
  await expect(otpInput).toBeVisible();

  // Expired / wrong OTP shows error
  await otpInput.fill("000000");
  await page.getByRole("button", { name: /verify otp/i }).click();
  await expect(page.getByRole("alert")).toContainText(/otp has expired/i);

  // Valid OTP advances to password reset step
  await otpInput.fill("123456");
  await page.getByRole("button", { name: /verify otp/i }).click();

  await expect(page.getByLabel(/^new password$/i)).toBeVisible();
  await page.getByLabel(/^new password$/i).fill("NewSecure@123");
  await page.getByLabel(/confirm new password/i).fill("NewSecure@123");
  await page.getByRole("button", { name: /reset password/i }).click();

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("status")).toContainText(/password reset successfully/i);
});
