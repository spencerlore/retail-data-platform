-- model: staging.stg_budget
-- description: Read the budget spreadsheet and turned its plain shop numbers (7) into the three digits the tills use (007).
-- grain: one row per shop per week
-- depends: src.sheets__budget
select
  lpad(cast(store_no as varchar), 3, '0') as store_key,
  week_commencing,
  cast(week_commencing + interval 6 day as date) as week_ending,
  budget_takings
from src.sheets__budget
