-- OPTIONAL, DESTRUCTIVE — run only after you are sure nothing you need is left in the old order
-- tables (the app no longer reads or writes any of them). Run these first, in this order:
--   1. add_business_flow_module.sql   2. add_flow_payments.sql
--   3. redefine_chatbot_orders_view.sql   4. switch_customer_delete_to_flow.sql
-- Old tailoring orders, their payments, expenses and media are NOT migrated to Business Flow.
DROP TABLE IF EXISTS order_payments CASCADE;
DROP TABLE IF EXISTS order_expenses CASCADE;
DROP TABLE IF EXISTS orders CASCADE;
