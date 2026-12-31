-- Payment ledger for Business Flow items: one row per payment received, so reports (Payments
-- Received, Payment Methods, Day Book) can show who paid what, when and how. The running total
-- is still kept on flow_items.advance; this table is the history behind it.
-- Run this in the Supabase SQL editor (after add_business_flow_module.sql).
CREATE TABLE IF NOT EXISTS flow_payments (
  id          UUID          DEFAULT gen_random_uuid() PRIMARY KEY,
  item_id     UUID          NOT NULL REFERENCES flow_items(id) ON DELETE CASCADE,
  amount      NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  method      TEXT          NOT NULL DEFAULT 'Cash',
  note        TEXT          NOT NULL DEFAULT '',
  paid_on     DATE          NOT NULL DEFAULT CURRENT_DATE,
  created_by  TEXT,
  created_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_flow_payments_item ON flow_payments (item_id, created_at);
CREATE INDEX IF NOT EXISTS idx_flow_payments_paid_on ON flow_payments (paid_on);

ALTER TABLE flow_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "authenticated_read" ON flow_payments FOR SELECT TO authenticated USING (true);
GRANT SELECT ON flow_payments TO authenticated;
GRANT ALL    ON flow_payments TO service_role;
