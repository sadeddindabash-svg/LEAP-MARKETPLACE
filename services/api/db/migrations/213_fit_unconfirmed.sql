-- patch-exact-fit: a part added from a supplier's file with a car but no years fits "all years" of that car only because nothing better was known.
-- Such a part is marked here: the buyer sees "years not given by the seller" instead of the green "Confirmed fit". Cleared when the supplier or an admin
-- picks the generation, or edits the part's car list.
ALTER TABLE products ADD COLUMN IF NOT EXISTS fit_unconfirmed boolean NOT NULL DEFAULT false;
