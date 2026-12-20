-- Импортируем исходный каталог. Неизвестные цена, жанр, издательство и переплёт остаются NULL.
INSERT OR IGNORE INTO Authors (name) VALUES
  ('Джон Рональд Руэл Толкин'),
  ('Джордж Оруэлл'),
  ('Фёдор Достоевский'),
  ('Михаил Булгаков'),
  ('Аркадий и Борис Стругацкие'),
  ('Фрэнк Герберт'),
  ('Рэй Брэдбери'),
  ('Джером Дэвид Сэлинджер'),
  ('Эрнест Хемингуэй'),
  ('Николай Кун');

INSERT INTO Books (id, title, year, author_id)
SELECT 1, 'Властелин колец: Братство Кольца', 1954, id FROM Authors WHERE name = 'Джон Рональд Руэл Толкин';
INSERT INTO Books (id, title, year, author_id)
SELECT 2, 'Властелин колец: Две крепости', 1954, id FROM Authors WHERE name = 'Джон Рональд Руэл Толкин';
INSERT INTO Books (id, title, year, author_id)
SELECT 3, 'Властелин колец: Возвращение короля', 1955, id FROM Authors WHERE name = 'Джон Рональд Руэл Толкин';
INSERT INTO Books (id, title, year, author_id)
SELECT 4, 'Хоббит, или Туда и обратно', 1937, id FROM Authors WHERE name = 'Джон Рональд Руэл Толкин';
INSERT INTO Books (id, title, year, author_id)
SELECT 5, '1984', 1949, id FROM Authors WHERE name = 'Джордж Оруэлл';
INSERT INTO Books (id, title, year, author_id)
SELECT 6, 'Скотный двор', 1945, id FROM Authors WHERE name = 'Джордж Оруэлл';
INSERT INTO Books (id, title, year, author_id)
SELECT 7, 'Преступление и наказание', 1866, id FROM Authors WHERE name = 'Фёдор Достоевский';
INSERT INTO Books (id, title, year, author_id)
SELECT 8, 'Братья Карамазовы', 1880, id FROM Authors WHERE name = 'Фёдор Достоевский';
INSERT INTO Books (id, title, year, author_id)
SELECT 9, 'Мастер и Маргарита', 1967, id FROM Authors WHERE name = 'Михаил Булгаков';
INSERT INTO Books (id, title, year, author_id)
SELECT 10, 'Трудно быть богом', 1964, id FROM Authors WHERE name = 'Аркадий и Борис Стругацкие';
INSERT INTO Books (id, title, year, author_id)
SELECT 11, 'Пикник на обочине', 1972, id FROM Authors WHERE name = 'Аркадий и Борис Стругацкие';
INSERT INTO Books (id, title, year, author_id)
SELECT 12, 'Дюна', 1965, id FROM Authors WHERE name = 'Фрэнк Герберт';
INSERT INTO Books (id, title, year, author_id)
SELECT 13, '451 градус по Фаренгейту', 1953, id FROM Authors WHERE name = 'Рэй Брэдбери';
INSERT INTO Books (id, title, year, author_id)
SELECT 14, 'Над пропастью во ржи', 1951, id FROM Authors WHERE name = 'Джером Дэвид Сэлинджер';
INSERT INTO Books (id, title, year, author_id)
SELECT 15, 'Старик и море', 1952, id FROM Authors WHERE name = 'Эрнест Хемингуэй';
INSERT INTO Books (id, title, year, author_id)
SELECT 16, 'Легенды и мифы Древней Греции', 1914, id FROM Authors WHERE name = 'Николай Кун';
