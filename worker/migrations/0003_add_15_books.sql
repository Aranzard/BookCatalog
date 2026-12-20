-- Дополнительная подборка из 15 известных книг для каталога.
-- Цена, жанр, издательство и переплёт оставлены неизвестными (NULL).
INSERT OR IGNORE INTO Authors (name) VALUES
  ('Михаил Булгаков'),
  ('Джордж Оруэлл'),
  ('Рэй Брэдбери'),
  ('Фрэнк Герберт'),
  ('Джон Стейнбек'),
  ('Эрнест Хемингуэй'),
  ('Олдос Хаксли'),
  ('Роберт Льюис Стивенсон'),
  ('Александр Дюма'),
  ('Жюль Верн'),
  ('Артур Конан Дойл'),
  ('Мэри Шелли'),
  ('Оскар Уайльд'),
  ('Герберт Уэллс'),
  ('Антуан де Сент-Экзюпери');

INSERT INTO Books (title, year, author_id)
SELECT 'Собачье сердце', 1925, id FROM Authors WHERE name = 'Михаил Булгаков';
INSERT INTO Books (title, year, author_id)
SELECT '1984', 1949, id FROM Authors WHERE name = 'Джордж Оруэлл';
INSERT INTO Books (title, year, author_id)
SELECT '451 градус по Фаренгейту', 1953, id FROM Authors WHERE name = 'Рэй Брэдбери';
INSERT INTO Books (title, year, author_id)
SELECT 'Дюна', 1965, id FROM Authors WHERE name = 'Фрэнк Герберт';
INSERT INTO Books (title, year, author_id)
SELECT 'О мышах и людях', 1937, id FROM Authors WHERE name = 'Джон Стейнбек';
INSERT INTO Books (title, year, author_id)
SELECT 'По ком звонит колокол', 1940, id FROM Authors WHERE name = 'Эрнест Хемингуэй';
INSERT INTO Books (title, year, author_id)
SELECT 'О дивный новый мир', 1932, id FROM Authors WHERE name = 'Олдос Хаксли';
INSERT INTO Books (title, year, author_id)
SELECT 'Остров сокровищ', 1883, id FROM Authors WHERE name = 'Роберт Льюис Стивенсон';
INSERT INTO Books (title, year, author_id)
SELECT 'Граф Монте-Кристо', 1844, id FROM Authors WHERE name = 'Александр Дюма';
INSERT INTO Books (title, year, author_id)
SELECT 'Двадцать тысяч лье под водой', 1870, id FROM Authors WHERE name = 'Жюль Верн';
INSERT INTO Books (title, year, author_id)
SELECT 'Собака Баскервилей', 1902, id FROM Authors WHERE name = 'Артур Конан Дойл';
INSERT INTO Books (title, year, author_id)
SELECT 'Франкенштейн', 1818, id FROM Authors WHERE name = 'Мэри Шелли';
INSERT INTO Books (title, year, author_id)
SELECT 'Портрет Дориана Грея', 1890, id FROM Authors WHERE name = 'Оскар Уайльд';
INSERT INTO Books (title, year, author_id)
SELECT 'Машина времени', 1895, id FROM Authors WHERE name = 'Герберт Уэллс';
INSERT INTO Books (title, year, author_id)
SELECT 'Маленький принц', 1943, id FROM Authors WHERE name = 'Антуан де Сент-Экзюпери';
