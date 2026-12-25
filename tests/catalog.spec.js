const { test, expect } = require("@playwright/test");

test.beforeEach(async ({ page }) => {
  await page.route("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2", route =>
    route.fulfill({ contentType: "application/javascript", body: `
      window.supabase = { createClient: () => ({
        from: (table) => ({
          select: () => ({ order: async () => ({ data: [], error: null }), eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
          insert: async () => ({ data: null, error: null }),
          update: () => ({ eq: async () => ({ data: null, error: null }) }),
          delete: () => ({ eq: async () => ({ data: null, error: null }) })
        }),
        auth: {
          signInWithPassword: async ({ email, password }) => email === "0@book.catalog" && password === "test-editor-password"
            ? { data: { session: { user: { app_metadata: { role: "editor" } } } }, error: null }
            : { data: { session: null }, error: { message: "Invalid login" } },
          signOut: async () => ({ error: null }),
          getSession: async () => ({ data: { session: null } }),
          onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } })
        }
      }) };
    ` })
  );
});

test("загружает страницу каталога и открывает форму входа", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "База данных библиотеки" })).toBeVisible();
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page.getByLabel("Логин")).toBeVisible();
  await expect(page.getByLabel("Пароль")).toBeVisible();
});

test("отклоняет неверные учётные данные", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Войти" }).click();
  await page.getByLabel("Логин").fill("wrong");
  await page.getByLabel("Пароль").fill("wrong");
  await page.getByRole("button", { name: "Войти" }).last().click();
  await expect(page.locator("#login-error")).toBeVisible();
});

test("не показывает управление без роли редактора", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Изменить" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Удалить" })).toHaveCount(0);
});
