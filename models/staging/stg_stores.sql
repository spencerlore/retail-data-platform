-- model: staging.stg_stores
-- description: Read the shop list and wrote every shop number the same way, as three digits.
-- grain: one row per shop
-- depends: src.sheets__stores
select
  lpad(store_no, 3, '0') as store_key,
  trim(store_name) as store_name,
  region,
  format,
  sq_ft,
  opened_date,
  closed_date
from src.sheets__stores
