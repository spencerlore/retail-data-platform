-- model: mart.fact_stock_position
-- description: What was on the shelf at every place on every Sunday night, and on each night since the last one: units, what they cost, whether the line was out, how fast it normally sells and what a week without it loses.
-- grain: one row per night kept, place and stock number
-- depends: staging.stg_positions, staging.stg_products, core.bridge_sku, core.product_price, core.fact_sales
with last_sunday as (
  select max(position_date) as day
  from staging.stg_positions
  where isodow(position_date) = 7
),
kept as (
  -- The stock system keeps Sunday nights for ever and other nights for a week. So does this.
  select p.*
  from staging.stg_positions as p
  cross join last_sunday as s
  where isodow(p.position_date) = 7
     or p.position_date > s.day
),
positions as (
  select
    k.position_date,
    k.store_key,
    b.product_key,
    k.sku,
    b.supplier_key,
    k.is_ranged and pr.status = 'active' as is_ranged,
    isodow(k.position_date) = 7 as is_week_end,
    k.on_hand,
    -- The Sunday the rate of sale is worked out as of: that night if it is one, else the one before.
    cast(k.position_date - to_days(cast(isodow(k.position_date) % 7 as integer)) as date) as rate_sunday,
    pp.cost_price,
    pp.full_price_ex_vat
  from kept as k
  join core.bridge_sku as b
    on b.sku = k.sku
  join staging.stg_products as pr
    on pr.sku = k.sku
  left join core.product_price as pp
    on pp.sku = k.sku
   and k.position_date between pp.valid_from and pp.valid_to
),
weekly_units as (
  -- By product, not stock number, so a renumbered line keeps the demand of the number it replaced.
  select
    store_key,
    product_key,
    week_ending,
    sum(units) as units
  from core.fact_sales
  where line_type = 'Sale'
  group by store_key, product_key, week_ending
),
sunday_gaps as (
  select
    store_key,
    product_key,
    position_date,
    max(case when is_ranged and on_hand <= 0 then 1 else 0 end) as was_out
  from positions
  where is_week_end
  group by store_key, product_key, position_date
),
whole_weeks as (
  -- A week counts towards the rate only if the line was in stock at both ends of it. A week it spent
  -- partly off the shelf says nothing about how fast it sells.
  select
    store_key,
    product_key,
    position_date as week_ending,
    was_out = 0
      and coalesce(lag(was_out) over (partition by store_key, product_key order by position_date), 0) = 0 as in_stock_all_week
  from sunday_gaps
),
rated as (
  -- Units a day over the four weeks before the week of the position, leaving out weeks it was out.
  select
    p.position_date,
    p.store_key,
    p.sku,
    sum(case when w.in_stock_all_week then coalesce(u.units, 0) end)
      / nullif(7.0 * count(case when w.in_stock_all_week then 1 end), 0) as rate,
    coalesce(sum(u.units), 0) / 28.0 as plain_rate
  from positions as p
  cross join (values (7), (14), (21), (28)) as back(days)
  left join whole_weeks as w
    on w.store_key = p.store_key
   and w.product_key = p.product_key
   and w.week_ending = p.rate_sunday - back.days
  left join weekly_units as u
    on u.store_key = p.store_key
   and u.product_key = p.product_key
   and u.week_ending = p.rate_sunday - back.days
  group by p.position_date, p.store_key, p.sku
),
flagged as (
  select
    p.*,
    r.rate,
    r.plain_rate,
    case when p.is_ranged and p.on_hand <= 0 then 1.0 else 0.0 end as out_flag
  from positions as p
  join rated as r
    on r.position_date = p.position_date
   and r.store_key = p.store_key
   and r.sku = p.sku
),
carried as (
  -- While a line is out it sells nothing, so its rate is the one it had the last Sunday it was in stock.
  -- The same goes for a line just back on the shelf, with no whole week behind it yet.
  select
    *,
    coalesce(
      case when out_flag = 0 then rate end,
      last_value(case when out_flag = 0 and is_week_end then rate end ignore nulls) over (
        partition by store_key, product_key
        order by position_date, sku
        rows between unbounded preceding and current row
      ),
      plain_rate
    ) as rate_of_sale
  from flagged
)
select
  position_date,
  store_key,
  product_key,
  sku,
  supplier_key,
  is_ranged,
  is_week_end,
  -- Book stock below zero is a line sold before it was booked in. There is nothing on the shelf.
  greatest(on_hand, 0) as on_hand_units,
  cast(greatest(on_hand, 0) * cost_price as decimal(18,2)) as stock_cost,
  case when on_hand > 0 then 1.0 else 0.0 end as in_stock_flag,
  out_flag,
  rate_of_sale,
  cast(case when is_ranged then rate_of_sale * 7 * cost_price else 0 end as decimal(18,2)) as cost_rate_week,
  -- An estimate, on the position for Sunday night: out that night counts as out all week.
  cast(case when is_week_end and out_flag = 1 then rate_of_sale * 7 * full_price_ex_vat end as decimal(18,2)) as lost_sales_est
from carried
