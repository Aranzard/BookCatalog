const ALLOWED_ORIGIN = "https://aranzard.github.io";
const LOGIN_NAME = "0";
const TABLES = {
  authors: { table: "Authors", fields: ["name"] },
  genres: { table: "Genres", fields: ["name"] },
  publishers: { table: "Publishers", fields: ["name"] },
};

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") {
      if (origin !== ALLOWED_ORIGIN) return new Response(null, { status: 403 });
      return new Response(null, { headers: corsHeaders() });
    }
    if (origin !== ALLOWED_ORIGIN) return json({ error: "Origin is not allowed." }, 403);
    if (!env.DB) return json({ error: "D1 database is not configured." }, 500);

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/$/, "") || "/";

    if (path === "/auth" && request.method === "POST") {
      let credentials;
      try { credentials = await request.json(); } catch { return json({ error: "Некорректный запрос." }, 400); }
      if (!env.WRITE_PASSWORD || credentials.username !== LOGIN_NAME || credentials.password !== env.WRITE_PASSWORD)
        return json({ error: "Неверный пользователь или пароль." }, 401);
      return json({ ok: true });
    }

    if (path === "/catalog" && request.method === "GET") {
      try {
        const [books, authors, genres, publishers, bindings] = await Promise.all([
          env.DB.prepare(`SELECT b.id,b.title,b.year,b.price,b.author_id,b.genre_id,b.publisher_id,b.is_hardcover,
            a.name AS author,g.name AS genre,p.name AS publisher
            FROM Books b JOIN Authors a ON a.id=b.author_id
            LEFT JOIN Genres g ON g.id=b.genre_id LEFT JOIN Publishers p ON p.id=b.publisher_id ORDER BY b.id`).all(),
          env.DB.prepare("SELECT id,name FROM Authors ORDER BY name").all(),
          env.DB.prepare("SELECT id,name FROM Genres ORDER BY name").all(),
          env.DB.prepare("SELECT id,name FROM Publishers ORDER BY name").all(),
          env.DB.prepare("SELECT id,name FROM Bindings ORDER BY id").all()
        ]);
        return json({ books: books.results, authors: authors.results, genres: genres.results,
          publishers: publishers.results, bindings: bindings.results }, 200, { "Cache-Control": "no-store" });
      } catch { return json({ error: "Не удалось загрузить данные базы." }, 500); }
    }

    if (!["POST","PUT","DELETE"].includes(request.method)) return json({ error: "Not found." }, 404);
    if (!env.WRITE_PASSWORD || request.headers.get("X-Write-Password") !== env.WRITE_PASSWORD)
      return json({ error: "Требуется авторизация." }, 401);

    try {
      if (path === "/books" && request.method === "POST") {
        const v = await request.json();
        if (!validBook(v)) return json({ error: "Проверьте название, год, цену и автора." }, 400);
        const authorId = await findOrCreateName(env.DB, "Authors", v.author);
        const genreId = v.genre ? await findOrCreateName(env.DB, "Genres", v.genre) : null;
        const r = await env.DB.prepare(`INSERT INTO Books(title,year,price,author_id,genre_id,publisher_id,is_hardcover)
          VALUES(?,?,?,?,?,?,?)`).bind(v.title.trim(),v.year,v.price ?? null,authorId,genreId,v.publisher_id ?? null,v.is_hardcover).run();
        return json({ ok:true, id:r.meta.last_row_id, github_sync: await syncDatabaseToGitHub(env) });
      }
      if (path.startsWith("/books/")) {
        const id = Number(path.split("/")[2]);
        if (!Number.isInteger(id) || id < 1) return json({ error:"Некорректный ID." },400);
        if (request.method === "DELETE") {
          await env.DB.prepare("DELETE FROM Books WHERE id=?").bind(id).run();
          return json({ ok:true, github_sync: await syncDatabaseToGitHub(env) });
        }
        const v = await request.json();
        if (!validBook(v)) return json({ error:"Проверьте название, год, цену и автора." },400);
        const authorId = await findOrCreateName(env.DB, "Authors", v.author);
        const genreId = v.genre ? await findOrCreateName(env.DB, "Genres", v.genre) : null;
        await env.DB.prepare(`UPDATE Books SET title=?,year=?,price=?,author_id=?,genre_id=?,publisher_id=?,is_hardcover=? WHERE id=?`)
          .bind(v.title.trim(),v.year,v.price ?? null,authorId,genreId,v.publisher_id ?? null,v.is_hardcover,id).run();
        return json({ ok:true, github_sync: await syncDatabaseToGitHub(env) });
      }

      const match = path.match(/^\/(authors|genres|publishers|bindings)(?:\/(\d+))?$/);
      if (match) {
        const [, key, idText] = match;
        const cfg = TABLES[key];
        if (request.method === "POST" && !idText) {
          const v = await request.json();
          if (!validName(v.name)) return json({ error:"Введите название." },400);
          const r = await env.DB.prepare(`INSERT INTO ${cfg.table}(name) VALUES(?)`).bind(v.name.trim()).run();
          return json({ ok:true,id:r.meta.last_row_id, github_sync: await syncDatabaseToGitHub(env) });
        }
        if (idText) {
          const id=Number(idText);
          if (request.method === "DELETE") {
            await env.DB.prepare(`DELETE FROM ${cfg.table} WHERE id=?`).bind(id).run();
            return json({ok:true, github_sync: await syncDatabaseToGitHub(env)});
          }
          if (request.method === "PUT") {
            const v=await request.json();
            if (!validName(v.name)) return json({error:"Введите название."},400);
            await env.DB.prepare(`UPDATE ${cfg.table} SET name=? WHERE id=?`).bind(v.name.trim(),id).run();
            return json({ok:true, github_sync: await syncDatabaseToGitHub(env)});
          }
        }
      }
      return json({error:"Неизвестный адрес или операция."},404);
    } catch (error) {
      const message=String(error?.message || "");
      if (message.includes("FOREIGN KEY")) return json({error:"Нельзя удалить запись: она используется в одной или нескольких книгах."},409);
      if (message.includes("UNIQUE")) return json({error:"Такая запись уже существует."},409);
      return json({error:"Не удалось выполнить операцию в базе данных."},500);
    }
  }
};

function validName(name) { return typeof name==="string" && name.trim().length>0 && name.trim().length<=160; }
async function findOrCreateName(db, table, value) {
  const name = value.trim();
  await db.prepare(`INSERT INTO ${table}(name) SELECT ? WHERE NOT EXISTS (SELECT 1 FROM ${table} WHERE name = ? COLLATE NOCASE)`).bind(name, name).run();
  const found = await db.prepare(`SELECT id FROM ${table} WHERE name = ? COLLATE NOCASE LIMIT 1`).bind(name).first();
  if (!found) throw new Error("Не удалось найти или создать запись справочника.");
  return found.id;
}
function validBook(v) {
  return v && typeof v.title==="string" && v.title.trim() && v.title.length<=200 &&
    Number.isInteger(v.year) && v.year>=1 && v.year<=3000 &&
    (v.price===null || v.price===undefined || (typeof v.price==="number" && Number.isFinite(v.price) && v.price>=0)) &&
    validName(v.author) && (v.genre===null || v.genre===undefined || v.genre==="" || validName(v.genre)) &&
    (v.publisher_id===null || v.publisher_id===undefined || (Number.isInteger(v.publisher_id)&&v.publisher_id>0)) &&
    (v.is_hardcover===null || v.is_hardcover===undefined || v.is_hardcover===0 || v.is_hardcover===1);
}
function corsHeaders() {
  return { "Access-Control-Allow-Origin":ALLOWED_ORIGIN,"Access-Control-Allow-Methods":"GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers":"Content-Type, X-Write-Password","Vary":"Origin" };
}
function json(data,status=200,extra={}) {
  return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8",...corsHeaders(),...extra}});
}

/*
 * Экспортирует все пять таблиц D1 в data/catalog.json репозитория GitHub.
 * GITHUB_TOKEN должен быть задан как секрет Cloudflare Worker.
 */
async function syncDatabaseToGitHub(env) {
  if (!env.GITHUB_TOKEN) {
    return { ok: false, error: "Не задан секрет GITHUB_TOKEN в настройках Worker." };
  }

  const repo = env.REPO || "Aranzard/BookCatalog";
  const branch = env.GITHUB_BRANCH || "main";
  const filePath = "data/catalog.json";
  const apiUrl = `https://api.github.com/repos/${repo}/contents/${filePath}`;

  try {
    const [books, authors, genres, publishers, bindings] = await Promise.all([
      env.DB.prepare("SELECT * FROM Books ORDER BY id").all(),
      env.DB.prepare("SELECT * FROM Authors ORDER BY id").all(),
      env.DB.prepare("SELECT * FROM Genres ORDER BY id").all(),
      env.DB.prepare("SELECT * FROM Publishers ORDER BY id").all(),
      env.DB.prepare("SELECT * FROM Bindings ORDER BY id").all()
    ]);

    const exportData = {
      exported_at: new Date().toISOString(),
      books: books.results,
      authors: authors.results,
      genres: genres.results,
      publishers: publishers.results,
      bindings: bindings.results
    };
    const content = JSON.stringify(exportData, null, 2);
    const headers = {
      "Authorization": `Bearer ${env.GITHUB_TOKEN}`,
      "Accept": "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json"
    };

    // Получаем SHA существующего файла: он требуется GitHub для обновления.
    const currentResponse = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, { headers });
    let sha;
    if (currentResponse.status === 200) {
      const currentFile = await currentResponse.json();
      sha = currentFile.sha;
    } else if (currentResponse.status !== 404) {
      throw new Error(`GitHub GET завершился с кодом ${currentResponse.status}.`);
    }

    // Кодируем UTF-8, чтобы русские названия корректно сохранялись в JSON.
    const bytes = new TextEncoder().encode(content);
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    const encodedContent = btoa(binary);

    const body = {
      message: "Sync catalog data from Cloudflare D1",
      content: encodedContent,
      branch
    };
    if (sha) body.sha = sha;

    const updateResponse = await fetch(apiUrl, {
      method: "PUT",
      headers,
      body: JSON.stringify(body)
    });
    if (!updateResponse.ok) {
      const details = await updateResponse.text();
      throw new Error(`GitHub PUT завершился с кодом ${updateResponse.status}: ${details.slice(0, 300)}`);
    }

    return { ok: true, path: filePath, branch };
  } catch (error) {
    return { ok: false, error: String(error?.message || error) };
  }
}
