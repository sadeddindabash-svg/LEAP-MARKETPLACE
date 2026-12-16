-- patch-card-basket: the basket a card order came from. Its ordered lines leave that basket only when Amazon confirms the payment,
-- so a buyer who leaves the payment page or is declined still has the parts in the basket. Safe to run twice.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS pay_cart_id TEXT;
