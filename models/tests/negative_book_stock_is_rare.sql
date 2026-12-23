-- Counts how often the stock system shows less than nothing. About one position in seventy is normal.
-- Returns the nights where it is more than four in a hundred, because then the book cannot be trusted.
select
  position_date,
  count(*) as positions,
  count(*) filter (where on_hand < 0) as below_zero
from staging.stg_positions
group by position_date
having count(*) filter (where on_hand < 0) > 0.04 * count(*)
order by position_date
