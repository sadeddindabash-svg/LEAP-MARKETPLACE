-- patch-investor-arabic: the investor's view fully in Arabic. The project's name in Arabic (Admin > a supplier > Investors), shown to investors
-- in Arabic and in the Arabic part of the invitation. Empty = the English name is shown.
ALTER TABLE supplier_investor_programs ADD COLUMN IF NOT EXISTS project_name_ar text NOT NULL DEFAULT '';
