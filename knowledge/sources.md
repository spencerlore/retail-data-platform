# Source inventory

Four systems, nine tables. Every table arrives as a CSV file with a header row. The first export held everything each system keeps; after that a daily file arriving on a day carries the day before, and the weekly product report arrives on Monday with the week to Sunday.

## pos.till_summary: the Z-read

The end of day report from the tills, one row per shop per day it traded. Lucan owns it. It arrives daily and is late after two days. Takings on it include gift cards sold and carrier bags, which is why it never tied to the product report until those were taken off. There is no row for Christmas Day or Easter Sunday, when every shop is shut. Shop numbers are three digits with leading zeros: 007. Now and then one shop's Z-read misses the file and turns up in the next day's.

## pos.product_sales: the weekly product report

From the till back office: units and value by shop, stock number, price type and sale or refund, for a week ending Sunday. Lucan owns it. It arrives on Monday and is late after eight days. Amounts include VAT, with the VAT given beside them. Price type is FULL, PROMO or STAFF; clearance is not marked, because clearance is a change to the shelf price and the till sees a full-price sale. A refund has no link to the sale it reverses and is reported by the shop that gave it. About one and a half percent of takings is rung on a department key, DK01 to DK07, with no product. In the first export one shop's week appeared twice.

## web.order_lines: the online store

Order lines from the website, sent the day a line is created and again each time its status changes: placed, dispatched, cancelled, returned. Odette owns it, because the website reports to her. It identifies products by barcode, not stock number. A delivery charge is a line with the barcode DELIVERY. The customer reference is personal data; it is marked as such and no model reads it.

## stock.positions: nightly book stock

Units on hand by location and stock number at the end of each day. Garrick owns it. Locations are L and the shop number without zeros (L7), and DC1 for the website's warehouse. The system keeps Sunday positions for ever and nightly ones for a week, so the first export was Sundays only. Only lines that are ranged or have stock are listed. Book stock goes negative and jumps on stocktake nights. A seasonal line stops being ranged at a shop when the shop sells its last one.

## stock.products: the product file

One row per stock number, sent again on change. Ines owns it. A product that changes supplier is given a new stock number; the new row sometimes names the old number in replaces_sku and sometimes does not, but the barcode stays the same. Supplier names are typed by hand and spelt several ways. VAT is 20% except wild bird food at zero.

## stock.price_history: prices and costs

Every shelf price and cost price with the Monday it takes effect and when it was keyed. Ines owns it. A wrong entry is put right by keying another row for the same date, so there can be two rows for one date and the later entry stands. Clearance shows here as a price with the reason clearance.

## stock.po_lines: purchasing

Purchase order lines, sent when raised and again when goods are booked in. Garrick owns it. Deliveries go to one of three regional drops (N, C, K for Coast) that the vans feed shops from, or to DC1. A part delivery overwrites the quantity and date received, so the history of a line is only in the files as they arrived. About one due date in two hundred is before its order date.

## sheets.stores: the shop list

A spreadsheet Odette's office keeps: number, name, region, format, square feet, opening date and closing date. It is sent whole when it changes. The website is not on it. Old Wendle closed on 27 September 2025 and Sallow Quay opened on 18 October 2025.

## sheets.budget: the budget

Lucan's spreadsheet of budgeted takings by shop and week, including VAT, for 2025 and 2026. Shop numbers are plain numbers here: 7, not 007. There is no budget for the website.
