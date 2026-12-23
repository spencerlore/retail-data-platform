-- A due date before its order date is a keying slip. Those lines are flagged and left out of on-time and
-- lead-time figures. Returns a row if more than two in a hundred lines are like that, because then the
-- figures rest on too little.
select
  count(*) as order_lines,
  count(*) filter (where not date_ok) as bad_due_dates
from core.fact_po_line
having count(*) filter (where not date_ok) > 0.02 * count(*)
