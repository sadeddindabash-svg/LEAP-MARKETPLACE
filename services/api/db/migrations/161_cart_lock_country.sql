-- patch-checkout-country: the country the checkout prices were held for (the delivery address when checkout opened). Prices held for one country
-- are never shown for, nor charged to, an order delivered to another country.
ALTER TABLE carts ADD COLUMN IF NOT EXISTS checkout_lock_country TEXT;
