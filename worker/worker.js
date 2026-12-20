const ALLOWED_ORIGIN = "https://aranzard.github.io";
const LOGIN_NAME = "0";
const TABLES = {
  authors: { table: "Authors", fields: ["name"] },
  genres: { table: "Genres", fields: ["name"] },
  publishers: { table: "Publishers", fields: ["name"] },
  bindings: { table: "Bindings", fields: ["name"] }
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
          env.DB.prepare(`SELECT b.id,b.title,b.year,b.price,b.author_id,b.genre_id,b.publisher_id,b.binding_id,
            a.name AS author,g.name AS genre,p.name AS publisher,bd.name AS binding
            FROM Books b JOIN Authors a ON a.id=b.author_id
            LEFT JOIN Genres g ON g.id=b.genre_id LEFT JOIN Publishers p ON p.id=b.publisher_id
            LEFT JOIN Bindings bd ON bd.id=b.binding_id ORDER BY b.id`).all(),
          env.DB.prepare("SELECT id,name FROM Authors ORDER BY name").all(),
          env.DB.prepare("SELECT id,name FROM Genres ORDER BY name").all(),
          env.DB.prepare("SELECT id,name FROM Publishers ORDER BY name").all(),
          env.DB.prepare("SELECT id,name FROM Bindings ORDER BY name").all()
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
        const r = await env.DB.prepare(`INSERT INTO Books(title,year,price,author_id,genre_id,publisher_id,binding_id)
          VALUES(?,?,?,?,?,?,?)`).bind(v.title.trim(),v.year,v.price ?? null,authorId,genreId,v.publisher_id ?? null,v.binding_id ?? null).run();
        return json({ ok:true, id:r.meta.last_row_id });
      }
      if (path.startsWith("/books/")) {
        const id = Number(path.split("/")[2]);
        if (!Number.isInteger(id) || id < 1) return json({ error:"Некорректный ID." },400);
        if (request.method === "DELETE") {
          await env.DB.prepare("DELETE FROM Books WHERE id=?").bind(id).run();
          return json({ ok:true });
        }
        const v = await request.json();
        if (!validBook(v)) return json({ error:"Проверьте название, год, цену и автора." },400);
        const authorId = await findOrCreateName(env.DB, "Authors", v.author);
        const genreId = v.genre ? await findOrCreateName(env.DB, "Genres", v.genre) : null;
        await env.DB.prepare(`UPDATE Books SET title=?,year=?,price=?,author_id=?,genre_id=?,publisher_id=?,binding_id=? WHERE id=?`)
          .bind(v.title.trim(),v.year,v.price ?? null,authorId,genreId,v.publisher_id ?? null,v.binding_id ?? null,id).run();
        return json({ ok:true });
      }

      const match = path.match(/^\/(authors|genres|publishers|bindings)(?:\/(\d+))?$/);
      if (match) {
        const [, key, idText] = match;
        const cfg = TABLES[key];
        if (request.method === "POST" && !idText) {
          const v = await request.json();
          if (!validName(v.name)) return json({ error:"Введите название." },400);
          const r = await env.DB.prepare(`INSERT INTO ${cfg.table}(name) VALUES(?)`).bind(v.name.trim()).run();
          return json({ ok:true,id:r.meta.last_row_id });
        }
        if (idText) {
          const id=Number(idText);
          if (request.method === "DELETE") {
            await env.DB.prepare(`DELETE FROM ${cfg.table} WHERE id=?`).bind(id).run();
            return json({ok:true});
          }
          if (request.method === "PUT") {
            const v=await request.json();
            if (!validName(v.name)) return json({error:"Введите название."},400);
            await env.DB.prepare(`UPDATE ${cfg.table} SET name=? WHERE id=?`).bind(v.name.trim(),id).run();
            return json({ok:true});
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
    [v.publisher_id,v.binding_id].every(x=>x===null || x===undefined || (Number.isInteger(x)&&x>0));
}
function corsHeaders() {
  return { "Access-Control-Allow-Origin":ALLOWED_ORIGIN,"Access-Control-Allow-Methods":"GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers":"Content-Type, X-Write-Password","Vary":"Origin" };
}
function json(data,status=200,extra={}) {
  return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8",...corsHeaders(),...extra}});
}