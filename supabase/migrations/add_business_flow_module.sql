-- Business Flow: owner-defined flows and stages, replacing the fixed order stages.
-- Run once in the Supabase SQL editor. Writes go through the API (service role); the app reads
-- these tables directly as the signed-in user, so authenticated users get SELECT only.

CREATE TABLE IF NOT EXISTS business_flows (
  id          UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  name        TEXT        NOT NULL,
  description TEXT        NOT NULL DEFAULT '',
  template    TEXT        NOT NULL DEFAULT 'blank',
  position    INT         NOT NULL DEFAULT 0,
  -- Reserved for custom fields (phase 2): [{key,label,type,required,options}]
  field_defs  JSONB       NOT NULL DEFAULT '[]',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS flow_stages (
  id              UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  flow_id         UUID    NOT NULL REFERENCES business_flows(id) ON DELETE CASCADE,
  name            TEXT    NOT NULL,
  position        INT     NOT NULL,
  color           TEXT    NOT NULL DEFAULT '#6366f1',
  is_final        BOOLEAN NOT NULL DEFAULT FALSE,  -- work is finished (stops "late" alerts)
  is_paid         BOOLEAN NOT NULL DEFAULT FALSE,  -- payment is complete at this stage
  counts_as_late  BOOLEAN NOT NULL DEFAULT TRUE,
  -- Reserved for per-stage automations (phase 2)
  automations     JSONB   NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS idx_flow_stages_flow ON flow_stages (flow_id, position);

CREATE TABLE IF NOT EXISTS flow_items (
  id              UUID          DEFAULT gen_random_uuid() PRIMARY KEY,
  flow_id         UUID          NOT NULL REFERENCES business_flows(id) ON DELETE RESTRICT,
  stage_id        UUID          NOT NULL REFERENCES flow_stages(id) ON DELETE RESTRICT,
  number          TEXT          NOT NULL UNIQUE,
  title           TEXT          NOT NULL,
  customer_name   TEXT          NOT NULL DEFAULT '',
  customer_mobile TEXT          NOT NULL DEFAULT '',
  amount          NUMERIC(12,2) NOT NULL DEFAULT 0,
  advance         NUMERIC(12,2) NOT NULL DEFAULT 0,
  due_date        DATE,
  assigned_to     TEXT          NOT NULL DEFAULT '',
  notes           TEXT          NOT NULL DEFAULT '',
  fields          JSONB         NOT NULL DEFAULT '{}',
  created_by      TEXT,
  created_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_flow_items_flow_stage ON flow_items (flow_id, stage_id);
CREATE INDEX IF NOT EXISTS idx_flow_items_due ON flow_items (due_date);

CREATE TABLE IF NOT EXISTS flow_item_history (
  id            UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  item_id       UUID        NOT NULL REFERENCES flow_items(id) ON DELETE CASCADE,
  from_stage_id UUID,
  to_stage_id   UUID        NOT NULL,
  changed_by    TEXT,
  changed_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_flow_history_item ON flow_item_history (item_id, changed_at);

ALTER TABLE business_flows     ENABLE ROW LEVEL SECURITY;
ALTER TABLE flow_stages        ENABLE ROW LEVEL SECURITY;
ALTER TABLE flow_items         ENABLE ROW LEVEL SECURITY;
ALTER TABLE flow_item_history  ENABLE ROW LEVEL SECURITY;

CREATE POLICY "authenticated_read" ON business_flows    FOR SELECT TO authenticated USING (true);
CREATE POLICY "authenticated_read" ON flow_stages       FOR SELECT TO authenticated USING (true);
CREATE POLICY "authenticated_read" ON flow_items        FOR SELECT TO authenticated USING (true);
CREATE POLICY "authenticated_read" ON flow_item_history FOR SELECT TO authenticated USING (true);

GRANT SELECT ON business_flows, flow_stages, flow_items, flow_item_history TO authenticated;
GRANT ALL    ON business_flows, flow_stages, flow_items, flow_item_history TO service_role;
