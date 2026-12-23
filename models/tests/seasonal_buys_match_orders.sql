-- Units bought for the seasonal ranges must be the units booked in on their purchase orders, no more and
-- no fewer. Returns a row when the two totals differ.
with booked_in as (
  select sum(p.qty_received) as units
  from core.fact_po_line as p
  join core.dim_product as d
    on d.product_key = p.product_key
  where d.range <> 'Core'
    and p.received_date is not null
),
in_fact as (
  select sum(units_bought) as units
  from mart.fact_range_week
)
select
  b.units as booked_in,
  f.units as in_fact
from booked_in as b
cross join in_fact as f
where b.units is distinct from f.units
