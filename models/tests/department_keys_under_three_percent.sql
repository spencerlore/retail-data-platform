-- Sales rung on a department key cannot be tied to a product, so they are given their department's
-- average margin. That is fair at one or two percent of a shop's week. Returns the shop-weeks where more
-- than three percent went through the keys.
select
  store_key,
  week_ending,
  sum(case when is_dept_key then paid_amount else 0 end) as on_keys,
  sum(paid_amount) as all_sales
from staging.stg_product_sales
where line_type = 'SALE'
group by store_key, week_ending
having sum(case when is_dept_key then paid_amount else 0 end) > 0.03 * sum(paid_amount)
order by store_key, week_ending
