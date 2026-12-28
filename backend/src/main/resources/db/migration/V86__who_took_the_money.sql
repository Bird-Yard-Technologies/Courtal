-- Who took or gave back the money, for when a payment is disputed (COURTAL-427). Null for lines written before this.
ALTER TABLE court_money ADD COLUMN taken_by UUID REFERENCES users (id) ON DELETE SET NULL;
