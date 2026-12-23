# Decisions

The choices the models and measures make, and why. Each one was read back to the person who owns the number. The first eight are the words people used differently.

## Sales means net sales, and takings is its own thing

Shops say sales and mean what the till took, VAT and all. Finance means the figure before VAT, after discounts and refunds. Lucan settled it: sales is net sales, and takings is the Z-read less gift cards and carrier bags. Both are measures, with those names.

## Like-for-like compares a shop with itself, day by day

Odette meant shops open a year, with the website in. The old report counted Sallow Quay from its first day. Lucan settled it: a shop's day counts when the shop traded that day and on the same weekday 364 days earlier. The website is left out. So a new shop joins a year after it opens, a closed shop drops out the day it shuts, and Easter Sunday costs nobody anything. Being down on last year in a month is measured the same way.

## A markdown is clearance and nothing else

Finance counted anything sold below full price. Ines settled it: a markdown is units sold on clearance, times the last full price less the clearance price, before VAT. Promotion and staff discount are separate price types.

## Out of stock needs the line to be ranged

Shops mean an empty shelf. Buying leaves out discontinued lines. Garrick settled it: a ranged, active line with book stock at or below zero that night is out. Availability is the share of ranged lines in stock on Sunday night.

## Margin is front margin

Buying quotes intake margin. Lucan settled it: net sales less cost at the cost price in force that week, before rebates and stock losses.

## A product is a chain of stock numbers

The stock system thinks a product is a stock number. Ines settled it: a product is the thing on the shelf, and when its supplier changes and it is renumbered it is still the same product. Stock numbers are linked by replaces_sku, or by barcode where that was left empty. The supplier on a sale is whoever supplied the stock number that was sold.

## Sell-through is full price only

Finance counted clearance units. Ines settled it: units sold at full price over units bought, for the one-buy seasonal ranges, never for core.

## On time means in the building, in full

Suppliers mean it left them on the day. Garrick settled it: received in full on or before the due date. A line delivered short and topped up later is late.

## Refunds count where and when they were given

A refund has no link to its sale, and some are given at a different shop. It counts in the week and shop that refunded it.

## Book stock below zero is zero

About one position in seventy is below zero. It is counted as nothing on the shelf, and a check counts how often it happens.

## Lost sales is an estimate on Sunday night's position

For a line out on Sunday night: its rate of sale, times seven, at full price before VAT. Out that night counts as out all week. Lines in stock have no lost sales, so the figure is empty for them, not zero.

## Weeks run Monday to Sunday and close on Monday

For every channel. Website sales after the latest week the tills have sent are held back until that week arrives, so shops and website always cover the same days.

## A week across a month end is split by takings

Product sales are weekly. A week that crosses a month end is split between the two months in proportion to that shop's daily takings on each side. A month is complete once the week holding its last day has closed.

## Department-key sales take their department's margin

There is no product, so no cost. They are given the average margin of the scanned lines in the same department.

## Today is the latest day there is data for

No model reads a clock. Anything that needs to know how far things have got reads the latest Z-read or stock position.

## Reporting starts on 1 January 2025

Product detail starts on Monday 30 December 2024. Two days of December would make a month and a year that look like collapses, so every figure starts with the first whole month. The Z-reads for 2024 are loaded to give 2025 something to be compared with, and for nothing else.

## The budget is spread over days by last year's shape

The budget is weekly. Each day gets the share of the week that the same weekday took last year, counting only days the shop traded. A shop with no last year gets an even share.

## Rate of sale follows the product and skips weeks it was out

Units a day over the four weeks before, leaving out weeks the line was out at either end, so a gap does not make the line look slow. It is worked out by product, so a renumbered line keeps its history.

## A website line takes the stock number that was live

The website knows barcodes. Old and new stock numbers share one, so a line takes the number that was current on the day it was dispatched. It counts as a sale that day, and as a refund on the day it came back.

## A price keyed twice for one date: the later entry stands

Corrections are keyed as a second row. The earlier one is dropped in staging.

## A full-price sale under a clearance price is clearance

The till does not mark clearance. If the price in force that week was keyed with the reason clearance, a sale at price type FULL becomes Clearance.

## VAT comes off at the line's own rate

Wild bird food is zero-rated. Prices before VAT use each line's rate, never a flat divide by 1.2.

## A due date before its order date is left out

It is a keying slip. The line stays in the table, flagged, and is not counted in on-time or lead-time figures.

## An outstanding order keeps counting

Lead time on a line not yet received runs to the latest day there is data for. Otherwise the worst orders would be missing from the average until they turned up.
