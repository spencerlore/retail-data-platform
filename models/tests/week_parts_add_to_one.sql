-- The parts a week is split into must add up to the whole week. Returns the shop-weeks that do not.
select
  store_key,
  week_ending,
  sum(share_of_week) as shares,
  max(share_to_here) as last_share
from core.week_parts
group by store_key, week_ending
having abs(sum(share_of_week) - 1) > 0.000001
    or max(share_to_here) <> 1
order by store_key, week_ending
