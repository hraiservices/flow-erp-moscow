-- Customer delete now checks and removes Business Flow items (instead of the old orders table).
-- Run in the Supabase SQL editor (after add_business_flow_module.sql).
CREATE OR REPLACE FUNCTION delete_customer_cascade(
  p_mobile TEXT
) RETURNS INTEGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_blocked        INTEGER;
  v_owed           INTEGER;
  v_invoices_owed  NUMERIC;
  v_issued_invoices INTEGER;
  v_count          INTEGER;
BEGIN
  IF p_mobile IS NULL OR p_mobile = '' THEN
    RAISE EXCEPTION 'Mobile is required';
  END IF;

  SELECT COUNT(*) INTO v_blocked
  FROM flow_items i JOIN flow_stages st ON st.id = i.stage_id WHERE i.customer_mobile = p_mobile AND st.is_final;

  IF v_blocked > 0 THEN
    RAISE EXCEPTION 'HAS_SETTLED_ORDERS: % delivered/paid order(s) exist — these are accounting records and cannot be deleted', v_blocked;
  END IF;

  -- Any invoice that has actually been issued (not a draft) is an accounting record, same
  -- rule as delivered/paid orders above.
  SELECT COUNT(*) INTO v_issued_invoices
  FROM sales_invoices WHERE customer_mobile = p_mobile AND doc_status <> 'draft';

  IF v_issued_invoices > 0 THEN
    RAISE EXCEPTION 'HAS_ISSUED_INVOICES: % invoice(s) have been issued to this customer — these are accounting records and cannot be deleted', v_issued_invoices;
  END IF;

  SELECT COALESCE(SUM(GREATEST(0, amount - advance)), 0) INTO v_owed
  FROM flow_items WHERE customer_mobile = p_mobile;

  IF v_owed > 0 THEN
    RAISE EXCEPTION 'HAS_OUTSTANDING_BALANCE: ₹% is still due on orders — settle or write off before deleting', v_owed;
  END IF;

  -- total − credits − payments, same derivation as deriveInvoiceBalance (src/lib/sales.ts) so
  -- this agrees with what the app itself would show as "outstanding" for these invoices.
  SELECT COALESCE(SUM(
    GREATEST(0, i.total - COALESCE(c.credited, 0)) - COALESCE(p.paid, 0)
  ), 0) INTO v_invoices_owed
  FROM sales_invoices i
  LEFT JOIN (SELECT invoice_id, SUM(amount) AS paid FROM sales_payments GROUP BY invoice_id) p ON p.invoice_id = i.id
  LEFT JOIN (SELECT invoice_id, SUM(total) AS credited FROM sales_credit_notes GROUP BY invoice_id) c ON c.invoice_id = i.id
  WHERE i.customer_mobile = p_mobile;

  IF v_invoices_owed > 0 THEN
    RAISE EXCEPTION 'HAS_OUTSTANDING_BALANCE: ₹% is still due on sales invoices — settle or write off before deleting', v_invoices_owed;
  END IF;

  -- Only draft invoices (never issued) survive to this point — safe to remove along with
  -- their (necessarily empty, since payments/credits can't exist without an amount owed
  -- already ruled out above) related rows.
  DELETE FROM sales_payments WHERE invoice_id IN (SELECT id FROM sales_invoices WHERE customer_mobile = p_mobile);
  DELETE FROM sales_credit_notes WHERE invoice_id IN (SELECT id FROM sales_invoices WHERE customer_mobile = p_mobile);
  DELETE FROM sales_invoices WHERE customer_mobile = p_mobile;

  DELETE FROM flow_items WHERE customer_mobile = p_mobile;
  GET DIAGNOSTICS v_count = ROW_COUNT;

  DELETE FROM customers WHERE id = 'CUST-' || p_mobile;

  RETURN v_count;
END;
$$;

