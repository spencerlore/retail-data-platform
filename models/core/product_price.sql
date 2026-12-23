-- model: core.product_price
-- description: Each stock number's price before VAT and its cost for every stretch of time, and whether that price was a clearance price. VAT is taken off at the line's own rate, because wild bird food carries none.
-- grain: one row per stock number per price period
-- depends: staging.stg_price_history, staging.stg_products
with priced as (
  select
    h.sku,
    h.effective_date,
    h.cost_price,
    h.reason,
    cast(round(h.retail_price / (1 + p.vat_rate), 2) as decimal(18,2)) as retail_ex_vat
  from staging.stg_price_history as h
  join staging.stg_products as p
    on p.sku = h.sku
)
select
  sku,
  effective_date as valid_from,
  coalesce(
    cast(lead(effective_date) over (partition by sku order by effective_date) - interval 1 day as date),
    date '9999-12-31'
  ) as valid_to,
  retail_ex_vat,
  last_value(case when reason <> 'clearance' then retail_ex_vat end ignore nulls) over (
    partition by sku
    order by effective_date
    rows between unbounded preceding and current row
  ) as full_price_ex_vat,
  cost_price,
  reason = 'clearance' as is_clearance
from priced
