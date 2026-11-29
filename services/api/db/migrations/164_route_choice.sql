-- patch-route-choice: EVERY new order part waits for Leap to choose its route before the supplier sees it, whatever the supplier's country:
-- an inspection hub, or "Direct to buyer (photo check)". The supplier's answer time (Orders > Rules) starts when the route is chosen.
-- A part made with its route already known (a hub copied when Leap moves a part to another supplier) starts at once, as before.
-- Replaces the country rule of migrations 162 and 163. Orders already placed are not changed.
CREATE OR REPLACE FUNCTION set_sub_order_respond_by() RETURNS trigger AS $$
BEGIN
  IF NEW.status = 'pending' THEN
    IF NEW.hub_id IS NULL AND NOT coalesce(NEW.direct_ship, false) THEN
      NEW.awaiting_hub := true;
      NEW.respond_by := NULL;
    ELSE
      NEW.awaiting_hub := false;
      NEW.respond_by := now() + make_interval(hours => COALESCE((SELECT wait_hours FROM order_no_answer_rules WHERE id = 1), 24));
    END IF;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
