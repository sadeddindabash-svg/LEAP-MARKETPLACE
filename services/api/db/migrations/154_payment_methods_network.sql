-- 154 (patch-payment-methods-network): the payment methods LEAP can take with its Jordanian company and Network
-- International (and PayPal), prepared in Admin > Payment methods. Every one is added SWITCHED OFF: switch each on
-- once Network has enabled it on the account (and the provider's credentials are saved in Admin > Payment providers).
-- A method that is already there (same id, or the same English name) is left exactly as it is. Safe to run twice.

INSERT INTO payment_methods (id, name_en, name_ar, photo_url, provider_id, sort_order, is_active)
SELECT v.id, v.name_en, v.name_ar, v.photo_url, v.provider_id,
       (SELECT COALESCE(MAX(sort_order), 0) FROM payment_methods) + v.n * 10, false
FROM (VALUES
  ('pm_visa', 'Visa', 'فيزا', '/uploads/pm-visa.png', 'network_international', 1),
  ('pm_mastercard', 'Mastercard', 'ماستركارد', '/uploads/pm-mastercard.png', 'network_international', 2),
  ('pm_apple_pay', 'Apple Pay', 'Apple Pay', '/uploads/pm-apple-pay.png', 'network_international', 3),
  ('pm_google_pay', 'Google Pay', 'Google Pay', '/uploads/pm-google-pay.png', 'network_international', 4),
  ('pm_samsung_pay', 'Samsung Pay', 'Samsung Pay', '/uploads/pm-samsung-pay.png', 'network_international', 5),
  ('pm_click_to_pay', 'Click to Pay', 'الدفع بنقرة (Click to Pay)', '/uploads/pm-click-to-pay.png', 'network_international', 6),
  ('pm_amex', 'American Express', 'أمريكان إكسبريس', '/uploads/pm-amex.png', 'network_international', 7),
  ('pm_unionpay', 'UnionPay', 'يونيون باي', '/uploads/pm-unionpay.png', 'network_international', 8),
  ('pm_cliq', 'CliQ', 'كليك CliQ', '/uploads/pm-cliq.png', 'network_international', 9),
  ('pm_paypal', 'PayPal', 'باي بال PayPal', '/uploads/pm-paypal.png', 'paypal', 10)
) AS v(id, name_en, name_ar, photo_url, provider_id, n)
WHERE NOT EXISTS (SELECT 1 FROM payment_methods pm WHERE pm.id = v.id OR lower(pm.name_en) = lower(v.name_en));

-- the countries: every launch market (not Venezuela, on hold) for the cards, wallets and PayPal; CliQ only Jordan.
-- Only for a method added above that has no countries yet.
INSERT INTO payment_method_countries (payment_method_id, country_code)
SELECT m.id, c.code
FROM (VALUES ('pm_visa'), ('pm_mastercard'), ('pm_apple_pay'), ('pm_google_pay'), ('pm_samsung_pay'), ('pm_click_to_pay'), ('pm_amex'), ('pm_unionpay'), ('pm_paypal')) AS m(id)
CROSS JOIN (VALUES ('SA'), ('AE'), ('OM'), ('KW'), ('BH'), ('QA'), ('JO'), ('BE'), ('BG'), ('HR'), ('CZ'), ('DK'), ('FI'), ('DE'), ('HU'), ('IE'), ('IT'), ('LV'), ('LT'), ('NL'), ('PL'), ('PT'), ('RO'), ('SK'), ('SI'), ('ES'), ('SE'), ('GB'), ('US'), ('MX'), ('PA'), ('DO'), ('AR'), ('BR'), ('CL'), ('EC'), ('PY'), ('PE'), ('UY')) AS c(code)
WHERE EXISTS (SELECT 1 FROM payment_methods pm WHERE pm.id = m.id)
  AND NOT EXISTS (SELECT 1 FROM payment_method_countries x WHERE x.payment_method_id = m.id)
ON CONFLICT DO NOTHING;

INSERT INTO payment_method_countries (payment_method_id, country_code)
SELECT 'pm_cliq', 'JO'
WHERE EXISTS (SELECT 1 FROM payment_methods WHERE id = 'pm_cliq')
  AND NOT EXISTS (SELECT 1 FROM payment_method_countries WHERE payment_method_id = 'pm_cliq')
ON CONFLICT DO NOTHING;
