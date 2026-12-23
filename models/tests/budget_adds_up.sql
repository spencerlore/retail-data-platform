-- Spreading a week of budget over its days must give back the week. Returns finished shop-weeks where the
-- days do not add up to the spreadsheet figure. The week reporting starts in is cut short and left out.
select
  b.store_key,
  b.week_commencing,
  b.budget_takings as in_spreadsheet,
  sum(f.budget_takings) as over_the_days
from staging.stg_budget as b
join mart.fact_shop_day as f
  on f.store_key = b.store_key
 and f.trading_date between b.week_commencing and b.week_ending
cross join core.as_of as a
where b.week_ending <= a.as_of_date
  and b.week_commencing >= a.history_from
group by b.store_key, b.week_commencing, b.budget_takings
having sum(f.budget_takings) <> b.budget_takings
order by b.store_key, b.week_commencing
