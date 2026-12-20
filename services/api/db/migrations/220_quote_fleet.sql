-- patch-quote-round2: a quotation can be for a fleet / car rental company (a sixth kind of payer). Safe to run twice.
ALTER TABLE quotations DROP CONSTRAINT IF EXISTS quotations_party_type_check;
ALTER TABLE quotations ADD CONSTRAINT quotations_party_type_check CHECK (party_type IN ('insurance', 'repair_shop', 'other_party', 'employer', 'fleet', 'other'));
