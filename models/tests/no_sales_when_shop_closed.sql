-- A shop cannot sell on a day it was not open. Returns product sales for a week that falls wholly before a
-- shop opened or after it closed, and Z-reads dated outside its trading dates.
select
  'product sales' as report,
  s.store_key,
  s.week_ending as day
from staging.stg_product_sales as s
join core.dim_store as d
  on d.store_key = s.store_key
where s.week_ending < d.opened_date
   or s.week_ending - 6 > d.closed_date
union all
select
  'z-read' as report,
  t.store_key,
  t.trading_date as day
from staging.stg_till_summary as t
join core.dim_store as d
  on d.store_key = t.store_key
where t.trading_date < d.opened_date
   or t.trading_date > d.closed_date
order by 1, 2, 3
