-- model: mart.fact_shop_day
-- description: Each shop's takings and customers for each day it traded, beside the same weekday a year earlier and that day's share of the week's budget. A day counts as like-for-like only when the shop traded on both.
-- grain: one row per shop per day it traded
-- depends: staging.stg_till_summary, staging.stg_budget, core.as_of
with budget_days as (
  select
    b.store_key,
    b.week_commencing,
    b.budget_takings,
    cast(b.week_commencing + to_days(cast(n.i as integer)) as date) as day
  from staging.stg_budget as b
  cross join range(7) as n(i)
),
weighted as (
  -- The budget for a week is spread over the days the shop traded, in proportion to the same days last year.
  -- Days still to come keep their share until they have been and gone.
  select
    d.store_key,
    d.week_commencing,
    d.day,
    d.budget_takings,
    case when t.store_key is not null or d.day > a.as_of_date then coalesce(ly.takings, 0) else 0 end as weight,
    case when t.store_key is not null or d.day > a.as_of_date then 1 else 0 end as counted
  from budget_days as d
  cross join core.as_of as a
  left join staging.stg_till_summary as t
    on t.store_key = d.store_key
   and t.trading_date = d.day
  left join staging.stg_till_summary as ly
    on ly.store_key = d.store_key
   and ly.trading_date = d.day - 364
),
running as (
  select
    store_key,
    day,
    budget_takings,
    sum(weight) over (partition by store_key, week_commencing) as week_weight,
    sum(weight) over (partition by store_key, week_commencing order by day) as weight_to_here,
    sum(counted) over (partition by store_key, week_commencing) as week_days,
    sum(counted) over (partition by store_key, week_commencing order by day) as days_to_here
  from weighted
),
shared as (
  -- A shop with no last year to go by gets an even share for each day.
  select
    store_key,
    day,
    budget_takings,
    case
      when week_weight > 0 then cast(weight_to_here as double) / week_weight
      when week_days > 0 then cast(days_to_here as double) / week_days
      else 0.0
    end as share_to_here
  from running
),
spread as (
  select
    store_key,
    day,
    cast(
      round(budget_takings * share_to_here, 2)
      - round(budget_takings * coalesce(lag(share_to_here) over (partition by store_key, date_trunc('week', day) order by day), 0.0), 2)
      as decimal(18,2)
    ) as budget_takings
  from shared
)
select
  t.trading_date,
  t.store_key,
  dayname(t.trading_date) as weekday,
  isodow(t.trading_date) as weekday_no,
  t.transactions,
  t.takings,
  ly.takings as takings_ly,
  ly.takings is not null as is_lfl,
  s.budget_takings
from staging.stg_till_summary as t
left join staging.stg_till_summary as ly
  on ly.store_key = t.store_key
 and ly.trading_date = t.trading_date - 364
left join spread as s
  on s.store_key = t.store_key
 and s.day = t.trading_date
-- The first year of Z-reads is only there to be last year. Reporting starts with the first whole month of product detail.
where t.trading_date >= (select history_from from core.as_of)
