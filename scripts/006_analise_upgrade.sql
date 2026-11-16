-- 006: Suporte para categorização essencial vs discricionário
ALTER TABLE categories ADD COLUMN is_essential INTEGER DEFAULT 0;
