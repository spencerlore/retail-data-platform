-- Book stock below zero is a line sold before it was booked in: there is nothing on the shelf, so units and
-- value are held at zero. Returns any position that still shows less than nothing.
select
  position_date,
  store_key,
  sku,
  on_hand_units,
  stock_cost
from mart.fact_stock_position
where on_hand_units < 0
   or stock_cost < 0
order by position_date, store_key, sku
