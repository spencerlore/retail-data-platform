-- Splitting a week across a month end must not gain or lose a penny. For each shop and week, net sales in
-- the fact against net sales in the product report. Returns the shop-weeks that differ.
with split as (
  select
    store_key,
    week_ending,
    sum(net_sales) as net_sales
  from core.fact_sales
  where store_key <> 'WEB'
  group by store_key, week_ending
),
reported as (
  select
    store_key,
    week_ending,
    sum(case when line_type = 'REFUND' then -net_amount else net_amount end) as net_sales
  from staging.stg_product_sales
  group by store_key, week_ending
)
select
  r.store_key,
  r.week_ending,
  r.net_sales as reported,
  s.net_sales as in_fact
from reported as r
left join split as s
  on s.store_key = r.store_key
 and s.week_ending = r.week_ending
cross join core.as_of as a
-- The week reporting starts in is cut short on purpose.
where r.week_ending - 6 >= a.history_from
  and s.net_sales is distinct from r.net_sales
order by r.store_key, r.week_ending
