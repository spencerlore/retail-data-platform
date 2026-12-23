-- model: core.as_of
-- description: Noted the latest day there is data for, and the first day of the first whole month of product detail. Every model that needs to know what "today" is, or where reporting starts, reads it from here and never from a clock.
-- grain: one row
-- depends: staging.stg_till_summary, staging.stg_positions, staging.stg_product_sales
with detail as (
  select min(week_ending) - 6 as first_day
  from staging.stg_product_sales
)
select
  greatest(
    (select max(trading_date) from staging.stg_till_summary),
    (select max(position_date) from staging.stg_positions)
  ) as as_of_date,
  -- A month that starts part way through is left off the front, so every month and year reported is a whole one.
  case
    when day(first_day) = 1 then first_day
    else cast(date_trunc('month', first_day) + interval 1 month as date)
  end as history_from
from detail
