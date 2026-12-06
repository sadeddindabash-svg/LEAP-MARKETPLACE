-- 185: simpler flags (patch-flags-simple). Safe to run twice.
-- A hub flag is answered ONCE by the supplier (a fault or not; the part: back / discarded; the buyer: replacement by a date / refund),
-- decided by Leap in one step (or by the flag rules), and the rest follows by itself. Flags from before keep the old steps (flag_flow null).
ALTER TABLE return_cases ADD COLUMN IF NOT EXISTS flag_flow text;
ALTER TABLE return_cases ADD COLUMN IF NOT EXISTS supplier_part_choice text;
ALTER TABLE return_cases ADD COLUMN IF NOT EXISTS supplier_buyer_choice text;
ALTER TABLE return_cases ADD COLUMN IF NOT EXISTS supplier_replace_eta date;
ALTER TABLE return_cases ADD COLUMN IF NOT EXISTS flag_rule_done_at timestamptz;
ALTER TABLE return_cases ADD COLUMN IF NOT EXISTS flag_rule_notified_at timestamptz;
ALTER TABLE fault_cases ADD COLUMN IF NOT EXISTS part_action text;
ALTER TABLE fault_cases ADD COLUMN IF NOT EXISTS decided_by_rule text;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'return_cases_flag_flow_check') THEN
    ALTER TABLE return_cases ADD CONSTRAINT return_cases_flag_flow_check CHECK (flag_flow IS NULL OR flag_flow IN ('simple'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'return_cases_supplier_part_choice_check') THEN
    ALTER TABLE return_cases ADD CONSTRAINT return_cases_supplier_part_choice_check CHECK (supplier_part_choice IS NULL OR supplier_part_choice IN ('back', 'discard'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'return_cases_supplier_buyer_choice_check') THEN
    ALTER TABLE return_cases ADD CONSTRAINT return_cases_supplier_buyer_choice_check CHECK (supplier_buyer_choice IS NULL OR supplier_buyer_choice IN ('replace', 'refund'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fault_cases_part_action_check') THEN
    ALTER TABLE fault_cases ADD CONSTRAINT fault_cases_part_action_check CHECK (part_action IS NULL OR part_action IN ('back', 'discard', 'keep'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fault_cases_decided_by_rule_check') THEN
    ALTER TABLE fault_cases ADD CONSTRAINT fault_cases_decided_by_rule_check CHECK (decided_by_rule IS NULL OR decided_by_rule IN ('supplier_agreed', 'no_answer'));
  END IF;
END $$;

-- "keep at the hub": the part never leaves, so the hub's part of the case is done at once
ALTER TABLE fault_cases DROP CONSTRAINT IF EXISTS fault_cases_hub_return_check;
ALTER TABLE fault_cases ADD CONSTRAINT fault_cases_hub_return_check CHECK (hub_return IS NULL OR hub_return IN ('returned', 'discarded', 'kept'));

CREATE TABLE IF NOT EXISTS flag_rules (
  id integer PRIMARY KEY DEFAULT 1,
  answer_hours integer NOT NULL DEFAULT 24,
  on_no_answer text NOT NULL DEFAULT 'ask',
  on_agree text NOT NULL DEFAULT 'auto',
  cheap_discard_usd numeric(10,2) NOT NULL DEFAULT 5,
  tell text NOT NULL DEFAULT 'daily',
  last_summary_at timestamptz,
  updated_at timestamptz,
  updated_by text
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'flag_rules_one_row') THEN ALTER TABLE flag_rules ADD CONSTRAINT flag_rules_one_row CHECK (id = 1); END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'flag_rules_answer_hours_check') THEN ALTER TABLE flag_rules ADD CONSTRAINT flag_rules_answer_hours_check CHECK (answer_hours BETWEEN 4 AND 72); END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'flag_rules_on_no_answer_check') THEN ALTER TABLE flag_rules ADD CONSTRAINT flag_rules_on_no_answer_check CHECK (on_no_answer IN ('ask', 'fault_refund')); END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'flag_rules_on_agree_check') THEN ALTER TABLE flag_rules ADD CONSTRAINT flag_rules_on_agree_check CHECK (on_agree IN ('auto', 'ask')); END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'flag_rules_cheap_check') THEN ALTER TABLE flag_rules ADD CONSTRAINT flag_rules_cheap_check CHECK (cheap_discard_usd BETWEEN 0 AND 200); END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'flag_rules_tell_check') THEN ALTER TABLE flag_rules ADD CONSTRAINT flag_rules_tell_check CHECK (tell IN ('every', 'daily', 'fail')); END IF;
END $$;
INSERT INTO flag_rules (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
