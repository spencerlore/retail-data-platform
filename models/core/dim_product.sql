-- model: core.dim_product
-- description: One row per product on the shelf, whatever stock numbers it has had, named as its newest stock number names it. Seven more rows stand for sales rung on a department key.
-- grain: one row per product, and one per department key
-- depends: staging.stg_products, core.bridge_sku
with newest as (
  select
    b.product_key,
    p.product_name,
    p.department,
    p.is_own_label,
    p.seasonal_range,
    p.status
  from staging.stg_products as p
  join core.bridge_sku as b
    on b.sku = p.sku
  qualify row_number() over (partition by b.product_key order by b.active_from desc, p.sku desc) = 1
)
select
  product_key,
  product_name,
  department,
  case when is_own_label then 'Own label' else 'Branded' end as brand_type,
  coalesce(seasonal_range, 'Core') as range,
  status,
  false as is_dept_key
from newest
union all
select
  k.product_key,
  'Department key ' || k.product_key as product_name,
  k.department,
  cast(null as varchar) as brand_type,
  cast(null as varchar) as range,
  'active' as status,
  true as is_dept_key
from (
  values
    ('DK01', 'Dog food'),
    ('DK02', 'Cat food'),
    ('DK03', 'Treats & chews'),
    ('DK04', 'Small animal'),
    ('DK05', 'Wild bird'),
    ('DK06', 'Accessories'),
    ('DK07', 'Seasonal')
) as k(product_key, department)
