const { test, expect } = require("@playwright/test");

const API = process.env.BOOKCATALOG_API_URL || "https://bookcatalog.pajmuskin077.workers.dev";
const SITE_ORIGIN = "https://aranzard.github.io";

test.describe("Интеграция с настоящим Cloudflare Worker и D1", () => {
  test("GET /catalog возвращает реальные справочники и книги из D1", async ({ request }) => {
    const response = await request.get(`${API}/catalog`, {
      headers: { Origin: SITE_ORIGIN }
    });

    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("application/json");

    const catalog = await response.json();
    for (const table of ["books", "authors", "genres", "publishers", "bindings"]) {
      expect(catalog[table], `Поле ${table} должно быть массивом`).toEqual(expect.any(Array));
    }

    for (const book of catalog.books) {
      expect(book).toEqual(expect.objectContaining({
        id: expect.any(Number),
        title: expect.any(String),
        year: expect.any(Number),
        author_id: expect.any(Number),
        author: expect.any(String)
      }));
    }

    for (const table of ["authors", "genres", "publishers", "bindings"]) {
      for (const row of catalog[table]) {
        expect(row).toEqual(expect.objectContaining({
          id: expect.any(Number),
          name: expect.any(String)
        }));
      }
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

  test("запись без пароля отклоняется до обращения к изменению данных", async ({ request }) => {
    const response = await request.post(`${API}/authors`, {
      headers: { Origin: SITE_ORIGIN },
      data: { name: "CI test author — must not be created" }
    });

    expect(response.status()).toBe(401);
    await expect(response.json()).resolves.toHaveProperty("error");
  });

  test("Worker запрещает запросы с постороннего Origin", async ({ request }) => {
    const response = await request.get(`${API}/catalog`, {
      headers: { Origin: "https://example.invalid" }
    });

    expect(response.status()).toBe(403);
  });
});
