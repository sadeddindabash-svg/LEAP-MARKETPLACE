-- patch-one-price-formula: every supplier, in every country, is priced with the same formula (Financial > Pricing > Fee components, shipping
-- from Delivery Rules). Local sales and Saudi -> Gulf are switched off (their tabs are gone); their numbers stay saved in their tables.
-- Switching Local sales off also turns off the Saudi -> Gulf route (it only works while its supplier country has Local sales ON).
UPDATE local_sale_rules SET enabled = false, updated_at = now() WHERE enabled;
