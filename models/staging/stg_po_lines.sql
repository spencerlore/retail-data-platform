-- model: staging.stg_po_lines
-- description: Purchase order lines as they stand now, without cancelled lines, and with a flag on any due date that falls before its order date.
-- grain: one row per purchase order line
-- depends: src.stock__po_lines
select
  po_line_id,
  supplier_code,
  sku,
  deliver_to,
  order_date,
  due_date,
  received_date,
  qty_ordered,
  qty_received,
  status,
  due_date >= order_date as date_ok
from src.stock__po_lines
where status <> 'cancelled'
