const FILE_PATH = "data/books.json";
const ALLOWED_ORIGIN = "https://aranzard.github.io";

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowedOrigin = ALLOWED_ORIGIN;

    if (request.method === "OPTIONS") {
      if (origin !== allowedOrigin) {
        return new Response(null, { status: 403 });
      }
      return new Response(null, { headers: corsHeaders(allowedOrigin) });
    }

    if (origin !== allowedOrigin) {
      return json({ error: "Origin is not allowed." }, 403);
    }

    const url = new URL(request.url);
    if (url.pathname !== "/books") {
      return json({ error: "Not found." }, 404, allowedOrigin);
    }

    if (!env.GITHUB_TOKEN || !env.REPO) {
      return json({ error: "Server is not configured." }, 500, allowedOrigin);
    }

    if (request.method === "GET") {
      try {
        const file = await githubFile(env);
        const decoded = atob(file.content.replace(/\\s/g, ""));
        const bytes = Uint8Array.from(decoded, char => char.charCodeAt(0));
        const text = new TextDecoder().decode(bytes);
        const books = JSON.parse(text);
        if (!Array.isArray(books)) throw new Error("Invalid catalog format.");
        return json(books, 200, allowedOrigin, { "Cache-Control": "no-store" });
      } catch (error) {
        return json({ error: "Could not read the catalog from GitHub." }, 502, allowedOrigin);
      }
    }

    if (request.method === "PUT") {
      if (!env.WRITE_PASSWORD ||
          request.headers.get("X-Write-Password") !== env.WRITE_PASSWORD) {
        return json({ error: "Неверный пароль." }, 401, allowedOrigin);
      }

      let books;
      try {
        books = await request.json();
      } catch {
        return json({ error: "Некорректный JSON." }, 400, allowedOrigin);
      }

      const validationError = validateBooks(books);
      if (validationError) return json({ error: validationError }, 400, allowedOrigin);

      try {
        const current = await githubFile(env);
        const content = JSON.stringify(books, null, 2) + "\\n";
        const bytes = new TextEncoder().encode(content);
        let binary = "";
        for (const byte of bytes) binary += String.fromCharCode(byte);
        const encoded = btoa(binary);

        const response = await fetch(
          "https://api.github.com/repos/" + env.REPO + "/contents/" + FILE_PATH,
          {
            method: "PUT",
            headers: githubHeaders(env),
            body: JSON.stringify({
              message: "Update book catalog from website",
              content: encoded,
              sha: current.sha
            })
          }
        );

        const result = await response.json();
        if (!response.ok) {
          const status = response.status === 409 || response.status === 422 ? 409 : 502;
          return json({ error: status === 409
            ? "Файл изменился одновременно в GitHub. Обновите страницу и повторите."
            : "GitHub не принял изменения." }, status, allowedOrigin);
        }

        return json({ ok: true, commit: result.commit?.sha || "" }, 200, allowedOrigin);
      } catch (error) {
        return json({ error: "Не удалось записать изменения в GitHub." }, 502, allowedOrigin);
      }
    }

    return json({ error: "Method not allowed." }, 405, allowedOrigin, { Allow: "GET, PUT, OPTIONS" });
  }
};

async function githubFile(env) {
  const response = await fetch(
    "https://api.github.com/repos/" + env.REPO + "/contents/" + FILE_PATH,
    { headers: githubHeaders(env) }
  );
  if (!response.ok) throw new Error("GitHub read failed: " + response.status);
  const file = await response.json();
  if (!file.content || !file.sha) throw new Error("Catalog file is missing.");
  return file;
}

function githubHeaders(env) {
  return {
    "Authorization": "Bearer " + env.GITHUB_TOKEN,
    "Accept": "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "BookCatalog-Worker",
    "Content-Type": "application/json"
  };
}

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

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, PUT, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Write-Password",
    "Vary": "Origin"
  };
}

function json(data, status, origin = "", extraHeaders = {}) {
  const headers = { "Content-Type": "application/json; charset=utf-8", ...extraHeaders };
  if (origin) Object.assign(headers, corsHeaders(origin));
  return new Response(JSON.stringify(data), { status, headers });
}