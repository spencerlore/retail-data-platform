-- Every shop that is open should have a Z-read for the latest day any shop has one. Returns the shops that
-- are missing theirs.
with latest as (
  select max(trading_date) as day
  from staging.stg_till_summary
)
select
  d.store_key,
  d.store_name,
  l.day as missing_day
from core.dim_store as d
cross join latest as l
where d.channel = 'Shop'
  and d.opened_date <= l.day
  and (d.closed_date is null or d.closed_date >= l.day)
  and not exists (
    select 1
    from staging.stg_till_summary as t
    where t.store_key = d.store_key
      and t.trading_date = l.day
  )
order by d.store_key
