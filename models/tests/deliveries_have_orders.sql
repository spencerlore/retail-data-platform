-- Every delivery belongs to a purchase order: goods are booked in against a line raised on or before that
-- day, for a product and a supplier that are known, and never for more than was ordered. Returns the lines
-- that break that.
select
  po_line_id,
  order_date,
  received_date,
  qty_ordered,
  qty_received
from core.fact_po_line
where received_date is not null
  and (
    received_date < order_date
    or qty_received <= 0
    or qty_received > qty_ordered
    or product_key is null
    or supplier_key is null
  )
order by po_line_id
