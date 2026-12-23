-- model: core.fact_sales
-- description: Every sale and refund, shop and website together, before VAT: what it brought in, what the goods cost and what was given away on clearance. Weeks that cross a month end are split so the figures add up by month as well as by week.
-- grain: one row per week part, selling location, stock number, price type and sale or refund
-- depends: staging.stg_product_sales, staging.stg_order_lines, core.bridge_sku, core.product_price, core.week_parts, core.dim_product, core.as_of
with till as (
  select
    s.store_key,
    s.week_ending,
    s.sku,
    s.is_dept_key,
    case when s.is_dept_key then s.sku else b.product_key end as product_key,
    b.supplier_key,
    -- The tills do not mark clearance. A full-price sale made under a clearance price is one.
    case
      when s.price_type = 'PROMO' then 'Promotion'
      when s.price_type = 'STAFF' then 'Staff'
      when pp.is_clearance then 'Clearance'
      else 'Full price'
    end as price_type,
    case when s.line_type = 'REFUND' then 'Refund' else 'Sale' end as line_type,
    case when s.line_type = 'REFUND' then -1 else 1 end as sign,
    s.units,
    s.net_amount,
    pp.retail_ex_vat,
    pp.full_price_ex_vat,
    pp.cost_price
  from staging.stg_product_sales as s
  left join core.bridge_sku as b
    on b.sku = s.sku
  left join core.product_price as pp
    on pp.sku = s.sku
   and s.week_ending between pp.valid_from and pp.valid_to
),
department_margin as (
  -- What each department makes on the lines that were scanned. Sales rung on its department key are
  -- taken to make the same.
  select
    d.department,
    1 - sum(t.sign * t.units * t.cost_price) / sum(t.sign * t.net_amount) as margin_rate
  from till as t
  join core.dim_product as d
    on d.product_key = t.product_key
  where not t.is_dept_key
  group by d.department
),
till_weeks as (
  select
    t.store_key,
    t.week_ending,
    t.product_key,
    t.sku,
    t.supplier_key,
    t.price_type,
    t.line_type,
    t.is_dept_key,
    cast(t.sign * t.units as double) as units,
    t.sign * t.net_amount as net_sales,
    case
      when t.price_type = 'Clearance' then t.sign * t.units * (t.full_price_ex_vat - t.retail_ex_vat)
    end as markdown_value,
    case
      when t.is_dept_key then round(t.sign * t.net_amount * (1 - m.margin_rate), 2)
      else t.sign * t.units * t.cost_price
    end as cost
  from till as t
  left join core.dim_product as d
    on d.product_key = t.product_key
   and t.is_dept_key
  left join department_margin as m
    on m.department = d.department
),
till_parts as (
  -- Each amount is cut at the month end. Rounding the running share, not each piece, keeps the pieces
  -- adding up to the whole.
  select
    p.period_end,
    w.week_ending,
    w.store_key,
    w.product_key,
    w.sku,
    w.supplier_key,
    w.price_type,
    w.line_type,
    w.is_dept_key,
    w.units * p.share_of_week as units,
    round(w.net_sales * p.share_to_here, 2) - round(w.net_sales * p.share_before, 2) as net_sales,
    round(w.markdown_value * p.share_to_here, 2) - round(w.markdown_value * p.share_before, 2) as markdown_value,
    round(w.cost * p.share_to_here, 2) - round(w.cost * p.share_before, 2) as cost
  from till_weeks as w
  join core.week_parts as p
    on p.store_key = w.store_key
   and p.week_ending = w.week_ending
),
web_lines as (
  -- A website line counts on the day it was dispatched. One that came back is a refund on the day it came back.
  select
    barcode,
    dispatched_date as sale_date,
    'Sale' as line_type,
    1 as sign,
    quantity,
    net_amount,
    discount_amount
  from staging.stg_order_lines
  where dispatched_date is not null
  union all
  select
    barcode,
    returned_date as sale_date,
    'Refund' as line_type,
    -1 as sign,
    quantity,
    net_amount,
    discount_amount
  from staging.stg_order_lines
  where returned_date is not null
),
web_dated as (
  select
    least(cast(date_trunc('week', sale_date) + interval 6 day as date), last_day(sale_date)) as period_end,
    cast(date_trunc('week', sale_date) + interval 6 day as date) as week_ending,
    barcode,
    sale_date,
    line_type,
    sign,
    quantity,
    net_amount,
    discount_amount
  from web_lines
),
web_parts as (
  -- The website knows barcodes, not stock numbers. A line takes the stock number that was live the day it went out.
  select
    l.period_end,
    l.week_ending,
    'WEB' as store_key,
    b.product_key,
    b.sku,
    b.supplier_key,
    case
      when pp.is_clearance then 'Clearance'
      when l.discount_amount > 0 then 'Promotion'
      else 'Full price'
    end as price_type,
    l.line_type,
    false as is_dept_key,
    cast(sum(l.sign * l.quantity) as double) as units,
    sum(l.sign * l.net_amount) as net_sales,
    sum(case when pp.is_clearance then l.sign * l.quantity * (pp.full_price_ex_vat - pp.retail_ex_vat) end) as markdown_value,
    sum(l.sign * l.quantity * pp.cost_price) as cost
  from web_dated as l
  join core.bridge_sku as b
    on b.barcode = l.barcode
   and l.sale_date >= b.active_from
   and l.sale_date <= coalesce(b.active_to, date '9999-12-31')
  left join core.product_price as pp
    on pp.sku = b.sku
   and l.week_ending between pp.valid_from and pp.valid_to
  -- The week closes on Monday for every channel: nothing past the latest week the tills have sent.
  where l.week_ending <= (select max(week_ending) from staging.stg_product_sales)
  group by all
),
together as (
  select * from till_parts
  union all
  select * from web_parts
)
select
  period_end,
  week_ending,
  store_key,
  product_key,
  sku,
  supplier_key,
  price_type,
  line_type,
  units,
  cast(net_sales as decimal(18,2)) as net_sales,
  cast(markdown_value as decimal(18,2)) as markdown_value,
  cast(cost as decimal(18,2)) as cost,
  cast(net_sales as decimal(18,2)) - cast(cost as decimal(18,2)) as gross_margin,
  is_dept_key
from together
cross join core.as_of as a
-- Reporting starts with the first whole month.
where period_end >= a.history_from
