-- model: staging.stg_order_lines
-- description: Website order lines as they stand now, without cancelled lines, delivery charges or anything that identifies the customer.
-- grain: one row per order line
-- depends: src.web__order_lines
select
  order_line_id,
  order_id,
  ordered_at,
  barcode,
  quantity,
  line_amount,
  discount_amount,
  vat_amount,
  cast(line_amount - discount_amount - vat_amount as decimal(18,2)) as net_amount,
  status,
  dispatched_date,
  returned_date
from src.web__order_lines
where status <> 'cancelled'
  and barcode <> 'DELIVERY'
