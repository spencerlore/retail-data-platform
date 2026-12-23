-- model: mart.fact_range_week
-- description: For each seasonal line, week by week: units delivered, units sold at full price and units sold on clearance. Added up from the start it gives full-price sell-through.
-- grain: one row per seasonal product per week something happened
-- depends: core.fact_po_line, core.fact_sales, core.dim_product, core.bridge_sku
with seasonal as (
  select
    d.product_key,
    min(b.supplier_key) as supplier_key
  from core.dim_product as d
  join core.bridge_sku as b
    on b.product_key = d.product_key
  where d.range <> 'Core'
  group by d.product_key
),
bought as (
  select
    cast(date_trunc('week', p.received_date) + interval 6 day as date) as week_ending,
    p.product_key,
    sum(p.qty_received) as units_bought
  from core.fact_po_line as p
  join seasonal as s
    on s.product_key = p.product_key
  where p.received_date is not null
  group by all
),
sold as (
  -- Staff purchases are neither: they are left out of both.
  select
    f.week_ending,
    f.product_key,
    sum(case when f.price_type = 'Full price' then f.units else 0 end) as units_sold_full_price,
    sum(case when f.price_type = 'Clearance' then f.units else 0 end) as units_sold_clearance
  from core.fact_sales as f
  join seasonal as s
    on s.product_key = f.product_key
  group by all
)
select
  coalesce(b.week_ending, o.week_ending) as week_ending,
  coalesce(b.product_key, o.product_key) as product_key,
  s.supplier_key,
  cast(coalesce(b.units_bought, 0) as double) as units_bought,
  round(coalesce(o.units_sold_full_price, 0), 6) as units_sold_full_price,
  round(coalesce(o.units_sold_clearance, 0), 6) as units_sold_clearance
from bought as b
full join sold as o
  on o.week_ending = b.week_ending
 and o.product_key = b.product_key
join seasonal as s
  on s.product_key = coalesce(b.product_key, o.product_key)
