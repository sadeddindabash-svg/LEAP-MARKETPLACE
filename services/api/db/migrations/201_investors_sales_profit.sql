-- patch-investor-sales-profit: investors' profit without product costs. Estimated profit = sales × profit_on_sales_pct (LEAP sets it per supplier,
-- 30% by default); actual profit = estimated profit − the warehouse's costs. Sales come from LEAP orders by themselves. Safe to run twice.
ALTER TABLE supplier_investor_programs ADD COLUMN IF NOT EXISTS profit_on_sales_pct numeric(5, 2) NOT NULL DEFAULT 30;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'investor_profit_on_sales_pct_check') THEN
    ALTER TABLE supplier_investor_programs ADD CONSTRAINT investor_profit_on_sales_pct_check CHECK (profit_on_sales_pct > 0 AND profit_on_sales_pct <= 90);
  END IF;
END $$;
