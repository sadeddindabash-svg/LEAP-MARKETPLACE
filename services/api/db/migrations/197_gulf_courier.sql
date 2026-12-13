-- patch-gulf-courier: who pays shipping on Local sales and Saudi → Gulf orders.
--   Local sales: delivery inside the country is in the supplier's price (the buyer pays no delivery fee; localSales/price.js).
--   Saudi → Gulf: the supplier's VAT is kept in the price (the supplier is paid exactly the price they typed), and LEAP's courier collects the
--   parcel and LEAP pays it. The admin types the booking here; the courier's cost goes into Shipping costs (hub_parcel_costs) like a hub's.
UPDATE export_route_settings SET export_vat_off = false WHERE export_vat_off;
CREATE TABLE IF NOT EXISTS gulf_shipments (
  sub_order_id    integer PRIMARY KEY REFERENCES supplier_sub_orders (id) ON DELETE CASCADE,
  courier         text NOT NULL,
  tracking_number text NOT NULL,
  pickup_on       date NOT NULL,
  cost_amount     numeric(12, 2),                    -- what LEAP pays the courier (also in hub_parcel_costs), empty until known
  cost_currency   text,
  booked_at       timestamptz NOT NULL DEFAULT now(),
  booked_by       text REFERENCES users (id),
  updated_at      timestamptz,
  updated_by      text REFERENCES users (id)
);
