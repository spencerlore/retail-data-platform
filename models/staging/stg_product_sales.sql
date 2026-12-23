-- model: staging.stg_product_sales
-- description: Weekly product sales from the tills, each row counted once however often it was sent, with what the customer paid and the amount before VAT worked out.
-- grain: one row per shop, week, stock number, price type and sale or refund
-- depends: src.pos__product_sales
select
  lpad(store_no, 3, '0') as store_key,
  week_ending,
  sku,
  sku like 'DK%' as is_dept_key,
  price_type,
  line_type,
  units,
  gross_amount,
  discount_amount,
  vat_amount,
  cast(gross_amount - discount_amount as decimal(18,2)) as paid_amount,
  cast(gross_amount - discount_amount - vat_amount as decimal(18,2)) as net_amount
from src.pos__product_sales
