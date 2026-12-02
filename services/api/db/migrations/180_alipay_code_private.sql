-- 180 (patch-alipay-code-link): Alipay payment codes saved by their bare file name (a bug in patch-china-payouts) get their "private:" mark
-- back. The files are in services/api/private-uploads already; only the saved value changes. Safe to run twice.
UPDATE supplier_payout_methods
   SET alipay_qr_url = 'private:' || alipay_qr_url
 WHERE alipay_qr_url ~ '^[A-Za-z0-9_-][A-Za-z0-9._-]*\.[A-Za-z0-9]{2,5}$';
