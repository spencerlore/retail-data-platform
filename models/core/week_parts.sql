-- model: core.week_parts
-- description: Split each trading week that runs across a month end into its two parts, in proportion to what the shop's tills took on each side, so weekly product sales can be reported by month.
-- grain: one row per shop, week and month the week touches
-- depends: staging.stg_product_sales, staging.stg_till_summary
with weeks as (
  select distinct
    store_key,
    week_ending
  from staging.stg_product_sales
),
days as (
  select
    store_key,
    cast(date_trunc('week', trading_date) + interval 6 day as date) as week_ending,
    least(cast(date_trunc('week', trading_date) + interval 6 day as date), last_day(trading_date)) as period_end,
    takings
  from staging.stg_till_summary
),
parts as (
  -- A week with no Z-read yet is kept whole.
  select
    w.store_key,
    w.week_ending,
    coalesce(d.period_end, w.week_ending) as period_end,
    coalesce(sum(d.takings), 0) as takings
  from weeks as w
  left join days as d
    on d.store_key = w.store_key
   and d.week_ending = w.week_ending
  group by w.store_key, w.week_ending, coalesce(d.period_end, w.week_ending)
),
shared as (
  select
    store_key,
    week_ending,
    period_end,
    takings,
    sum(takings) over (partition by store_key, week_ending) as week_takings,
    sum(takings) over (partition by store_key, week_ending order by period_end) as takings_to_here,
    count(*) over (partition by store_key, week_ending) as parts_in_week,
    row_number() over (partition by store_key, week_ending order by period_end) as part_no
  from parts
),
placed as (
  select
    store_key,
    week_ending,
    period_end,
    case
      when week_takings > 0 then cast(takings as double) / week_takings
      else 1.0 / parts_in_week
    end as share_of_week,
    -- The last part always reaches exactly 1, so the parts of an amount add back to the amount.
    case
      when part_no = parts_in_week then 1.0
      when week_takings > 0 then cast(takings_to_here as double) / week_takings
      else cast(part_no as double) / parts_in_week
    end as share_to_here
  from shared
)
select
  store_key,
  week_ending,
  period_end,
  share_of_week,
  coalesce(lag(share_to_here) over (partition by store_key, week_ending order by period_end), 0.0) as share_before,
  share_to_here
from placed
