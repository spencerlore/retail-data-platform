-- model: core.fact_po_line
-- description: Every purchase order line with whether it came on time and in full, and how long it took. A line still outstanding is counted as waiting up to the latest day there is data for.
-- grain: one row per purchase order line
-- depends: staging.stg_po_lines, core.bridge_sku, core.as_of
select
  p.po_line_id,
  p.order_date,
  p.due_date,
  p.received_date,
  p.supplier_code as supplier_key,
  b.product_key,
  case p.deliver_to
    when 'N' then 'North drop'
    when 'C' then 'Central drop'
    when 'K' then 'Coast drop'
    else 'Web warehouse'
  end as deliver_to,
  p.qty_ordered,
  p.qty_received,
  p.date_ok,
  p.due_date <= a.as_of_date as is_due,
  case
    when p.received_date <= p.due_date and p.qty_received >= p.qty_ordered then 1.0
    else 0.0
  end as otif_flag,
  case
    when p.due_date <= a.as_of_date
     and not coalesce(p.received_date <= p.due_date and p.qty_received >= p.qty_ordered, false) then 1
    else 0
  end as late_flag,
  date_diff('day', p.order_date, coalesce(p.received_date, a.as_of_date)) as lead_time_days
from staging.stg_po_lines as p
cross join core.as_of as a
left join core.bridge_sku as b
  on b.sku = p.sku
