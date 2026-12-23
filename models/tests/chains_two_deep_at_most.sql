-- A product is one stock number, or two when it has changed supplier once. Returns any product with more,
-- which would mean the matching has joined two different products.
select
  product_key,
  count(*) as stock_numbers
from core.bridge_sku
group by product_key
having count(*) > 2
order by product_key
