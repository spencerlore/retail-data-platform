-- model: core.dim_store
-- description: Every place that sells: the shops from the shop list, and the website written in as one more.
-- grain: one row per shop, and one for the website
-- depends: staging.stg_stores
select
  store_key,
  store_name,
  region,
  format,
  'Shop' as channel,
  sq_ft,
  opened_date,
  closed_date
from staging.stg_stores
union all
select
  'WEB' as store_key,
  'Website' as store_name,
  '(not a shop)' as region,
  '(not a shop)' as format,
  'Online' as channel,
  cast(null as bigint) as sq_ft,
  cast(null as date) as opened_date,
  cast(null as date) as closed_date
