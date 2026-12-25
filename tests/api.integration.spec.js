const { test, expect } = require("@playwright/test");

const URL = process.env.BOOKCATALOG_SUPABASE_URL || "https://dccfea8cce9a66623a34f0903b826ac4.supa.tatnet.cloud";
const KEY = process.env.BOOKCATALOG_SUPABASE_KEY || "sb_publishable_U47cmN0l4YJiGEAUScWKs7nAZza9";

test.describe("Интеграция с TatNet Supabase и публичным каталогом", () => {
  test("публичный доступ позволяет читать пять таблиц", async ({ request }) => {
    for (const table of ["books", "authors", "genres", "publishers", "bindings"]) {
      const response = await request.get(`${URL}/rest/v1/${table}?select=*&limit=2`, {
        headers: { apikey: KEY, Authorization: `Bearer ${KEY}` }
      });
      expect(response.status(), table).toBe(200);
      expect(await response.json()).toEqual(expect.any(Array));
    }
  });

  test("анонимный клиент не может создавать записи", async ({ request }) => {
    const response = await request.post(`${URL}/rest/v1/authors`, {
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json", Prefer: "return=representation" },
      data: { name: "CI test author — must not be created" }
    });
    expect([401, 403]).toContain(response.status());
  });

  test("страница подключает клиент Supabase и форму входа", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "База данных библиотеки" })).toBeVisible();
    await page.getByRole("button", { name: "Войти" }).click();
    await expect(page.getByLabel("Логин")).toBeVisible();
    await expect(page.getByLabel("Пароль")).toBeVisible();
  });
});
