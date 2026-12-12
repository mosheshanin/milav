-- Тройка лидеров с фото и полным именем (12.12.2026, решение владельца: отдельное согласие).
-- lb_profile = 1: человек разрешил показывать своё фото и фамилию, если попадёт в тройку таблицы лидеров.
-- photo_url хранится только у согласившихся (ссылка на аватар Telegram из initData); при выключении согласия и при удалении данных стирается.
ALTER TABLE users ADD COLUMN lb_profile INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN photo_url TEXT;
