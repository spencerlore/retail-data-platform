-- model: staging.stg_price_history
-- description: Every price a stock number has had. Where a price was keyed wrong and corrected, only the correction is kept.
-- grain: one row per stock number per date a price took effect
-- depends: src.stock__price_history
select
  sku,
  effective_date,
  retail_price,
  cost_price,
  reason
from src.stock__price_history
qualify row_number() over (partition by sku, effective_date order by entered_at desc) = 1
