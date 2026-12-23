-- A day counts as like-for-like only when the shop traded that day and on the same weekday a year earlier.
-- Returns days flagged without a last-year figure, and days with one that are not flagged.
select
  trading_date,
  store_key,
  takings_ly,
  is_lfl
from mart.fact_shop_day
where is_lfl <> (takings_ly is not null)
order by trading_date, store_key
