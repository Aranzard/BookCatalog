(() => {
  "use strict";

  const API_BASE = (window.BOOKCATALOG_CONFIG && window.BOOKCATALOG_CONFIG.apiBase || "").replace(/\/$/, "");
  const DATA_URL = "./data/books.json";

  const body = document.getElementById("books-body");
  const status = document.getElementById("status");
  const count = document.getElementById("count");
  const search = document.getElementById("search");
  const editor = document.getElementById("editor");
  const form = document.getElementById("book-form");
  const titleInput = document.getElementById("title");
  const authorInput = document.getElementById("author");
  const yearInput = document.getElementById("year");
  const editorTitle = document.getElementById("editor-title");

  let books = [];
  let editingId = null;
  let busy = false;
  let lockHeartbeat = null;
  let hasLock = false;

  function getClientId() {
    try {
      let id = sessionStorage.getItem("bookcatalog-client-id");
      if (!id) {
        id = crypto.randomUUID();
        sessionStorage.setItem("bookcatalog-client-id", id);
      }
      return id;
    } catch {
      return crypto.randomUUID();
    }
  }

  const clientId = getClientId();

  async function sendLockAction(action, keepalive = false) {
    return fetch(API_BASE + "/lock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, owner: clientId }),
      keepalive
    });
  }

  async function acquireLock() {
    try {
      const response = await sendLockAction("acquire");
      if (response.status === 423) {
        setStatus("Сайт уже используется другим посетителем.", "error");
        alert("Каталог сейчас открыт у другого пользователя. Попробуйте позже.");
        document.getElementById("add-button").disabled = true;
        return false;
      }
      if (!response.ok) throw new Error("HTTP " + response.status);

      hasLock = true;
      lockHeartbeat = setInterval(async () => {
        try {
          const heartbeat = await sendLockAction("heartbeat");
          if (heartbeat.status === 423) {
            clearInterval(lockHeartbeat);
            hasLock = false;
            document.getElementById("add-button").disabled = true;
            setStatus("Доступ к каталогу занят другим посетителем.", "error");
            alert("Срок блокировки истёк, и каталог занял другой посетитель. Обновите страницу позже.");
          }
        } catch {
          setStatus("Не удалось подтвердить, что каталог свободен.", "error");
        }
      }, 15000);

      window.addEventListener("pagehide", () => {
        if (hasLock) sendLockAction("release", true).catch(() => {});
      });
      return true;
    } catch (error) {
      setStatus("Не удалось проверить, свободен ли каталог: " + error.message, "error");
      return false;
    }
  }

  function setStatus(message, kind = "") {
    status.textContent = message;
    status.className = "status" + (kind ? " status-" + kind : "");
  }

  function showEditor(book = null) {
    editingId = book ? book.id : null;
    editorTitle.textContent = book ? "Редактировать книгу" : "Новая книга";
    titleInput.value = book ? book.title : "";
    authorInput.value = book ? book.author : "";
    yearInput.value = book ? book.year : new Date().getFullYear();
    editor.hidden = false;
    titleInput.focus();
  }

  function hideEditor() {
    editor.hidden = true;
    form.reset();
    editingId = null;
  }

  function makeCell(value, className = "") {
    const cell = document.createElement("td");
    cell.textContent = value == null ? "" : String(value);
    if (className) cell.className = className;
    return cell;
  }

  function render() {
    const query = search.value.trim().toLocaleLowerCase("ru");
    const visible = books.filter(book =>
      String(book.title).toLocaleLowerCase("ru").includes(query) ||
      String(book.author).toLocaleLowerCase("ru").includes(query) ||
      String(book.id).includes(query) ||
      String(book.year).includes(query)
    ).sort((a, b) => a.id - b.id);

    body.replaceChildren();
    if (!visible.length) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 5;
      cell.className = "empty";
      cell.textContent = query ? "По вашему запросу ничего не найдено." : "Каталог пока пуст. Добавьте первую книгу.";
      row.append(cell);
      body.append(row);
    } else {
      for (const book of visible) {
        const row = document.createElement("tr");
        row.append(makeCell(book.id, "id-cell"));
        row.append(makeCell(book.title, "title-cell"));
        row.append(makeCell(book.author));
        row.append(makeCell(book.year, "year-cell"));

        const actions = document.createElement("td");
        actions.className = "actions-cell";
        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "text-button";
        edit.textContent = "Изменить";
        edit.addEventListener("click", () => showEditor(book));
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "text-button text-danger";
        remove.textContent = "Удалить";
        remove.addEventListener("click", () => removeBook(book.id));
        actions.append(edit, remove);
        row.append(actions);
        body.append(row);
      }
    }

    count.textContent = visible.length + " из " + books.length + " книг";
  }

  async function loadBooks() {
    setStatus("Загрузка каталога…");
    try {
      const response = await fetch(API_BASE ? API_BASE + "/books" : DATA_URL, { cache: "no-store" });
      if (!response.ok) throw new Error("HTTP " + response.status);
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error("Ожидался список книг");
      books = data.map(book => ({
        id: Number(book.id),
        title: String(book.title ?? ""),
        author: String(book.author ?? ""),
        year: Number(book.year)
      }));
      render();
      setStatus(API_BASE ? "Каталог загружен из GitHub." : "Каталог загружен. Для сохранения в GitHub нужно настроить сервер API.", API_BASE ? "success" : "notice");
      document.getElementById("storage-note").textContent = API_BASE
        ? "Сохранение создаёт commit в GitHub."
        : "Пока доступен просмотр. Запись включится после настройки API.";
    } catch (error) {
      books = [];
      render();
      setStatus("Не удалось загрузить каталог: " + error.message, "error");
    }
  }

  function requestPassword() {
    const dialog = document.getElementById("password-dialog");
    const form = document.getElementById("password-form");
    const input = document.getElementById("write-password");
    const cancel = document.getElementById("password-cancel");

    return new Promise(resolve => {
      const onSubmit = event => {
        event.preventDefault();
        if (!input.value) return;
        dialog.close("save");
      };
      const onCancel = () => dialog.close("cancel");
      const onClose = () => {
        form.removeEventListener("submit", onSubmit);
        cancel.removeEventListener("click", onCancel);
        const value = dialog.returnValue === "save" ? input.value : null;
        input.value = "";
        resolve(value);
      };

      form.addEventListener("submit", onSubmit);
      cancel.addEventListener("click", onCancel);
      dialog.addEventListener("close", onClose, { once: true });
      input.value = "";
      dialog.showModal();
      input.focus();
    });
  }

  async function saveBooks(nextBooks) {
    if (!API_BASE) {
      setStatus("Сохранение пока не настроено. Сначала нужно развернуть сервер Worker и указать его адрес в config.js.", "error");
      return false;
    }
    const password = await requestPassword();
    if (password === null) return false;

    busy = true;
    document.querySelectorAll("button").forEach(button => button.disabled = true);
    setStatus("Сохранение в GitHub…");
    try {
      const response = await fetch(API_BASE + "/books", {
        method: "PUT",
        headers: { "Content-Type": "application/json", "X-Write-Password": password },
        body: JSON.stringify(nextBooks)
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "HTTP " + response.status);
      books = nextBooks;
      render();
      setStatus("Изменения сохранены в GitHub. Commit: " + (result.commit || "создан"), "success");
      return true;
    } catch (error) {
      setStatus("Не удалось сохранить: " + error.message, "error");
      return false;
    } finally {
      busy = false;
      document.querySelectorAll("button").forEach(button => button.disabled = false);
    }
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (busy) return;
    const title = titleInput.value.trim();
    const author = authorInput.value.trim();
    const year = Number(yearInput.value);
    if (!title || !author || !Number.isInteger(year) || year < 1 || year > 3000) {
      setStatus("Проверьте название, автора и год.", "error");
      return;
    }

    let next;
    if (editingId === null) {
      const nextId = books.reduce((max, book) => Math.max(max, book.id), 0) + 1;
      next = [...books, { id: nextId, title, author, year }];
    } else {
      next = books.map(book => book.id === editingId ? { ...book, title, author, year } : book);
    }

    if (await saveBooks(next)) hideEditor();
  });

  async function removeBook(id) {
    if (busy) return;
    const book = books.find(item => item.id === id);
    if (!book || !window.confirm('Удалить книгу «' + book.title + '»?')) return;
    const next = books.filter(item => item.id !== id);
    await saveBooks(next);
  }

  document.getElementById("add-button").addEventListener("click", () => showEditor());
  document.getElementById("cancel-button").addEventListener("click", hideEditor);
  document.getElementById("form-cancel-button").addEventListener("click", hideEditor);
  search.addEventListener("input", render);

  if (API_BASE) {
    acquireLock().then(locked => {
      if (locked) loadBooks();
    });
  } else {
    loadBooks();
  }
})();