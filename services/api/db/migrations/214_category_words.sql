-- patch-category-from-name: the category a supplier or an admin chose in "Add from a file" for the words of a product's name
-- ("日行灯饰条" -> Lighting / Daytime Running Light). Used for the next files of every supplier; admins can delete a wrong one.
CREATE TABLE IF NOT EXISTS category_words (
  id bigserial PRIMARY KEY,
  words text NOT NULL UNIQUE,
  category_id text NOT NULL,
  part_name text NOT NULL,
  supplier_id text,
  learned_by text NOT NULL DEFAULT 'supplier',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
