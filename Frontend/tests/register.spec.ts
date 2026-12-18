import { test, expect } from "@playwright/test";

test("Registration page loads correctly", async ({ page }) => {
  await page.goto("/register");

  await expect(page.locator("form")).toBeVisible();
  await expect(
    page.getByRole("button", { name: /create account/i })
  ).toBeVisible();
});

test("Registration prevents empty form submission", async ({ page }) => {
  await page.goto("/register");

  await page.locator('form button[type="submit"]').click();
  await expect(page).toHaveURL(/\/register$/);
});

test("Registration rejects invalid email via HTML5 validation", async ({
  page,
}) => {
  await page.goto("/register");

  const email = page.getByRole("textbox", { name: /email/i });
  await email.fill("invalid-email");
  await expect(email).toHaveJSProperty("validity.typeMismatch", true);
});

test("Registration rejects mismatched passwords before calling API", async ({
  page,
}) => {
  let apiCalled = false;
  await page.route("**/api/auth/register", async (route) => {
    apiCalled = true;
    await route.abort();
  });

  await page.goto("/register");
  await page.getByRole("textbox", { name: /full name/i }).fill("Test User");
  await page.getByRole("textbox", { name: /email/i }).fill("test@example.com");
  await page.getByLabel(/^password$/i).fill("Test@12345");
  await page.getByLabel(/confirm password/i).fill("Different@123");
  await page.locator('input[name="terms"]').check();
  await page.locator('form button[type="submit"]').click();

  await expect(page.getByRole("alert")).toContainText(/passwords do not match/i);
  expect(apiCalled).toBe(false);
});

test("Registration requires Terms and Conditions acceptance", async ({
  page,
}) => {
  await page.goto("/register");

  const termsCheckbox = page.getByRole("checkbox");
  await expect(termsCheckbox).toBeVisible();
  await expect(termsCheckbox).not.toBeChecked();
  await expect(termsCheckbox).toHaveJSProperty("validity.valueMissing", true);
});

test("Registration rejects duplicate email from server", async ({ page }) => {
  await page.route("**/api/auth/register", async (route) => {
    await route.fulfill({
      status: 409,
      contentType: "application/json",
      body: JSON.stringify({
        success: false,
        message: "Email already registered",
      }),
    });
  });

  await page.goto("/register");
  await page.getByRole("textbox", { name: /full name/i }).fill("Test User");
  await page.getByRole("textbox", { name: /email/i }).fill("existing@example.com");
  await page.getByLabel(/^password$/i).fill("Test@12345");
  await page.getByLabel(/confirm password/i).fill("Test@12345");
  await page.getByRole("checkbox").check();
  await page.locator('form button[type="submit"]').click();

  await expect(page.getByRole("alert")).toContainText(/email already registered/i);
  await expect(page).toHaveURL(/\/register$/);
});

test("Successful registration redirects to Login without persisting password", async ({
  page,
}) => {
  await page.route("**/api/auth/register", async (route) => {
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        message: "User registered successfully",
      }),
    });
  });

  await page.goto("/register");
  await page.getByRole("textbox", { name: /full name/i }).fill("Playwright User");
  await page.getByRole("textbox", { name: /email/i }).fill("new-user@example.com");
  await page.getByLabel(/^password$/i).fill("Test@12345");
  await page.getByLabel(/confirm password/i).fill("Test@12345");
  await page.getByRole("checkbox").check();
  await page.locator('form button[type="submit"]').click();

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("status")).toContainText(/registration successful/i);

  const storedValues = await page.evaluate(() =>
    Object.values(localStorage).join(" ")
  );
  expect(storedValues).not.toContain("Test@12345");
});

test("Registration button disables while request is in flight and handles 500 error", async ({
  page,
}) => {
  await page.route("**/api/auth/register", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 400));
    await route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({
        success: false,
        message: "Internal server error",
      }),
    });
  });

  await page.goto("/register");
  await page.getByRole("textbox", { name: /full name/i }).fill("Test User");
  await page.getByRole("textbox", { name: /email/i }).fill("server-error@example.com");
  await page.getByLabel(/^password$/i).fill("Test@12345");
  await page.getByLabel(/confirm password/i).fill("Test@12345");
  await page.getByRole("checkbox").check();

  const submitButton = page.locator('form button[type="submit"]');
  await submitButton.click();
  await expect(submitButton).toBeDisabled();
  await expect(page.getByRole("alert")).toContainText(/internal server error/i);
});
