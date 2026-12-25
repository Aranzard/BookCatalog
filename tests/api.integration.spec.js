const { test, expect } = require("@playwright/test");

const API = process.env.BOOKCATALOG_API_URL || "https://dccfea8cce9a66623a34f0903b826ac4.supa.tatnet.cloud/functions/v1/bookcatalog";
const SITE_ORIGIN = "https://aranzard.github.io";

test.describe("Интеграция с TatNet Supabase Edge Function", () => {
  test("GET /catalog возвращает пять таблиц и книги", async ({ request }) => {
    const response = await request.get(`${API}/catalog`, { headers: { Origin: SITE_ORIGIN } });
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("application/json");
    const catalog = await response.json();
    for (const table of ["books", "authors", "genres", "publishers", "bindings"]) {
      expect(catalog[table]).toEqual(expect.any(Array));
    }
    for (const book of catalog.books) {
      expect(book).toEqual(expect.objectContaining({
        id: expect.any(Number), title: expect.any(String), year: expect.any(Number),
        author_id: expect.any(Number), author: expect.any(String)
      }));
    }
  });

  test("POST /auth отклоняет неверные учётные данные", async ({ request }) => {
    const response = await request.post(`${API}/auth`, {
      headers: { Origin: SITE_ORIGIN },
      data: { username: "ci-invalid-user", password: "ci-invalid-password" }
    });
    expect(response.status()).toBe(401);
    await expect(response.json()).resolves.toHaveProperty("error");
  });

  test("запись без пароля отклоняется", async ({ request }) => {
    const response = await request.post(`${API}/authors`, {
      headers: { Origin: SITE_ORIGIN },
      data: { name: "CI test author — must not be created" }
    });
    expect(response.status()).toBe(401);
    await expect(response.json()).resolves.toHaveProperty("error");
  });

  test("API запрещает запросы с постороннего Origin", async ({ request }) => {
    const response = await request.get(`${API}/catalog`, {
      headers: { Origin: "https://example.invalid" }
    });
    expect(response.status()).toBe(403);
  });
});
