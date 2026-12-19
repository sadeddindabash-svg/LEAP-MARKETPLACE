-- patch-team-functions: which functions inside her pages a team member may use (Settings -> Team, the matrix).
-- functions: { "<page>.<function>": true }. NULL = set before this patch: every function of her "edit" pages stays allowed, as before.
-- Once the owner saves her in the matrix, a function not ticked is forbidden (also any function added later).
ALTER TABLE admin_access ADD COLUMN IF NOT EXISTS functions JSONB;
