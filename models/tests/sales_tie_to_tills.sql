-- For each shop and week: what the product report says customers paid, against what the Z-reads say the
-- tills took for goods. The two come from different reports and never agree to the penny, but a gap of more
-- than 35 pounds means a file is missing, doubled or wrong. Returns the shop-weeks that are out.
with product_report as (
  select
    store_key,
    week_ending,
    sum(case when line_type = 'REFUND' then -paid_amount else paid_amount end) as paid
  from staging.stg_product_sales
  group by store_key, week_ending
),
z_reads as (
  select
    store_key,
    cast(date_trunc('week', trading_date) + interval 6 day as date) as week_ending,
    sum(takings) as takings
  from staging.stg_till_summary
  group by 1, 2
)
select
  p.store_key,
  p.week_ending,
  p.paid as product_report,
  z.takings as z_reads
from product_report as p
left join z_reads as z
  on z.store_key = p.store_key
 and z.week_ending = p.week_ending
where z.takings is null
   or abs(p.paid - z.takings) > 35
order by p.store_key, p.week_ending
