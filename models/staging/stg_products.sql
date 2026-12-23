-- model: staging.stg_products
-- description: The product file as it stands now, one row per stock number, with names tidied.
-- grain: one row per stock number
-- depends: src.stock__products
select
  sku,
  trim(description) as product_name,
  department,
  supplier_code,
  trim(supplier_name) as supplier_name,
  barcode,
  own_label = 'Y' as is_own_label,
  seasonal_range,
  vat_rate,
  status,
  replaces_sku,
  _seq as load_seq
from src.stock__products
