-- model: staging.stg_positions
-- description: Nightly book stock with the stock system's location codes (L7, DC1) turned into shop numbers (007) and the website.
-- grain: one row per night, location and stock number
-- depends: src.stock__positions
select
  position_date,
  case
    when location_code = 'DC1' then 'WEB'
    else lpad(substr(location_code, 2), 3, '0')
  end as store_key,
  sku,
  on_hand,
  ranged = 'Y' as is_ranged
from src.stock__positions
