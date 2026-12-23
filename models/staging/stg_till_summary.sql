-- model: staging.stg_till_summary
-- description: Took gift cards and carrier bags off each day's Z-read, so takings means goods sold.
-- grain: one row per shop per day it traded
-- depends: src.pos__till_summary
select
  lpad(store_no, 3, '0') as store_key,
  trading_date,
  transactions,
  cast(takings - non_merchandise as decimal(18,2)) as takings,
  takings as z_read_total,
  non_merchandise,
  over_short,
  tills_reporting
from src.pos__till_summary
