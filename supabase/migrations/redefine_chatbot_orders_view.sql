-- The Copilot's order view now reads Business Flow items instead of the old `orders` table.
-- Same column names so every Copilot query keeps working; `status` is the item's stage name
-- ('delivered' / 'payment' once it reaches a final stage), and `tailor` is always NULL.
-- Run in the Supabase SQL editor (after add_business_flow_module.sql).
DROP VIEW IF EXISTS v_chatbot_orders;
CREATE VIEW v_chatbot_orders AS
SELECT
  i.number                         AS id,
  COALESCE(NULLIF(i.customer_name, ''), i.title) AS customer_name,
  i.customer_mobile                AS customer_mobile,
  i.created_at::date               AS in_date,
  i.due_date                       AS delivery_date,
  i.amount                         AS total,
  i.advance                        AS advance,
  GREATEST(0, i.amount - i.advance) AS balance,
  CASE WHEN s.is_final THEN (CASE WHEN s.is_paid THEN 'payment' ELSE 'delivered' END) ELSE s.name END AS status,
  NULL::text                       AS tailor,
  (NOT s.is_final AND i.due_date < CURRENT_DATE) AS is_overdue,
  GREATEST(0, CURRENT_DATE - i.due_date) AS days_overdue,
  i.created_at
FROM flow_items i
JOIN flow_stages s ON s.id = i.stage_id;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'chatbot_readonly') THEN
    GRANT SELECT ON v_chatbot_orders TO chatbot_readonly;
  END IF;
END $$;
