-- model: core.dim_supplier
-- description: One row per supplier. The product file spells some of them several ways, so the name is taken from the row keyed most recently.
-- grain: one row per supplier
-- depends: staging.stg_products
select
  supplier_code as supplier_key,
  supplier_name
from staging.stg_products
qualify row_number() over (partition by supplier_code order by load_seq desc) = 1
