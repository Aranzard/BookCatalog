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
  const accessButton = document.getElementById("add-button");
  const loginDialog = document.getElementById("login-dialog");
  const loginForm = document.getElementById("login-form");
  const usernameInput = document.getElementById("login-username");
  const passwordInput = document.getElementById("login-password");
  const loginError = document.getElementById("login-error");

  let books = [];
  let editingId = null;
  let busy = false;
  let authorizedPassword = null;

  function setStatus(message, kind = "") {
    status.textContent = message;
    status.className = "status" + (kind ? " status-" + kind : "");
  }

  function updateAccessButton() {
    accessButton.textContent = authorizedPassword ? "Добавить книгу" : "Авторизация";
    accessButton.setAttribute("aria-label", authorizedPassword ? "Добавить книгу" : "Авторизация");
  }

  function showEditor(book = null) {
    if (!authorizedPassword) return;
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
      cell.textContent = query ? "По вашему запросу ничего не найдено." : "Каталог пока пуст.";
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
        if (authorizedPassword) {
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
        }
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
        id: Number(book.id), title: String(book.title ?? ""),
        author: String(book.author ?? ""), year: Number(book.year)
      }));
      render();
      setStatus(API_BASE ? "Каталог загружен из базы данных." : "Каталог загружен из резервного JSON.", API_BASE ? "success" : "notice");
      document.getElementById("storage-note").textContent = API_BASE
        ? "Изменения сохраняются в облачную базу данных."
        : "Режим просмотра резервного JSON. Запись недоступна.";
    } catch (error) {
      books = [];
      render();
      setStatus("Не удалось загрузить каталог: " + error.message, "error");
    }
  }

  async function authorize(event) {
    event.preventDefault();
    if (!API_BASE) {
      setStatus("Авторизация недоступна: API не настроен.", "error");
      return;
    }
    loginError.hidden = true;
    loginError.textContent = "";
    const username = usernameInput.value.trim();
    const password = passwordInput.value;
    const submit = loginForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      const response = await fetch(API_BASE + "/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Не удалось войти.");
      authorizedPassword = password;
      passwordInput.value = "";
      loginDialog.close();
      updateAccessButton();
      render();
      setStatus("Вы авторизованы. Теперь можно добавлять и изменять книги.", "success");
    } catch (error) {
      loginError.textContent = "Неверный пользователь или пароль.";
      loginError.hidden = false;
      passwordInput.select();
    } finally {
      submit.disabled = false;
    }
  }

  async function saveBooks(nextBooks) {
    if (!API_BASE || !authorizedPassword) {
      setStatus("Сначала выполните авторизацию.", "error");
      return false;
    }
    busy = true;
    document.querySelectorAll("button").forEach(button => button.disabled = true);
    setStatus("Сохранение в базу данных…");
    try {
      const response = await fetch(API_BASE + "/books", {
        method: "PUT",
        headers: { "Content-Type": "application/json", "X-Write-Password": authorizedPassword },
        body: JSON.stringify(nextBooks)
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "HTTP " + response.status);
      books = nextBooks;
      render();
      setStatus("Изменения сохранены в облачную базу данных.", "success");
      return true;
    } catch (error) {
      setStatus("Не удалось сохранить: " + error.message, "error");
      if (error.message.includes("авторизац")) {
        authorizedPassword = null;
        updateAccessButton();
        render();
      }
      return false;
    } finally {
      busy = false;
      document.querySelectorAll("button").forEach(button => button.disabled = false);
    }
  }

  loginForm.addEventListener("submit", authorize);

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
    await saveBooks(books.filter(item => item.id !== id));
  }

  accessButton.addEventListener("click", () => {
    if (authorizedPassword) showEditor();
    else {
      loginForm.reset();
      loginError.hidden = true;
      loginError.textContent = "";
      loginDialog.showModal();
      usernameInput.focus();
    }
  });
  document.getElementById("cancel-button").addEventListener("click", hideEditor);
  document.getElementById("form-cancel-button").addEventListener("click", hideEditor);
  document.getElementById("login-cancel").addEventListener("click", () => loginDialog.close());
  search.addEventListener("input", render);

  updateAccessButton();
  loadBooks();
})();