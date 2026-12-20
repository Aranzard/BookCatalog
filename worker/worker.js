const ALLOWED_ORIGIN = "https://aranzard.github.io";
const LOGIN_NAME = "0";

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") {
      if (origin !== ALLOWED_ORIGIN) return new Response(null, { status: 403 });
      return new Response(null, { headers: corsHeaders() });
    }
    if (origin !== ALLOWED_ORIGIN) return json({ error: "Origin is not allowed." }, 403);

    const url = new URL(request.url);
    if (!env.DB) return json({ error: "D1 database is not configured." }, 500);

    if (url.pathname === "/auth" && request.method === "POST") {
      let credentials;
      try { credentials = await request.json(); }
      catch { return json({ error: "Некорректный запрос." }, 400); }

      if (!env.WRITE_PASSWORD ||
          credentials.username !== LOGIN_NAME ||
          credentials.password !== env.WRITE_PASSWORD) {
        return json({ error: "Неверный пользователь или пароль." }, 401);
      }
      return json({ ok: true });
    }

    if (url.pathname !== "/books") return json({ error: "Not found." }, 404);

    if (request.method === "GET") {
      try {
        const result = await env.DB.prepare(`
          SELECT Books.id, Books.title, Authors.name AS author, Books.year,
                 Books.price, Genres.name AS genre, Publishers.name AS publisher,
                 Bindings.name AS binding
          FROM Books
          JOIN Authors ON Authors.id = Books.author_id
          LEFT JOIN Genres ON Genres.id = Books.genre_id
          LEFT JOIN Publishers ON Publishers.id = Books.publisher_id
          LEFT JOIN Bindings ON Bindings.id = Books.binding_id
          ORDER BY Books.id
        `).all();
        return json(result.results || [], 200, { "Cache-Control": "no-store" });
      } catch {
        return json({ error: "Не удалось прочитать каталог из базы данных." }, 500);
      }
    }

    if (request.method === "PUT") {
      if (!env.WRITE_PASSWORD ||
          request.headers.get("X-Write-Password") !== env.WRITE_PASSWORD) {
        return json({ error: "Требуется авторизация." }, 401);
      }

      let books;
      try { books = await request.json(); }
      catch { return json({ error: "Некорректный JSON." }, 400); }

      const validationError = validateBooks(books);
      if (validationError) return json({ error: validationError }, 400);

      try {
        const statements = [env.DB.prepare("DELETE FROM Books")];
        const authors = [...new Set(books.map(book => book.author.trim()))];
        for (const author of authors) {
          statements.push(env.DB.prepare("INSERT OR IGNORE INTO Authors (name) VALUES (?)").bind(author));
        }
        for (const book of books) {
          statements.push(env.DB.prepare(`
            INSERT INTO Books (id, title, year, author_id)
            SELECT ?, ?, ?, id FROM Authors WHERE name = ?
          `).bind(book.id, book.title.trim(), book.year, book.author.trim()));
        }
        await env.DB.batch(statements);
        return json({ ok: true, count: books.length });
      } catch {
        return json({ error: "Не удалось сохранить изменения в базе данных." }, 500);
      }
    }

    return json({ error: "Method not allowed." }, 405, { Allow: "GET, POST, PUT, OPTIONS" });
  }
};

function validateBooks(books) {
  if (!Array.isArray(books)) return "Ожидается список книг.";
  if (books.length > 5000) return "Слишком много записей.";
  const ids = new Set();
  for (const book of books) {
    if (!book || !Number.isSafeInteger(book.id) || book.id < 1)
      return "У каждой книги должен быть положительный целый ID.";
    if (ids.has(book.id)) return "ID книг не должны повторяться.";
    ids.add(book.id);
    if (typeof book.title !== "string" || !book.title.trim() || book.title.length > 200)
      return "Проверьте название книги.";
    if (typeof book.author !== "string" || !book.author.trim() || book.author.length > 160)
      return "Проверьте имя автора.";
    if (!Number.isInteger(book.year) || book.year < 1 || book.year > 3000)
      return "Проверьте год издания.";
  }
  return "";
}

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Write-Password",
    "Vary": "Origin"
  };
}

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders(), ...extraHeaders }
  });
}