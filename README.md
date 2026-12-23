# retail-data-platform

A whole data product for a regional retailer, built the way I would set one up for a real one:
the conversations and the written definitions first, then the source files, the models, a
semantic layer, and at the end dashboards and a box you can type a question into.

The retailer is made up. Tibb & Marrow, its 24 shops, the towns they are named after, its
suppliers and the five people I "interviewed" do not exist, and none of the names is meant to be
anyone real. The data is generated from a seed and is the same on every run: about 72,000 source
rows for a small estate of eight shops, which is what the commands below use, and about 400,000
for the full 24 with `--scale full`. What is real is the work: every number on a dashboard is
worked out by SQL that runs here, from files that arrive with the kinds of mess such files have.

It goes through five phases, and the repo is laid out the same way:

1. Knowledge collection: who needs what, and what the words mean. `knowledge/`
2. Ingestion: nine source tables, each with a contract. `sources/`
3. Modelling: staging, core and mart tables in SQL, with checks. `models/`
4. The semantic layer: every measure defined once. `semantic/`
5. Agents and automation: a question box, alerts and digests. `agent/`, `automation/`

Those folders hold everything about this one business. `platform/` is the runtime underneath,
which knows nothing about pet shops.

## Use it

Needs Node 22.18 or newer, which runs the TypeScript as it is, so there is no build step. The
one dependency is DuckDB's Node binding.

```
npm install
```

Load the first export and run one more day. The demo opens on Monday 8 June 2026, holding trading
up to the Sunday, and the clock can be moved on to 5 July. I have cut the step table for the
first day and most of the model lines for the second:

```
$ node src/cli.ts run --days 1
A pet shop chain's trading numbers: Tibb & Marrow, regional pet supplies retailer

8 Jun 2026 (the first load)
  ...
  Loads: 9 files, 9 loaded, 0 skipped, 0 quarantined, 0 rows rejected
  Tests: 65 passed, 0 failed
  Alerts: 4
    [warning] Lost sales up on the month before (for Garrick Skelhorn)
      Lost sales (estimate) rose 153% last month: £36.9K against £14.6K the month before. The alert is set for a rise of more than 50%. Maris Vale Nutrition accounts for £19.2K of the £22.4K rise. By department it is Dog food, up £18.5K.
    [warning] Availability under 95% (for Garrick Skelhorn)
      Availability was 93.5% last week, under the alert line of 95.0%.
    [warning] More order lines late than the month before (for Garrick Skelhorn)
      Late order lines rose 114% last month: 30 against 14 the month before. The alert is set for a rise of more than 50%. Maris Vale Nutrition accounts for all of the 16 rise.
    [warning] Shops down on last year (for Odette Varnham)
      Up or down on last year (£) was -£45.3K last month, against £15.8K the month before. The alert is set for a fall of more than 50%. Hexby accounts for £53.9K of the £61.1K fall.

9 Jun 2026
  kind    status   step                                     detail                                                                     time
  ------  -------  ---------------------------------------  -----------------------------------------------------------------------  ------
  load    ok       landing/pos/till_summary/2026-06-09.csv  6 rows                                                                    14 ms
  load    ok       landing/stock/po_lines/2026-06-09.csv    63 rows                                                                   18 ms
  load    ok       landing/stock/positions/2026-06-09.csv   310 rows                                                                  12 ms
  load    ok       landing/web/order_lines/2026-06-09.csv   66 rows                                                                   17 ms
  model   ok       staging.stg_budget                       726 rows                                                                   3 ms
  ...
  model   ok       core.fact_sales                          31,785 rows                                                               44 ms
  model   ok       mart.fact_range_week                     349 rows                                                                   8 ms
  model   ok       mart.fact_shop_day                       3,626 rows                                                                17 ms
  model   ok       mart.fact_stock_position                 19,647 rows                                                               66 ms
  test    failed   tests                                    1 of 65 checks failed: z_read_for_every_open_shop on mart.fact_shop_day  158 ms
  alert   warning  alerts                                   1 alert: Check failed: z_read_for_every_open_shop on mart.fact_shop_day   56 ms
  digest  skipped  digests                                  None due today                                                             0 ms
  Loads: 4 files, 4 loaded, 0 skipped, 0 quarantined, 0 rows rejected
  Tests: 64 passed, 1 failed
    failed  mart.fact_shop_day  z_read_for_every_open_shop  1 row
  Alerts: 1
    [problem] Check failed: z_read_for_every_open_shop on mart.fact_shop_day (for Lucan Presswell)
      The check z_read_for_every_open_shop on mart.fact_shop_day failed: 1 row breaks it.

Failed checks: z_read_for_every_open_shop on mart.fact_shop_day (2026-06-09)
```

Every day is the same job: load what arrived, rebuild the models, run the checks, raise alerts,
write any digest that is due. The failure on 9 June is planted. Seven shops traded on the Monday
and the till file holds six rows, because one shop's end of day report missed it. The check that
every open shop has a Z-read for the latest day says so, and the finance director is told. The
row comes with the next day's file and the check passes again.

Each person I talked to gets a dashboard, laid out by rule from the questions they asked. On the
command line a tile is printed as text, with the rule that chose its shape and the question it
answers. Three of the supply chain manager's nine tiles:

```
$ node src/cli.ts dashboards --for ops
Garrick Skelhorn (Supply Chain Manager)  (filters: department, brand_type, range, supplier)

  Availability  [kpi, 3 of 12 wide]
    Why: One measure with no split and no time grain: a single figure. This year to 8 Jun 2026, against the same days a year before.
    Answers: "What is availability running at?" (Garrick Skelhorn)
    Availability: 95.5%, against 96.5% a year before
    By month: 96.5%  96.3%  96.6%  96.1%  96.4%  96.2%  96.7%  95.8%  95.8%  96.7%  93.4%  93.5%
...
  Availability over time  [line, 6 of 12 wide]
    Why: One measure over 13 weeks with no split: a line. The last 12 whole weeks and the current one.
    Answers: "Availability week by week?" (Garrick Skelhorn)
    Week             Availability
    ---------------  ------------
    w/c 16 Mar 2026         95.3%
    w/c 23 Mar 2026         96.7%
    ...
    w/c 4 May 2026          96.8%
    w/c 11 May 2026         90.7%
    w/c 18 May 2026         89.9%
    w/c 25 May 2026         93.1%
    w/c 1 Jun 2026          93.5%
    w/c 8 Jun 2026              -
...
  On time in full (OTIF) by supplier  [bar, 6 of 12 wide]
    Why: Supplier has 9 values, within the 12 a bar chart can hold: a bar for each, lowest first. This year to 8 Jun 2026.
    Answers: "Which suppliers deliver on time and in full?" (Garrick Skelhorn)
    Supplier                On time in full (OTIF)
    ----------------------  ----------------------
    Maris Vale Nutrition                     69.0%
    Corbeck Feeds                            91.4%
    Prudeny Trade Supplies                   96.8%
    ...
```

The other people are `md`, `fd`, `buy` and `store`.

Ask a question. `--trace` shows every step it took and the SQL behind each. I have kept the
first of the SQL statements and cut the rest:

```
$ node src/cli.ts ask "Why were we down on last year in May?" --trace
Q: Why were we down on last year in May?
A: Up or down on last year (£) fell £61.1K, from £15.8K in Apr 2026 to -£45.3K in May 2026. Hexby accounts for £53.9K of it. By channel it is Shop, down £61.1K; by shop format, Retail park, down £54.3K.

  Shop          Apr 2026  May 2026   Change
  ------------  --------  --------  -------
  Hexby            £3.0K   -£50.9K  -£53.9K
  Pellamere        £2.4K    -£3.8K   -£6.2K
  Cressingholt     £2.9K     £8.7K    £5.8K
  ...

  Rests on:
    Interview: Bryony Athlewick, Store Manager, Hexby: Hexby: roadworks from 4 May (doc:interviews/store#4)
    Interview: Odette Varnham, Managing Director: What she wants to know (doc:interviews/md#2)
    Decisions: The budget is spread over days by last year's shape (doc:decisions#17)
  ...

  Steps (answer kind: drivers)
    1. search_knowledge {"text":"Why were we down on last year in May?","limit":3}
       Found "Interview: Bryony Athlewick, Store Manager, Hexby: Hexby: roadworks from 4 May", "Interview: Odette Varnham, Managing Director: What she wants to know" and "Decisions: The budget is spread over days by last year's shape". (1 ms)
    2. search_model {"question":"Why were we down on last year in May?"}
       Why up or down on last year (£) changed, May 2026 against April 2026. (6 ms)
    3. compare_periods {"measure":"lfl_variance","current":{"from":"2026-05-01","to":"2026-05-31"},"previous":{"from":"2026-04-01","to":"2026-04-30"}}
       Up or down on last year (£): £15.8K in Apr 2026, -£45.3K in May 2026. (2 ms, 2 rows)
         with trading_totals as (
           select
             sum(f.takings - f.takings_ly) filter (where f.is_lfl) as lfl_variance
           from mart.fact_shop_day f
           where f.trading_date >= date '2026-05-01'
             and f.trading_date <= date '2026-05-31'
         )
         select
           lfl_variance
         from trading_totals
         ...
    4. find_drivers {"measure":"lfl_variance","dimensions":["store","region","format","channel","weekday"]}
       Hexby (shop) accounts for £53.9K of the £61.1K fall. (21 ms, 20 rows)
         ...
```

Two commands check the whole thing. `test` runs the checks on the models. `eval` puts 75
questions to the question box and compares each answer with what it should be:

```
$ node src/cli.ts test
...
ok      mart.fact_range_week       relationship(product_key -> core.dim_product.product_key)
ok      mart.fact_range_week       seasonal_buys_match_orders

65 passed, 0 failed, as of 8 Jun 2026.

$ node src/cli.ts eval
result  case                            question                                                         why
------  ------------------------------  ---------------------------------------------------------------  ---
ok      offered-sales-last-week         What were sales last week?
ok      offered-why-down-on-last-year   Why were we down on last year in May?
ok      offered-why-lost-sales          Why did lost sales go up last month?
...
ok      decline-sell-through-by-shop    Sell-through by shop
ok      clarify-no-measure              by region
ok      clarify-part-of-a-name          seasonal units

75 passed, 0 failed.
```

The rest:

- `query --measures lfl_growth --by region --sql` asks the semantic layer directly. There is an
  example further down.
- `catalog` lists every table in the warehouse with its row count.
- `lineage lost_sales` prints the path behind a measure, back to the source files and to who asked.
- `knowledge "department key"` searches the glossary and the notes.
- `check` reads and validates the project files without loading anything.
- `--scale full` runs any command on all 24 shops and 150 products.
- `--days N` runs N more days first, for any command. `--fault` breaks a delivery on the way in.
  `--db file.duckdb` keeps the warehouse in a file you can open with DuckDB afterwards.
- `--help` has the full list.

## The story in the data

Three things are planted in the generator, so the dashboards and the question box have something
to find. The figures here are for the full estate. The small one tells the same three stories in
smaller pounds.

- **A new supplier runs late.** On 2 March 2026 the eight own-label dry dog food lines move from
  Corbeck Feeds to Maris Vale Nutrition. In May its deliveries slip: 43 late order lines, 35% on
  time in full, and the Coast drop waits longest. Availability, normally about 97.5%, reads 93.5%,
  91.5%, 93.6% and 94.7% over four weeks, and lost sales go from £25.4K in April to £75.5K in
  May. Ask: "Why did lost sales go up last month?" and it says Maris Vale Nutrition accounts for
  £45.1K of it. Then "Which suppliers were late last month?"
- **Roadworks at Hexby.** The ring road past the Hexby shop is closed from Monday 4 May. The shop
  goes from about 2,050 customers a week to 1,400, and from £157.6K of takings in April to
  £121.3K in May, 29.5% down on last year. The other shops are fine, so the group is £52.6K up on
  last year in April and £7.8K down in May. Ask: "Why were we down on last year in May?" and it
  says Hexby accounts for £53.8K of it, and shows the store manager's note about the roadworks.
- **Christmas over-bought.** The Christmas 2025 range, 18 lines and 41,000 units, sells 55% at
  full price where Summer 2025 sold 91%. Clearance prices run from 29 December to 1 February.
  Markdowns are £14.1K in the last quarter of 2025 and £66.5K in the first quarter of 2026, and
  about 2,000 units are still in stock in June. Ask: "Why did markdowns go up last quarter?" and
  it says Seasonal accounts for all of it, by range Christmas 2025.

More arrives as the clock moves on. One shop's Z-read is a day late (9 June, and a check fails
until it comes). Maris Vale's delivery reaches the Coast drop on 10 June and availability is back
above 95% the Monday after. An order due on 12 June is still outstanding on the 22nd, so the
shelves empty again and two alerts fire. The ring road reopens a week early, and the Monday note
of 29 June names Hexby as the shop that moved most, upwards this time.

## 1. Knowledge collection

`knowledge/` is the record of the conversations, written before any SQL.

- `brief.md` says who the company is, what was wrong and what they asked for. The short version:
  the Monday trading report took two analysts two days in spreadsheets, like-for-like was worked
  out by hand and never the same way twice, and nobody believed the stock figures.
- `interviews/` has one note per person: what they want to know in their own words, the report or
  spreadsheet they live in, and where they disagree with a colleague about what a word means.
- `glossary.json` has 28 terms, each with its owner and the note that settled it.
- `questions.json` has the 45 questions people asked, each tied to measures and dimensions.
  Four are marked open, with what is missing.
- `sources.md` is the inventory of systems. `decisions.md` records each choice the models make.
  `notes/supplier-change.md` is the note about the move to Maris Vale.

The glossary is where the hard cases are. "Like for like" meant two things. The managing director
meant shops open a year, with the website counted in. The old report counted a new shop from the
day it opened. The finance director settled it, and it is stricter than either:

```json
{
  "id": "like-for-like",
  "term": "Like-for-like",
  "definition": "Takings against the same weekday 364 days earlier, counting a shop's day only when it traded on both. So a shop that opened or closed within the year drops out for the days it has nothing to compare with, and a day the shops were shut does not count against them. The website is left out. Growth is the difference as a share of last year's takings on those days.",
  "aliases": ["LFL", "same-store", "comparable shops"],
  "owner": "fd",
  "source": "decisions",
  "measure": "lfl_growth"
}
```

The same goes for "sales" (shops mean takings with VAT in, finance means the figure before VAT),
"markdown" (clearance only, not promotions), "margin", "out of stock", "on time", "sell-through"
and what a "product" is when its stock number changes. Six more terms are written down as things
that were not collected, each saying why: promotions by name, shrinkage, rebates, intake margin,
footfall and staff hours. The questions are not only a record: the dashboards are laid out from
them, and a question typed as it was asked gets the reading that was written down for it.

## 2. Ingestion

`sources/contracts/` has one contract per source table: its columns and types, its key, how it
arrives, which columns hold personal data, and how long it can go quiet before someone is told.
`sources/generate.ts` is the made-up retailer itself, which writes the files each system would
send.

The nine tables:

- `pos.till_summary`: the Z-read, one row per shop per day, with gift cards and carrier bags in
  the takings.
- `pos.product_sales`: the weekly product report from the tills. Clearance is not marked, and
  about 1.5% of takings is rung on a department key with no product.
- `web.order_lines`: website order lines, sent again each time a status changes, by barcode.
- `stock.positions`: nightly book stock, which goes below zero. The system keeps Sunday nights
  for ever and other nights for a week.
- `stock.products`: one row per stock number. A product that changes supplier gets a new number.
- `stock.price_history`: every shelf price and cost, where a wrong entry is corrected by a second
  row for the same date.
- `stock.po_lines`: purchase order lines, overwritten when a part delivery is topped up.
- `sheets.stores` and `sheets.budget`: two spreadsheets, each sent whole. The budget numbers its
  shops 7 where the tills say 007 and the stock system says L7.

A file is read as text and checked against its contract in SQL. Good rows go to a raw table that
is only ever added to. A row that breaks the contract goes to `ops.rejected_rows`, and a file
with more than a fifth of its rows bad is kept out whole. A file that arrives twice is skipped by
its hash. Everything is written to `ops.load_log`. Here the website renames a column:

```
$ node src/cli.ts run --days 1 --fault rename_column:web.order_lines:line_amount:line_total
...
  load    failed   landing/web/order_lines/2026-06-09.csv   Quarantined: required column missing: line_amount (the file has a column the contract does not know: line_t...    2 ms
...
  Loads: 4 files, 3 loaded, 0 skipped, 1 quarantined, 0 rows rejected
  Tests: 64 passed, 1 failed
    ...
  Alerts: 2
    ...
    [problem] File problem: web.order_lines (for Lucan Presswell)
      landing/web/order_lines/2026-06-09.csv was not loaded. It has no line_amount column, which the web.order_lines contract requires. It does have a column the contract does not know (line_total), so a column may have been renamed. Nothing from it reached the warehouse.
```

The models still build, and online sales stand as they were the day before. The other alert that
day is the late Z-read.

## 3. Modelling

`models/` is 21 SQL files in three layers. Each is one `select` under a short header, and the
header's description is a sentence a business person could read:

```sql
-- model: mart.fact_shop_day
-- description: Each shop's takings and customers for each day it traded, beside the same weekday a year earlier and that day's share of the week's budget. A day counts as like-for-like only when the shop traded on both.
-- grain: one row per shop per day it traded
-- depends: staging.stg_till_summary, staging.stg_budget, core.as_of
```

That model is the whole of like-for-like. It joins the Z-read to itself 364 days back, and a day
with no row on the other side is not flagged. A shop that closed in September 2025 stops having
rows. The shop that opened that October has rows and no flag until October 2026. Easter Sunday,
when every shop is shut, has no row in either year, so the day it would be compared with drops
out too.

- `staging/` (9) casts, cleans and matches. Three ways of writing a shop number become one. A week
  sent twice is counted once. A price keyed wrong and corrected is read as corrected. Gift cards
  and carrier bags come off the Z-read.
- `core/` (9) is the conformed dimensions (shop, product, supplier) and the facts. `bridge_sku`
  links a product's old and new stock numbers, by the number named on the new row or by the
  barcode they share. `week_parts` splits a week that crosses a month end by the shop's daily
  takings. `fact_sales` puts tills and website together before VAT, finds clearance from the
  price file, and gives department-key sales their department's margin.
- `mart/` (3) is what the measures read: the shop-day table above, book stock for every Sunday
  night and each night since the last one with what each gap costs, and the seasonal ranges week
  by week.

`models/tests.json` lists 65 checks. Most are keys, relationships and accepted values. Fourteen
are SQL files under `models/tests/` for the things that matter to a retailer: product sales tie
to the Z-reads within £35 for every shop and week, no shop sells on a day it was closed,
splitting a week across a month end loses nothing, book stock is never below zero after
cleaning, every delivery sits on a purchase order, department-key sales stay under 3% of a
shop's week, and every open shop has a Z-read for the latest day.

## 4. The semantic layer

`semantic/model.json` defines 5 facts, 12 dimensions and 25 measures. A measure is defined once,
with a label a non-specialist can read, a description, a format, which direction is good news,
its glossary term, and the words people use for it. Like-for-like growth is a ratio of two sums
on the shop-day table:

```json
{ "name": "lfl_variance", "label": "Up or down on last year (£)", "format": "currency", "type": "sum", "fact": "trading", "expr": "f.takings - f.takings_ly", "where": "f.is_lfl", ... },
{ "name": "lfl_growth", "label": "Like-for-like growth", "format": "percent", "type": "ratio", "numerator": "lfl_variance", "denominator": "lfl_base",
  "description": "Shops open a year, against the same days last year. The website is left out.",
  "synonyms": ["like for like", "lfl", "l4l", "same-store", "same store growth", "year on year"], "glossary": "like-for-like", "good": "up", "sort": "asc" }
```

Asked for by region for May, the layer compiles it to this and runs it:

```
$ node src/cli.ts query --measures lfl_growth --by region --from 2026-05-01 --to 2026-05-31 --sql
Region   Like-for-like growth
-------  --------------------
Central                -12.9%
North                   -2.5%
Coast                    5.4%

with trading_totals as (
  select
    dim_store.region as region,
    sum(f.takings - f.takings_ly) filter (where f.is_lfl) as lfl_variance,
    sum(f.takings_ly) filter (where f.is_lfl) as lfl_base
  from mart.fact_shop_day f
  left join core.dim_store on f.store_key = dim_store.store_key
  where f.trading_date >= date '2026-05-01'
    and f.trading_date <= date '2026-05-31'
  group by dim_store.region
)
select
  region,
  lfl_variance / nullif(lfl_base, 0) as lfl_growth
from trading_totals
order by lfl_growth, region
```

Central is where Hexby is. The list starts with the worst because the measure says lists by it
should.

Nothing reaches the warehouse except through a query like this one: not the dashboards, not the
question box, not the alerts. So a number means the same thing wherever it shows up. The layer
knows that stock is a balance, read on the latest night and never added up across nights, that a
ratio is worked out after its parts are summed, that sell-through is a running total from the
day a range was first delivered, and which dimensions a measure can be split by. Asked for
takings by supplier, it refuses and says the trading table has no link to suppliers, which is
true: a Z-read is a total for a shop.

## 5. Agents and automation

**The question box.** `platform/planner.ts` reads a typed question into an intent, and
`platform/agent.ts` carries it out with real calls and keeps every step. There are six kinds of
answer: a result, what drove a change between two periods, what a term means, where a measure
comes from, a request to say which of two things you meant, and a plain "I cannot answer that".
Asked for something that was never collected, it says why and does not hand over the nearest
thing:

```
$ node src/cli.ts ask "What was footfall last week?"
Q: What was footfall last week?
A: Footfall: People coming through the door. No shop has a door counter, so there is no footfall figure. Transactions count the customers who bought something, which is not the same thing. Bryony Athlewick (store Manager, Hexby) owns the definition, and it was settled in "Interview: Bryony Athlewick, Store Manager, Hexby". No measure in the model is built on it.
```

`agent/eval.json` holds 75 questions with the kind of answer each should get. For the 49 that ask
for figures it holds the query the question should become and, for 46 of them, SQL I wrote by
hand against the core and mart tables. The answer has to equal that SQL's rows.

**Alerts.** `automation/alerts.json` has eight rules. Five watch a measure: lost sales by month
and by week, availability under 95%, late order lines, and the shops' takings against last year.
Three watch the plumbing: a file that is late, a check that failed, a file that was not loaded.
The opening day raises the four shown under "Use it".

**Digests.** `automation/digest.json` has four notes: trading for the managing director,
availability for the supply chain manager and the seasonal ranges for the buyer every Monday, and
margin for the finance director on the first of each month. Two of Monday 15 June's three:

```
  Digests: 3
    Monday trading note: w/c 8 Jun 2026 (for Odette Varnham)
      Takings (inc VAT) were £219.9K last week, up 5.7% on the week before.
      Against budget was -6.3% last week, up 0.2 points on the week before.
      Also like-for-like growth -5.3% (down 0.1 points), net sales (ex VAT) £200.4K (up 6.3%) and margin % 38.8% (up 0.3 points).
      By shop, the biggest move in takings (inc VAT) was Sallow Quay, up £2.4K. By region it was North, up £4.5K.
      No alerts for you since the last note.
    Availability note: w/c 8 Jun 2026 (for Garrick Skelhorn)
      Availability was 96.8% last week, up 3.2 points on the week before.
      Lost sales (estimate) were £4.2K last week, down 41% on the week before.
      There were 4 late order lines last week, against 3 the week before.
      By supplier, the biggest move in availability was Maris Vale Nutrition, up 16.7 points. By department it was Small animal, down 18.8 points.
      No alerts for you since the last note.
    ...
```

Every sentence in an answer, an alert or a digest is a template, and every figure in one comes
from a query.

## How it works

A project is files: the folders above plus `project.json`. `platform/` reads them and runs them.
Module by module:

- `types.ts` the shapes everything agrees on. It does no work.
- `project.ts` reads the files into a project and checks them against each other, listing every
  problem at once.
- `ingest.ts` loads a day's files against their contracts and keeps the load log.
- `faults.ts` the things that go wrong with a delivery, applied to a day's files before loading.
- `models.ts` builds the models in dependency order and runs the checks.
- `semantic.ts` turns a query for measures into SQL.
- `catalog.ts` what is in the warehouse, and how many values each dimension has.
- `dashboards.ts` the layout rules: which chart a query gets and which tiles a person sees.
- `planner.ts` turns a typed question into an intent by matching words.
- `agent.ts` carries an intent out and writes the answer.
- `drivers.ts` what moved a measure between two periods, by each dimension.
- `knowledge.ts` search over the glossary and the notes (BM25).
- `lineage.ts` the path behind a measure, down to the source files and back to who asked.
- `automation.ts` the alerts and the digests.
- `words.ts` and `format.ts` how labels, values and periods are put into a sentence.
- `text.ts` CSV, dates as text, a hash, SQL quoting, a seeded random number generator.
- `platform.ts` ties it together: one warehouse and one clock, with `start()` and `advance()`.
- `engine-node.ts` the one file that touches Node: DuckDB's Node binding behind a small interface.
- `conformance.ts` the cases any engine behind that interface must pass.

`src/cli.ts` is the command line, and `src/files.ts` reads a project from disk.

The warehouse is DuckDB, in memory unless you pass `--db`. There is no clock and no randomness
anywhere in `platform/` or in the generator. The day is passed in, the models take "today" from
the latest Z-read or stock position, and anything random takes a seed. The same seed gives the
same files byte for byte and the same answers.

Apart from `engine-node.ts`, nothing in `platform/` uses Node. The same code runs in a browser
tab over DuckDB compiled to WebAssembly: my website runs this project that way, generator and
all, with nothing behind it. That browser adapter lives with the website, not in this repo, and
`conformance.ts` is the list of cases both adapters have to pass.

`platform/` is shared with two sister repos, `vc-fund-data-platform` and `saas-data-platform`,
which put a different made-up business on the same runtime. It is shared by copy: each repo holds
the same files. I chose a copy over a package so that each repo stands alone. You can clone one,
run `npm install` and have the whole thing, with nothing to resolve from anywhere else. The cost
is that a fix has to be copied to three places.

## Limits

- The question box is a keyword matcher. There is no language model in it. It knows the model's
  names and synonyms, the glossary, the values in the data and a fixed grammar for time, ranking
  and a few question shapes. It cannot do sums or differences of measures, thresholds ("shops
  under £20K"), questions about what did not happen, or anything worded with words it has not
  been given. A word it does not know is reported back, not guessed at. It reads the 75 eval
  questions correctly because I wrote the synonyms with them in mind; a stranger's phrasing will
  often miss.
- When it explains a change it names the value, at the most detailed split, that accounts for at
  least half of it. "Most detailed" is counted by how many values a split has, which is a rule of
  thumb. For markdowns it leads with the Seasonal department (seven departments) and gives the
  Christmas 2025 range (four ranges) second. A split with two values, such as own label against
  branded, nearly always has one value over half, so it turns up as context when it says little.
- Nothing here has run on Microsoft Fabric or Power BI. It is DuckDB on generated files. The
  landing files and load log are the same idea as a lakehouse Files area loaded by a pipeline;
  staging, core and mart the same idea as bronze, silver and gold; `semantic/model.json` the
  same idea as a Power BI semantic model, with stock as a semi-additive measure; the alerts and
  digests the same idea as Data Activator and report subscriptions. I have not built any of it
  there.
- Every model is rebuilt in full on every run. The first load and build takes about a second for
  the small estate and about three for the full one. Nothing is incremental, and I have not tried
  it at a size where that would matter.
- Lost sales is an estimate, and a ceiling more than a count. A line out on Sunday night is
  costed at a week of its normal sales at full price, as if it had been out all week and nobody
  had bought something else. In the generated data customers do buy something else, so takings do
  not fall by that amount.
- A week that crosses a month end is split by that shop's daily takings, because product sales
  only arrive by the week. A month is complete only when the week holding its last day has
  closed. The monthly margin note goes out on the first, so when a month ends mid-week its net
  sales are short by those days and read as a fall. The note of 1 July says net sales are down
  12% on May for that reason.
- No note is written on the day the demo opens. The first Monday notes are those of 15 June.
- There is no row-level security. A shop manager's view is a filter on a shared dashboard, not a
  permission. A dashboard offers a filter only for a split with twelve values or fewer, so the
  shop filter is there for the small estate and not for the full one.
- The semantic layer is my own small one. It handles sums, counts, averages, ratios, derived
  measures, balances and running totals over star-shaped joins, and nothing past that: no
  many-to-many, no role-playing dimensions. A question on a dashboard cannot carry a filter or
  an order of its own.
- All the data is generated, and the mess in it is mess I planted. Real files are messy in ways I
  did not think of. The stories are written into the generator; nothing here discovered them.
- The small estate is not the full one scaled down evenly. It has nine suppliers where the full
  one has twelve, a third of the pounds, and with one shop in seven on a closed road its group
  like-for-like is about -5% in May where the full estate's is about -0.3%.
- 150 products stand for the thousands a real chain has. Product sales are weekly and the till
  data is a daily total, so there are no baskets and nothing about what sells with what.
- A refund has no link to its sale. It counts in the shop and week that gave it, and a website
  order taken back to a shop cannot be tied to the order. Promotions by name, stock adjustments,
  supplier rebates, door counts and staff hours are not in any source, so four of the questions
  people asked are marked open.
- Margin is before rebates and stock losses. Sales rung on a department key have no cost, and are
  given their department's average margin.
- The names of shops, suppliers, brands and staff are built from made-up syllables. I have not
  searched for each one, so a match with something real is possible and would be a coincidence.
- A change alert fires once for a rule and a period. A file that arrives twice is skipped and
  still raises a low-priority alert to say so.
- Sources are CSV files handed to the loader. There are no connectors to a real till system,
  website or stock system.
- On the command line a dashboard is text. The charts are drawn by the website.

## Tests

```
npm test
npx tsc --noEmit
```

769 tests. They take about a minute and a half, because most of them load a warehouse and two of
them run every day of the calendar.

`test/platform/` tests the runtime on a small separate project, a made-up hardware wholesaler
under `test/fixture/`, so it is not being tested on the same business it was written for.

`test/project/` tests this project. The checks that matter most:

- The three stories are pinned to their figures on the full estate: money within a tenth of what
  was planned, percentages within 0.6 of a point. If a change to the generator or a model moved
  Hexby's May, Maris Vale's late lines or the Christmas sell-through, a test would say so.
- The answers to the three "why" questions are checked for their words at both sizes: each has to
  name Maris Vale Nutrition, Hexby or Seasonal first, and rest on the right note.
- The headline measures are checked against SQL written by hand, most of it against the raw and
  staging tables so the two sides share as little as they can: net sales, margin, like-for-like,
  takings against budget, availability, lost sales, markdowns, stock and cover, on time in full,
  sell-through.
- Like-for-like is checked against a count of all shops' takings in both years, which gives a
  flattering answer for the autumn a shop opened. The two have to differ.
- Every day from 9 June to 5 July loads and builds at both sizes, and each event scheduled in
  that window shows in the numbers and in the alerts on its day. Four delivery faults are run and
  their outcomes checked.
- Each kind of planted mess is checked from both ends: that it is in the files, and that the
  models handle it. The week sent twice is counted once, a renumbered product is one product
  with both its suppliers, and the closed shop drops out of like-for-like.
- Every eval case passes at both sizes, the eight questions the website offers each give the
  intended answer, and a question typed as it was asked in an interview gets its written reading.
- Every dashboard tile returns rows, and each person gets at least three kinds of chart.
- The generator gives identical files on two runs, and uses nothing a browser lacks.

That the browser gives the same answers as Node is checked on the website's side, where the
WebAssembly engine is. Here there is only the list of cases it has to pass.

## Licence

MIT
