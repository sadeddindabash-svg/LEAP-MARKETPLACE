-- patch-team-access: detailed team permissions (Settings -> Team).
-- admin_page_permissions (migration 022) still says which pages a member can open. admin_access adds, per member:
--   role:   the role she started from ("Support", "Finance", ... or "custom")
--   levels: { "<page>": "view" | "edit", "<page>.<tab>": "hidden" | "view" | "edit" }; a page without an entry is "edit" (as before).
-- admin_roles: roles the owner saved ("Save as a role…"), to reuse for the next person.
CREATE TABLE IF NOT EXISTS admin_access (
  user_id     TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  role        TEXT NOT NULL DEFAULT 'custom',
  levels      JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS admin_roles (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL,
  pages       JSONB NOT NULL DEFAULT '[]'::jsonb,
  levels      JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS admin_roles_name_unique ON admin_roles (lower(name));
