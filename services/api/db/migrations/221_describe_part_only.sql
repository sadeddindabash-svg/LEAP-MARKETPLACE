-- patch-describe-part-only: a product's description is only about the part (what it is, what it does, which car it is made for).
-- This removes, from every saved description (live products too), the sentences Leap's automatic writer used to add:
-- "the seller gave no model years…", "please compare / match the OE number…", "OE number X.", the Leap hub check, "ships from China with
-- tracking" and "listed on Leap by a checked supplier" (English and Arabic). A text that becomes shorter than 100 characters gets one
-- sentence about the part. Safe to run twice: the second time nothing matches.
WITH c AS (
  SELECT id,
    btrim(regexp_replace(regexp_replace(
      replace(replace(replace(replace(replace(replace(replace(coalesce(description, ''),
        'The seller gave no model years, so please check that the OE number matches your car.', ''),
        'Please compare the OE number with your old part before ordering.', ''),
        'Please match the OE number with your old part.', ''),
        'Every order is checked at the Leap hub before it ships.', ''),
        'Checked at the Leap hub before it ships.', ''),
        'Ships from China with tracking.', ''),
        'This part is listed on Leap by a checked supplier.', ''),
      '\s*OE number \S+\.', '', 'g'), '\s{2,}', ' ', 'g')) AS en
  FROM products
  WHERE description ~ '(model years, so please check|compare the OE number|match the OE number|Leap hub before it ships|Ships from China with tracking|listed on Leap by a checked supplier|OE number \S+\.)'
)
UPDATE products p
SET description = CASE WHEN length(c.en) BETWEEN 1 AND 99 THEN c.en || ' This part is a direct replacement for the original and fits in its place.' ELSE c.en END
FROM c WHERE p.id = c.id;

WITH c AS (
  SELECT id,
    btrim(regexp_replace(
      replace(replace(replace(replace(replace(replace(replace(coalesce(description_ar, ''),
        'لم يحدد البائع سنوات الصنع، لذا يرجى التأكد من مطابقة رقم OE لسيارتك.', ''),
        'يرجى مطابقة رقم القطعة الأصلي مع القطعة القديمة قبل الطلب.', ''),
        'يرجى مطابقة رقم القطعة الأصلي مع القطعة القديمة.', ''),
        'يتم فحص كل طلب في مركز ليب قبل الشحن.', ''),
        'يتم فحصه في مركز ليب قبل الشحن.', ''),
        'يُشحن من الصين مع رقم تتبع.', ''),
        'هذه القطعة معروضة على ليب من مورّد موثّق.', ''),
      '\s{2,}', ' ', 'g')) AS ar
  FROM products
  WHERE description_ar ~ '(لم يحدد البائع سنوات الصنع|يرجى مطابقة رقم القطعة الأصلي|في مركز ليب قبل الشحن|يُشحن من الصين مع رقم تتبع|معروضة على ليب من مورّد موثّق)'
)
UPDATE products p
SET description_ar = CASE WHEN length(c.ar) BETWEEN 1 AND 99 THEN c.ar || ' هذه القطعة بديل مباشر للقطعة الأصلية وتُركّب في مكانها.' ELSE c.ar END
FROM c WHERE p.id = c.id;
