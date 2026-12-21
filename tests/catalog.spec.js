const { test, expect } = require("@playwright/test");

const catalog = {
  books: [
    {
      id: 1, title: "The Hobbit", author: "J. R. R. Tolkien",
      year: 1937, price: 1200, genre: "Fantasy",
      publisher: "Allen & Unwin", publisher_id: 1, is_hardcover: 1
    },
    {
      id: 2, title: "Harry Potter", author: "J. K. Rowling",
      year: 1997, price: 900, genre: "Fantasy",
      publisher: "Bloomsbury", publisher_id: 2, is_hardcover: 0
    }
  ],
  authors: [
    { id: 1, name: "J. R. R. Tolkien" },
    { id: 2, name: "J. K. Rowling" }
  ],
  genres: [{ id: 1, name: "Fantasy" }],
  publishers: [
    { id: 1, name: "Allen & Unwin" },
    { id: 2, name: "Bloomsbury" }
  ],
  bindings: [
    { id: 1, name: "Твёрдый" },
    { id: 2, name: "Мягкий" }
  ]
};

test.beforeEach(async ({ page }) => {
  await page.route("https://bookcatalog.pajmuskin077.workers.dev/catalog", async route => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(catalog) });
  });
});

test("загружает книги из API и показывает число записей", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#status")).toContainText("Данные загружены");
  await expect(page.locator("#count")).toHaveText("2 записей");
  await expect(page.locator("tbody")).toContainText("The Hobbit");
  await expect(page.locator("tbody")).toContainText("Harry Potter");
});

test("переключает вкладку и показывает авторов", async ({ page }) => {
  await page.goto("/");
  await page.locator('[data-tab="authors"]').click();
  await expect(page.locator("#section-title")).toHaveText("Авторы");
  await expect(page.locator("tbody")).toContainText("J. R. R. Tolkien");
  await expect(page.locator("tbody")).toContainText("J. K. Rowling");
});

test("фильтрует записи поиском и показывает пустое состояние", async ({ page }) => {
  await page.goto("/");
  await page.locator("#search").fill("Harry");
  await expect(page.locator("tbody")).toContainText("Harry Potter");
  await expect(page.locator("tbody")).not.toContainText("The Hobbit");

  await page.locator("#search").fill("несуществующая книга");
  await expect(page.locator("tbody")).toContainText("Записей не найдено.");
});

test("сортирует книги по году издания", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Сортировать по столбцу Год" }).click();
  const titles = await page.locator("tbody tr .title-cell").allTextContents();
  expect(titles).toEqual(["The Hobbit", "Harry Potter"]);
});

test("не допускает горизонтального переполнения на узком экране", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  const dimensions = await page.evaluate(() => ({
    documentWidth: document.documentElement.scrollWidth,
    viewportWidth: document.documentElement.clientWidth
  }));
  expect(dimensions.documentWidth).toBeLessThanOrEqual(dimensions.viewportWidth);
});

test("показывает ошибку при неверных учётных данных", async ({ page }) => {
  await page.route("https://bookcatalog.pajmuskin077.workers.dev/auth", async route => {
    await route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ error: "Unauthorized" }) });
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Авторизация" }).click();
  await page.locator("#login-username").fill("wrong-user");
  await page.locator("#login-password").fill("wrong-password");
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page.locator("#login-error")).toBeVisible();
  await expect(page.locator("#login-error")).toContainText("Неверный пользователь или пароль");
});
