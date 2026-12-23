-- model: core.bridge_sku
-- description: Matched every stock number to the product it is. A product that changed supplier got a new number, so the old and new numbers are linked, by the number written on the new row or by the barcode they share.
-- grain: one row per stock number
-- depends: staging.stg_products, staging.stg_price_history
with first_price as (
  select
    sku,
    min(effective_date) as first_priced
  from staging.stg_price_history
  group by sku
),
numbers as (
  select
    p.sku,
    p.supplier_code,
    p.barcode,
    p.status,
    p.replaces_sku,
    f.first_priced
  from staging.stg_products as p
  left join first_price as f
    on f.sku = p.sku
),
linked as (
  -- The stock number each one took over from, if any: the one it names, or else an older, discontinued
  -- number with the same barcode.
  select
    n.sku,
    coalesce(n.replaces_sku, o.sku) as previous_sku
  from numbers as n
  left join numbers as o
    on n.replaces_sku is null
   and o.barcode = n.barcode
   and o.sku <> n.sku
   and o.status = 'discontinued'
   and o.first_priced < n.first_priced
)
select
  n.sku,
  coalesce(two_back.previous_sku, one_back.previous_sku, n.sku) as product_key,
  n.supplier_code as supplier_key,
  n.barcode,
  n.first_priced as active_from,
  cast(after.first_priced - interval 1 day as date) as active_to
from numbers as n
join linked as one_back
  on one_back.sku = n.sku
left join linked as two_back
  on two_back.sku = one_back.previous_sku
left join linked as next_one
  on next_one.previous_sku = n.sku
left join numbers as after
  on after.sku = next_one.sku
