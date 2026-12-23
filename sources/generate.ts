// The made-up retailer behind the source files: Tibb & Marrow, pet supplies, 23 shops and a website.
//
// One world is worked out from the seed: shops, products, suppliers, what each shop takes each day, what it
// sells of each line each week, what is on the shelf each night, what was ordered and when it turned up.
// initial() and filesFor(day) only cut that world into files the way each source system would send them, so
// the same seed always gives the same files whatever order they are asked for in.
//
// Three things are planted, because the project exists to find them:
//  - eight own-label dry dog food lines move to a new supplier on 2 March 2026, and its May deliveries run
//    late, the Coast drop latest of all, so shelves empty and lost sales treble;
//  - the ring road at Hexby is closed from 4 May to 21 June 2026 and the shop loses a third of its customers;
//  - the Christmas 2025 range was bought too deep and is cleared at half price and less in January.
//
// The mess is planted on purpose too, because the loader and the models have to cope with it: three ways of
// writing a shop number, stock numbers that change when a supplier changes, a price keyed wrong and then
// corrected, clearance that the tills do not mark, sales rung on department keys, book stock below zero,
// due dates before order dates, one week of one shop sent twice, and one shop's Z-read a day late.
//
// Only plain arithmetic is used (no sin, exp, log or pow) and every random number comes from the seeded
// generator in platform/text.ts, so every machine and every browser gets the same world.

import { addDays, diffDays, rng, toCsv } from '../platform/text.ts';
import type { CreateSource, LandingFile, Scale, Value } from '../platform/types.ts';

// ------------------------------------------------------------------------------------------------ the estate

type Region = 'North' | 'Central' | 'Coast';

/** Shop number, name, region, format, square feet, and whether it is in the small estate. Names are made up. */
const SHOPS: [string, string, Region, string, number, boolean][] = [
  ['001', 'Garnstow', 'North', 'High street', 2600, true],
  ['002', 'Pellamere', 'North', 'Retail park', 5200, true],
  ['003', 'Ullaby Cross', 'North', 'High street', 2100, true],
  ['004', 'Lodwick Vale', 'Central', 'High street', 2300, false],
  ['005', 'Stavencombe', 'North', 'High street', 2400, false],
  ['006', 'Narle Sands', 'Coast', 'High street', 2500, true],
  ['007', 'Cressingholt', 'Central', 'Retail park', 5000, true],
  ['008', 'Rookholt', 'North', 'Retail park', 4800, false],
  ['009', 'Marrowfen', 'Central', 'High street', 2000, false],
  ['010', 'Wickensea', 'Coast', 'Retail park', 5400, false],
  ['011', 'Old Wendle', 'Central', 'High street', 1900, true],
  ['012', 'Orrisgarth', 'North', 'High street', 1800, false],
  ['013', 'Yarlstow', 'Central', 'High street', 2700, false],
  ['014', 'Oskhaven', 'Coast', 'High street', 2000, false],
  ['015', 'Thrapley Green', 'North', 'High street', 2900, false],
  ['016', 'Fennermouth', 'Coast', 'High street', 3100, false],
  ['017', 'Hexby', 'Central', 'Retail park', 6200, true],
  ['018', 'Tolcombe Bay', 'Coast', 'Retail park', 4400, false],
  ['019', 'Haddenmere', 'Central', 'Retail park', 4600, false],
  ['020', 'Dunmarrow', 'North', 'Retail park', 5600, false],
  ['021', 'Brinny Head', 'Coast', 'High street', 1700, false],
  ['022', 'Ebbingthorpe', 'Central', 'High street', 2200, false],
  ['023', 'Saltmarrow', 'Coast', 'High street', 2800, false],
  ['031', 'Sallow Quay', 'Coast', 'Retail park', 7400, true],
];

const HEXBY = '017';
const OLD_WENDLE = '011';
const SALLOW_QUAY = '031';
const LATE_Z_READ_SHOP = '003';

const DATES = {
  detail: '2024-12-30',
  wendleCloses: '2025-09-27',
  sallowOpens: '2025-10-18',
  supplierSwitch: '2026-03-02',
  roadworksFrom: '2026-05-04',
  roadworksTo: '2026-06-21',
  storyFrom: '2026-05-11',
  doubledWeek: '2026-03-15',
  lateZRead: '2026-06-08',
};

/** Supplier code, name as it should be written, the ways it gets typed, promised lead time in days, the weekday orders go in (0 is Monday), and how often its lines run out compared with the rest. */
const SUPPLIERS: { code: string; name: string; typed: string[]; lead: number; orderDay: number; gaps: number; small: boolean }[] = [
  { code: 'S1010', name: 'Corbeck Feeds', typed: ['Corbeck Feeds', 'Corbeck Feeds Ltd', 'CORBECK FEEDS'], lead: 6, orderDay: 1, gaps: 0.45, small: true },
  { code: 'S1024', name: 'Maris Vale Nutrition', typed: ['Maris Vale Nutrition', 'Maris Vale', 'Maris Vale Nutrition Ltd'], lead: 7, orderDay: 4, gaps: 0.4, small: true },
  { code: 'S1003', name: 'Vorrimel Pet Nutrition', typed: ['Vorrimel Pet Nutrition', 'Vorrimel'], lead: 7, orderDay: 0, gaps: 0.3, small: true },
  { code: 'S1007', name: 'Thobriq Foods', typed: ['Thobriq Foods', 'Thobriq Foods Ltd'], lead: 7, orderDay: 2, gaps: 0.3, small: false },
  { code: 'S1012', name: 'Kazurel Wholesale', typed: ['Kazurel Wholesale', 'Kazurel Wholesale Ltd', 'KAZUREL'], lead: 5, orderDay: 0, gaps: 2.5, small: true },
  { code: 'S1015', name: 'Prudeny Trade Supplies', typed: ['Prudeny Trade Supplies', 'Prudeny Trade'], lead: 10, orderDay: 1, gaps: 2.5, small: true },
  { code: 'S1018', name: 'Yilfen Distribution', typed: ['Yilfen Distribution', 'Yilfen Distribution Ltd'], lead: 8, orderDay: 2, gaps: 2.5, small: false },
  { code: 'S1019', name: 'Shanaxa Pet Trade', typed: ['Shanaxa Pet Trade', 'Shanaxa'], lead: 6, orderDay: 3, gaps: 2.5, small: false },
  { code: 'S1021', name: 'Lomtavi Gifts', typed: ['Lomtavi Gifts', 'Lomtavi Gifts Ltd'], lead: 14, orderDay: 0, gaps: 1, small: true },
  { code: 'S1022', name: 'Wemcid Leisure', typed: ['Wemcid Leisure', 'Wemcid Leisure Ltd'], lead: 14, orderDay: 1, gaps: 1, small: true },
  { code: 'S1023', name: 'Gexora Seasonal', typed: ['Gexora Seasonal', 'Gexora'], lead: 14, orderDay: 2, gaps: 1, small: true },
  { code: 'S1026', name: 'Brizuka Outdoor', typed: ['Brizuka Outdoor', 'Brizuka Outdoor Ltd'], lead: 14, orderDay: 3, gaps: 1, small: true },
];
const CORBECK = 0;
const MARIS_VALE = 1;
/** In the small estate the lines of a supplier that is not there are bought from one that is. */
const SMALL_SUPPLIER = [0, 1, 2, 2, 4, 5, 4, 5, 8, 9, 10, 11];
/** The wholesalers. What they are short of moves from one department to another, month by month. */
const WHOLESALERS = [4, 5, 6, 7];

const DEPARTMENTS = ['Dog food', 'Cat food', 'Treats & chews', 'Small animal', 'Wild bird', 'Accessories', 'Seasonal'];
/** Share of the shelf price (before VAT) that is left after paying the supplier. */
const DEPARTMENT_MARGIN = [0.4, 0.4, 0.47, 0.44, 0.41, 0.52, 0.47];
const OWN = "Tibb's Own";
/** Brand names the wholesalers carry. Made up from syllables. */
const TRADE_BRANDS = ['Zuvomel', 'Karinax', 'Thofen', 'Yilsha', 'Prugex', 'Lomdor', 'Ushwem', 'Cidquo'];

/** Item, shelf price in pence, weekly sales at an ordinary shop in pounds (a weight), supplier, in the small range. */
type Item = [string, number, number, number, boolean];

/** The eight own-label dry dog foods that change supplier. Stock numbers 104010 to 104017. */
const OWN_DRY_DOG: Item[] = [
  ['Chicken & Rice Adult 12kg', 3699, 260, CORBECK, true],
  ['Lamb & Rice Adult 12kg', 3799, 200, CORBECK, true],
  ['Salmon & Potato Adult 12kg', 3999, 170, CORBECK, true],
  ['Chicken & Rice Puppy 10kg', 3499, 130, CORBECK, false],
  ['Chicken & Rice Adult 2kg', 849, 150, CORBECK, false],
  ['Lamb & Rice Adult 2kg', 899, 110, CORBECK, false],
  ['Turkey & Rice Senior 12kg', 3799, 140, CORBECK, false],
  ['Small Breed Chicken 6kg', 2199, 117, CORBECK, false],
];

const CORE: { dept: number; own: boolean; brand: 'own' | 'supplier' | 'trade'; items: Item[] }[] = [
  {
    dept: 0, own: true, brand: 'own',
    items: [
      ['Meaty Chunks in Jelly 12 x 400g', 1199, 300, 0, true],
      ['Beef Loaf Trays 10 x 300g', 999, 190, 0, true],
      ['Chicken Pouches 24 x 100g', 1299, 230, 0, false],
      ['Puppy Pouches 12 x 100g', 749, 130, 0, false],
    ],
  },
  {
    dept: 0, own: false, brand: 'supplier',
    items: [2, 3].flatMap((sup): Item[] => [
      ['Adult Chicken 15kg', 4899, 620, sup, sup === 2],
      ['Adult Beef 15kg', 4899, 480, sup, sup === 2],
      ['Puppy Chicken 12kg', 4499, 330, sup, sup === 2],
      ['Senior Lamb 12kg', 4599, 300, sup, sup === 2],
      ['Grain Free Turkey 10kg', 5299, 280, sup, sup === 2],
      ['Small Bite Chicken 7kg', 2999, 250, sup, sup === 2],
      ['Chunks in Gravy 12 x 400g', 1499, 330, sup, sup === 2],
      ['Pate Trays 10 x 150g', 899, 210, sup, false],
    ]),
  },
  {
    dept: 1, own: true, brand: 'own',
    items: [
      ['Complete Chicken 2kg', 999, 240, 0, true],
      ['Fish Selection Pouches 12 x 100g', 449, 280, 0, true],
      ['Meat Selection Pouches 12 x 100g', 449, 260, 0, false],
      ['Kitten Complete 1kg', 649, 120, 0, false],
    ],
  },
  {
    dept: 1, own: false, brand: 'supplier',
    items: [2, 3].flatMap((sup): Item[] => [
      ['Adult Chicken 2kg', 1399, 330, sup, sup === 2],
      ['Indoor Salmon 4kg', 2399, 300, sup, sup === 2],
      ['Kitten Chicken 2kg', 1499, 200, sup, sup === 2],
      ['Pouches in Jelly 12 x 85g', 549, 420, sup, false],
      ['Pouches in Gravy 40 x 85g', 1599, 380, sup, false],
    ]),
  },
  {
    dept: 1, own: false, brand: 'trade',
    items: [
      ['Senior Tuna 2kg', 1499, 170, 4, true],
      ['Pate Tins 6 x 200g', 699, 180, 4, true],
      ['Sterilised Turkey 4kg', 2499, 190, 4, true],
      ['Crunchy Bites Salmon 750g', 449, 160, 4, false],
      ['Kitten Pouches 12 x 85g', 599, 170, 4, false],
      ['Broth Pots 8 x 40g', 499, 130, 4, false],
    ],
  },
  {
    dept: 2, own: false, brand: 'trade',
    items: [
      ['Dental Sticks 28 pack', 799, 330, 4, true],
      ['Training Bites 200g', 349, 180, 4, true],
      ['Chicken Jerky 100g', 399, 170, 4, true],
      ['Catnip Drops 60g', 249, 90, 4, true],
      ['Gravy Bones 400g', 199, 160, 4, false],
      ['Rawhide Twists 10 pack', 449, 140, 5, true],
      ['Biscuit Bones 1kg', 349, 190, 5, true],
      ['Salmon Skin Chews 75g', 379, 120, 5, true],
      ['Puppy Milk Drops 150g', 299, 90, 5, false],
      ['Meaty Sticks 12 pack', 299, 200, 5, false],
      ['Pig Ear Strips 150g', 449, 150, 6, false],
      ['Beef Tendons 5 pack', 599, 130, 6, false],
      ['Peanut Butter Bones 4 pack', 499, 140, 6, false],
      ['Cat Stick Selection 10 pack', 329, 130, 6, false],
      ['Duck Fillets 80g', 429, 130, 7, false],
      ['Dental Chews Large 7 pack', 549, 160, 7, false],
      ['Liver Bites 100g', 279, 120, 7, false],
      ['Cheese Nibbles 150g', 289, 100, 7, false],
    ],
  },
  {
    dept: 3, own: false, brand: 'trade',
    items: [
      ['Rabbit Nuggets 2kg', 699, 250, 4, true],
      ['Meadow Hay 1kg', 399, 220, 4, true],
      ['Guinea Pig Nuggets 2kg', 749, 180, 4, true],
      ['Wood Shavings Large Bale', 899, 210, 5, true],
      ['Hamster Mix 700g', 349, 120, 5, true],
      ['Paper Bedding 10L', 599, 150, 5, false],
      ['Timothy Hay 500g', 449, 120, 6, false],
      ['Gerbil Mix 700g', 349, 70, 6, false],
      ['Rat Nuggets 2kg', 799, 90, 6, false],
      ['Chinchilla Pellets 1.5kg', 749, 70, 7, false],
      ['Carrot Chews 100g', 249, 100, 7, false],
      ['Dandelion Forage 100g', 299, 110, 7, false],
    ],
  },
  {
    dept: 4, own: false, brand: 'trade',
    items: [
      ['Sunflower Hearts 5kg', 1499, 300, 5, true],
      ['Peanuts 2kg', 699, 180, 5, true],
      ['Fat Balls 50 tub', 999, 220, 5, true],
      ['Robin Mix 2kg', 549, 130, 6, false],
      ['No Mess Mix 12.5kg', 2299, 210, 6, true],
      ['Niger Seed 1kg', 449, 80, 6, false],
      ['Suet Blocks 10 pack', 799, 150, 7, false],
      ['Mealworms 500g', 899, 120, 7, false],
      ['Table Mix 5kg', 899, 140, 7, false],
      ['Finch Mix 2kg', 599, 70, 7, false],
    ],
  },
  {
    dept: 5, own: false, brand: 'trade',
    items: [
      ['Poop Bags 300', 499, 240, 4, true],
      ['Clumping Litter 10L', 899, 330, 4, true],
      ['Stainless Bowl 1.6L', 649, 90, 4, true],
      ['Rope Lead 1.2m', 999, 120, 5, true],
      ['Tennis Balls 6 pack', 499, 130, 5, true],
      ['Litter Tray Hooded', 1799, 90, 5, true],
      ['Squeaky Plush', 599, 140, 5, false],
      ['Padded Collar Medium', 899, 100, 6, false],
      ['Tug Rope', 549, 110, 6, false],
      ['Slicker Brush', 749, 70, 6, false],
      ['Flea Comb', 349, 60, 6, false],
      ['Cat Scratch Post 60cm', 2499, 110, 7, false],
      ['Travel Water Bottle', 799, 80, 7, false],
      ['Nail Clippers', 649, 60, 7, false],
      ['Car Seat Cover', 2999, 90, 7, false],
      ['Bed Medium 75cm', 2799, 130, 7, false],
    ],
  },
];

/** Core lines that changed supplier before the dog food did: item, new supplier, the Monday it changed. */
const MOVED: Record<Scale, [string, number, string][]> = {
  full: [
    ['Rawhide Twists 10 pack', 6, '2025-06-02'],
    ['Timothy Hay 500g', 7, '2025-06-02'],
    ['Niger Seed 1kg', 7, '2025-09-01'],
    ['Tug Rope', 5, '2025-09-01'],
    ['Liver Bites 100g', 4, '2025-11-03'],
    ['Flea Comb', 4, '2025-11-03'],
  ],
  small: [
    ['Training Bites 200g', 5, '2025-06-02'],
    ['Meadow Hay 1kg', 5, '2025-09-01'],
    ['Peanuts 2kg', 4, '2025-11-03'],
  ],
};

/** Item, shelf price in pence, own label, supplier, in the small range. */
type SeasonalItem = [string, number, boolean, number, boolean];

interface RangeSpec {
  name: string;
  /** Units bought across the full estate. */
  bought: number;
  /** The Monday it goes on sale, the Monday clearance starts, the Sunday it comes off sale. */
  launch: string;
  clearance: string;
  ends: string;
  /** The two days the buy is delivered, 60% then 40%. */
  delivered: [string, string];
  /** Share sold at full price: the middle, and how far a shop and line can be from it. */
  sellThrough: number;
  spread: number;
  /** Share of what is left that clearance shifts. */
  cleared: number;
  /** Clearance prices as a share of the full price: from the first Monday, and from the third. */
  steps: [number, number];
  /** How full-price sales fall across the weeks on sale, and clearance sales across its weeks. */
  curve: number[];
  clearanceCurve: number[];
  items: SeasonalItem[];
}

const RANGES: RangeSpec[] = [
  {
    name: 'Summer 2025', bought: 26000, launch: '2025-03-31', clearance: '2025-09-01', ends: '2025-10-05', delivered: ['2025-03-12', '2025-04-02'],
    sellThrough: 0.91, spread: 0.12, cleared: 0.9, steps: [0.7, 0.5],
    curve: [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7, 6.5, 6, 5.5, 5, 4, 3, 2, 1.5],
    clearanceCurve: [0.36, 0.26, 0.2, 0.11, 0.07],
    items: [
      ['Cooling Mat Medium', 1999, true, 9, true],
      ['Cooling Vest Small', 2499, false, 9, true],
      ['Paddling Pool 80cm', 2999, false, 9, true],
      ['Frozen Lick Tray', 899, true, 9, false],
      ['Cooling Bandana', 799, true, 9, false],
      ['Float Toy', 999, false, 11, true],
      ['Beach Ball Tough', 699, false, 11, true],
      ['Garden Ice Bone', 599, true, 11, true],
      ['Splash Sprinkler Pad', 2499, false, 11, false],
      ['Folding Travel Bed', 3499, false, 11, false],
      ['Sun Shade Travel Bowl', 899, true, 10, false],
      ['Picnic Blanket Paw Print', 1699, false, 10, false],
      ['Water Fountain Outdoor', 2799, false, 10, false],
      ['Cooling Collar', 1299, false, 10, false],
    ],
  },
  {
    name: 'Christmas 2025', bought: 41000, launch: '2025-10-06', clearance: '2025-12-29', ends: '2026-02-01', delivered: ['2025-09-24', '2025-10-15'],
    sellThrough: 0.56, spread: 0.3, cleared: 0.89, steps: [0.47, 0.37],
    curve: [2, 3, 4, 5, 7, 9, 11, 13, 15, 15, 12, 4],
    clearanceCurve: [0.46, 0.21, 0.15, 0.1, 0.08],
    items: [
      ['Festive Stocking for Dogs', 999, true, 8, true],
      ['Festive Stocking for Cats', 799, true, 8, false],
      ['Advent Calendar for Dogs', 1299, true, 8, true],
      ['Advent Calendar for Cats', 1199, false, 8, false],
      ['Reindeer Plush Squeaker', 899, false, 8, false],
      ['Gift Box for Small Furries', 1099, false, 8, false],
      ['Snowman Rope Toy', 799, false, 10, true],
      ['Festive Jumper Small', 1799, true, 10, true],
      ['Festive Jumper Medium', 1999, true, 10, false],
      ['Santa Hat Collar Charm', 599, false, 10, true],
      ['Cracker Toy 3 pack', 1199, true, 10, false],
      ['Light Up Collar', 1499, false, 10, false],
      ['Turkey Dinner Treat Tin', 1099, true, 5, true],
      ['Gingerbread Biscuits 200g', 599, false, 5, true],
      ['Mince Pie Chews 6 pack', 699, false, 5, false],
      ['Elf Tug Toy', 899, false, 7, false],
      ['Winter Paw Balm', 899, true, 7, false],
      ['Robin Seed Wreath', 999, true, 7, false],
    ],
  },
  {
    name: 'Summer 2026', bought: 27500, launch: '2026-03-30', clearance: '2026-08-31', ends: '2026-10-04', delivered: ['2026-03-11', '2026-04-01'],
    sellThrough: 0.9, spread: 0.12, cleared: 0.9, steps: [0.7, 0.5],
    curve: [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7, 6.5, 6, 5.5, 5, 4, 3, 2, 1.5],
    clearanceCurve: [0.36, 0.26, 0.2, 0.11, 0.07],
    items: [
      ['Cooling Mat Large', 2499, true, 9, true],
      ['Cooling Vest Medium', 2699, false, 9, true],
      ['Paddling Pool 120cm', 3999, false, 9, true],
      ['Lick Mat Freezer Safe', 799, true, 9, false],
      ['Cooling Bandana Stripe', 849, true, 9, false],
      ['Float Fetch Ring', 1099, false, 11, true],
      ['Tough Beach Ball', 749, false, 11, true],
      ['Ice Treat Mould', 649, true, 11, false],
      ['Sprinkler Mat Large', 2799, false, 11, false],
      ['Elevated Camp Bed', 3799, false, 11, false],
      ['Shade Tent Pop Up', 2999, true, 10, false],
      ['Outdoor Blanket Check', 1799, false, 10, false],
      ['Drinking Fountain Garden', 2999, false, 10, false],
      ['Cooling Harness', 1999, false, 10, false],
    ],
  },
];

// ------------------------------------------------------------------------------------------------ trading

/** How busy each week of the year is. Week 0 holds the first of January. */
const SEASON = [
  0.9, 0.9, 0.91, 0.92, 0.93, 0.94, 0.95, 0.95, 0.96, 0.97, 0.98, 0.99, 0.99, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.99, 0.99, 0.99, 0.99,
  0.98, 0.98, 0.97, 0.97, 0.97, 0.97, 0.97, 0.98, 0.98, 0.98, 0.99, 0.99, 1, 1, 1.01, 1.02, 1.03, 1.05, 1.07, 1.1, 1.13, 1.18, 1.24, 1.32, 1.38, 1.1,
];
/** Share of a week's takings by day, Monday first. */
const DAY_SHARE = [0.118, 0.114, 0.12, 0.126, 0.15, 0.212, 0.16];
const WEB_DAY_SHARE = [0.17, 0.15, 0.14, 0.14, 0.12, 0.12, 0.16];
const EASTER_SUNDAYS = ['2024-03-31', '2025-04-20', '2026-04-05'];
/** Like-for-like growth of the estate by month, in percent: 2025 on 2024, then 2026 on 2025. */
const ESTATE_GROWTH = [2.3, 1.8, 2.2, 2.0, 2.4, 1.9, 2.1, 2.2, 1.8, 2.3, 2.0, 2.2, 1.9, 2.3, 2.0, 2.1, 0, 2.0, 2.1, 2.1, 2.1, 2.1, 2.1, 2.1];
/**
 * May 2026 by region and format, in percent. The North's high streets had a poor month and the retail parks
 * a good one. None of it is as big as what happened at Hexby.
 */
const MAY_2026: Record<Scale, Record<string, number>> = {
  full: { 'North/High street': -2.3, 'North/Retail park': 0.9, 'Central/High street': 2.3, 'Central/Retail park': 3.6, 'Coast/High street': 2.4, 'Coast/Retail park': 5.2 },
  small: { 'North/High street': -2.6, 'North/Retail park': -2.4, 'Central/High street': 2.3, 'Central/Retail park': 5.6, 'Coast/High street': 5.4, 'Coast/Retail park': 5.2 },
};
/** Takings and customers at Hexby while the ring road is shut, against a normal week. */
const ROADWORKS = { takings: 0.648, customers: 0.683, after: -3.0 };

/** How much of each week's takings the website adds on top of the shops'. */
const WEB_SHARE = 0.092;
/** Lost sales a supplier of ordinary reliability runs at, as a share of what its lines sell. */
const GAP_RATE: Record<Scale, number> = { full: 0.0143, small: 0.023 };
/** How far ordinary gaps lean towards slow lines: the smaller this is, the more they do. In pence of weekly sales. */
const GAP_SKEW = 0;
/** How the dry dog food lines weigh against the rest of the range, in shops and on the website. */
const DOG_FOOD_WEIGHT = { shop: 0.39, web: 0.95 };

/**
 * Share of each region's shops out of the own-label dry dog food on a Sunday night, for the two halves the
 * lines are ordered in: [first half, second half]. NC is North and Central, K is Coast, DC the website.
 */
const SHELF_GAPS: Record<string, { NC?: [number, number]; K?: [number, number]; DC?: [number, number] }> = {
  '2026-05-17': { NC: [0, 0.8], K: [0, 0.9], DC: [0, 1] },
  '2026-05-24': { NC: [0.2, 1], K: [0.2, 1], DC: [0, 1] },
  '2026-05-31': { NC: [0.25, 0], K: [0.5, 1], DC: [0, 1] },
  '2026-06-07': { K: [0.75, 1] },
  '2026-06-14': { K: [0.08, 0.08] },
  '2026-06-21': { NC: [0.9, 0.35] },
  '2026-06-28': { NC: [0.05, 0] },
};
/** With two shops on the Coast and five elsewhere, the slips have to empty more of them to show. */
const SHELF_GAPS_SMALL: typeof SHELF_GAPS = { '2026-06-07': { K: [1, 1] }, '2026-06-21': { NC: [1, 0.7] } };

/**
 * When Maris Vale's orders turned up, by the Friday they were due and the drop: the day they were booked in.
 * Anything not listed came on the day it was due.
 */
const MARIS_VALE_RECEIVED: Record<string, Partial<Record<'N' | 'C' | 'K' | 'DC1', string>>> = {
  '2026-04-10': { K: '2026-04-13' },
  '2026-05-08': { N: '2026-05-26', C: '2026-05-27', K: '2026-06-10', DC1: '2026-06-03' },
  '2026-05-15': { N: '2026-06-01', C: '2026-06-02', K: '2026-06-10' },
  '2026-05-22': { N: '2026-05-26', C: '2026-05-27', K: '2026-06-10' },
  '2026-05-29': { K: '2026-06-10' },
  '2026-06-05': { K: '2026-06-10' },
  '2026-06-12': { N: '2026-06-24', C: '2026-06-24', K: '2026-06-24' },
  '2026-06-19': { N: '2026-06-24', C: '2026-06-24', K: '2026-06-24' },
};

/** Order lines late in a month for each supplier other than Maris Vale: one to three, except where set here. */
const LATE_LINES: Record<string, number[]> = { '2026-04': [3, 3, 3, 3, 2, 2, 2], '2026-05': [3, 3, 3, 3, 3, 4, 3] };

// ------------------------------------------------------------------------------------------------ small helpers

const pad = (n: number, width: number): string => String(n).padStart(width, '0');

/** Pence as the text a source system sends: 1234 is "12.34". */
function money(pence: number): string {
  const sign = pence < 0 ? '-' : '';
  const whole = Math.floor(Math.abs(pence) / 100);
  return `${sign}${whole}.${pad(Math.abs(pence) % 100, 2)}`;
}

/** Shares a whole number out by weight, so the parts add up to it exactly. */
function apportion(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  const out: number[] = [];
  let before = 0;
  let running = 0;
  for (const weight of weights) {
    running += weight;
    const upTo = sum > 0 ? Math.floor((total * running) / sum + 1e-9) : 0;
    out.push(upTo - before);
    before = upTo;
  }
  if (out.length > 0) out[out.length - 1] += total - before;
  return out;
}

/** A shelf price ends in 9. */
const shelf = (pence: number): number => Math.max(49, Math.round(pence / 10) * 10 - 1);

interface PriceRow {
  from: number;
  entered: string;
  retail: number;
  cost: number;
  reason: string;
}

interface Sku {
  sku: string;
  supplier: number;
  /** First day the stock number is the one on sale. */
  from: number;
  /** As sent in replaces_sku: sometimes left empty. */
  replaces: string | null;
  prices: PriceRow[];
  /** Every row keyed for it, wrong ones included. */
  keyed: PriceRow[];
}

interface Product {
  name: string;
  dept: number;
  own: boolean;
  range: string;
  vat: number;
  barcode: string;
  weight: number;
  webWeight: number;
  /** Position among the dry dog food lines that change supplier, or -1. */
  dogLine: number;
  skus: Sku[];
}

interface PoLine {
  id: string;
  supplier: number;
  sku: string;
  to: string;
  ordered: number;
  due: number;
  quantity: number;
  /** A first, short delivery. */
  part?: { day: number; quantity: number };
  received?: number;
  cancelled?: number;
  /** A one-off seasonal buy. */
  buy?: boolean;
}

interface WebLine {
  id: string;
  order: string;
  at: string;
  customer: string;
  barcode: string;
  quantity: number;
  amount: number;
  discount: number;
  vat: number;
  created: number;
  dispatched?: number;
  cancelled?: number;
  returned?: number;
}

// ------------------------------------------------------------------------------------------------ the world

export const createSource: CreateSource = ({ seed, scale, info }) => {
  const { start, today, end } = info.calendar;
  const day = (date: string): number => diffDays(start, date);
  const todayIndex = day(today);
  const lastIndex = day(end);
  // A year past the end, for the budget, which runs to the end of 2026.
  const dates: string[] = [];
  for (let i = 0; i <= lastIndex + 400; i++) dates.push(addDays(start, i));
  const lastWeek = Math.floor(lastIndex / 7);
  const detailWeek = Math.floor(day(DATES.detail) / 7);
  const weekEnd = (week: number): number => week * 7 + 6;
  const monthOf = (d: number): number => (Number(dates[d].slice(0, 4)) - 2024) * 12 + Number(dates[d].slice(5, 7)) - 1;

  // Every random number is drawn from the seeded generator, keyed by what it is for, so changing how one
  // thing is made leaves everything else as it was.
  const mix = (a: number, b: number): number => {
    let h = Math.imul(a ^ (b + 0x9e3779b9), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    return (h ^ (h >>> 13)) | 0;
  };
  const chance = (...keys: number[]): number => {
    let h = seed | 0;
    for (const key of keys) h = mix(h, key);
    return rng(h)();
  };
  const between = (low: number, high: number, ...keys: number[]): number => low + Math.floor(chance(...keys) * (high - low + 1));
  const K = { growth: 1, wobble: 2, affinity: 3, week: 4, staff: 5, refund: 6, key: 7, gap: 8, cover: 9, rank: 10, po: 11, web: 12, price: 13, range: 14, typed: 15, till: 16, night: 17, promo: 18, late: 19 };

  // ---------------------------------------------------------------------------------------------- shops

  const shops = SHOPS.filter((s) => scale === 'full' || s[5]).map(([no, name, region, format, sqft], index) => {
    const n = Number(no);
    const opened = no === SALLOW_QUAY ? DATES.sallowOpens : `${1996 + ((n * 5) % 23)}-${pad(1 + ((n * 7) % 12), 2)}-${pad(1 + ((n * 11) % 27), 2)}`;
    const closed = no === OLD_WENDLE ? DATES.wendleCloses : null;
    return { index, no, n, name, region, format, sqft, opened, closed, firstDay: no === SALLOW_QUAY ? day(opened) : 0, lastDay: closed === null ? lastIndex + 400 : day(closed) };
  });
  const hexby = shops.findIndex((s) => s.no === HEXBY);
  const shut = (d: number): boolean => dates[d].endsWith('-12-25') || EASTER_SUNDAYS.includes(dates[d]);
  const trading = (s: number, d: number): boolean => d >= shops[s].firstDay && d <= shops[s].lastDay && !shut(d);

  /** A day that is not like the same weekday in an ordinary week. */
  const special = (d: number): number => {
    const date = dates[d];
    const md = date.slice(5);
    if (md === '12-24') return 1.25;
    if (md === '12-26') return 0.7;
    if (md === '01-01') return 0.6;
    for (const easter of EASTER_SUNDAYS) {
      const gap = diffDays(easter, date);
      if (gap === -2) return 1.1;
      if (gap === -1) return 1.15;
      if (gap === 1) return 0.95;
    }
    return 1;
  };

  // How far each shop runs ahead of or behind the estate, in points, with the average taken out so the
  // estate's own figure stands.
  const lean = shops.map((s) => (chance(K.growth, s.n) - 0.4) * 2);
  const size = shops.map((s) => 17500 + 3.1 * s.sqft);
  const comparable = shops.map((s) => s.no !== OLD_WENDLE && s.no !== SALLOW_QUAY);
  const meanLean = shops.reduce((sum, _, i) => sum + (comparable[i] ? lean[i] * size[i] : 0), 0) / shops.reduce((sum, _, i) => sum + (comparable[i] ? size[i] : 0), 0);
  const roadworksFrom = day(DATES.roadworksFrom);
  const roadworksTo = day(DATES.roadworksTo);
  const may2026 = 28;

  /** Like-for-like growth of a shop on a day, against the same weekday 52 weeks before. */
  const growth = (s: number, d: number): number => {
    const shop = shops[s];
    const month = monthOf(d);
    if (s === hexby && d > roadworksTo) return ROADWORKS.after / 100;
    if (s === hexby && d >= roadworksFrom) return ROADWORKS.takings * 1.021 - 1;
    if (s === hexby) return 0.021;
    if (month === may2026) return (MAY_2026[scale][`${shop.region}/${shop.format}`] + (lean[s] - meanLean) * 0.15) / 100;
    const estate = ESTATE_GROWTH[month - 12] ?? 2.1;
    return (estate + (lean[s] - meanLean) + (chance(K.growth, s, month) - 0.5) * 0.4) / 100;
  };

  // What each shop should take each day, in pence, before it is shared out over what it sells.
  const base = shops.map((s, i) => (size[i] * 100 * 1.05) / 1.0424 * (s.no === HEXBY ? 1.0 : 0.94 + chance(K.wobble, s.n) * 0.12));
  // Some weeks are simply better than others: weather, school holidays, pay day. The same weeks come round
  // each year, so the budget allows for them and they drop out of like-for-like.
  const weekOfYear = (week: number): number => 0.955 + 0.09 * chance(K.wobble, 7777, week % 52);
  const level: Float64Array[] = shops.map(() => new Float64Array(lastIndex + 1));
  const target: Float64Array[] = shops.map(() => new Float64Array(lastIndex + 1));
  shops.forEach((shop, s) => {
    for (let d = 0; d <= lastIndex; d++) {
      level[s][d] = d < 364 ? 1 : level[s][d - 364] * (1 + growth(s, d));
      if (!trading(s, d)) continue;
      const week = Math.floor(d / 7);
      // The same wobble on the same day of each trading year, so it drops out of like-for-like.
      const wobble = 0.97 + chance(K.wobble, shop.n, d % 364) * 0.06;
      let run = 1;
      if (shop.no === SALLOW_QUAY) run = Math.min(1, 0.75 + (d - shop.firstDay) * 0.006);
      if (shop.no === OLD_WENDLE && d > shop.lastDay - 56) run = 0.93;
      target[s][d] = base[s] * SEASON[week % 52] * weekOfYear(week) * DAY_SHARE[d % 7] * special(d) * level[s][d] * wobble * run;
    }
  });
  const weekTarget = (s: number, week: number): number => {
    let sum = 0;
    for (let d = week * 7; d < week * 7 + 7 && d <= lastIndex; d++) sum += target[s][d];
    return sum;
  };

  // ---------------------------------------------------------------------------------------------- products

  const supplierOf = (index: number): number => (scale === 'small' ? SMALL_SUPPLIER[index] : index);
  const products: Product[] = [];
  const price = (d: number, days: number, retail: number, cost: number, reason: string, key: number): PriceRow => ({
    from: d,
    entered: `${addDays(start, d - days)} ${pad(between(8, 17, K.price, key, d), 2)}:${pad(between(0, 59, K.price, key, d, 1), 2)}:${pad(between(0, 59, K.price, key, d, 2), 2)}`,
    retail,
    cost,
    reason,
  });
  const costOf = (retail: number, vat: number, margin: number): number => Math.round((retail / (1 + vat)) * (1 - margin));
  const barcodeOf = (sku: string): string => `5060${sku}${pad((Number(sku) * 7) % 1000, 3)}`;

  let tradeBrand = 0;
  const addCore = (item: Item, dept: number, own: boolean, brand: 'own' | 'supplier' | 'trade', sku: string, dogLine: number): void => {
    const [label, retail, weight, supplier, small] = item;
    if (scale === 'small' && !small) return;
    const sup = supplierOf(supplier);
    const name = brand === 'own' ? `${OWN} ${label}` : brand === 'supplier' ? `${SUPPLIERS[sup].name.split(' ')[0]} ${label}` : `${TRADE_BRANDS[tradeBrand++ % TRADE_BRANDS.length]} ${label}`;
    const vat = dept === 4 ? 0 : 0.2;
    const n = Number(sku);
    const margin = DEPARTMENT_MARGIN[dept] + (own ? 0.05 : 0) + (chance(K.price, n) - 0.5) * 0.06;
    const first = price(7 * between(0, 47, K.price, n, 9), 4, retail, costOf(retail, vat, margin), 'new line', n);
    // The website sells the bulky lines: anything at twelve pounds or more.
    // The wholesalers' lines are a long tail: some sell a fifth of what the best of them do.
    const pace = brand === 'trade' ? 0.18 + 0.82 * chance(K.affinity, n, 1) * chance(K.affinity, n, 2) : 1;
    const webWeight = retail >= 1200 ? weight * pace * (dept === 0 ? 2.2 : 1) * (dogLine >= 0 ? DOG_FOOD_WEIGHT.web : 1) : 0;
    products.push({
      name, dept, own, range: '', vat, barcode: barcodeOf(sku), weight: weight * pace * (dogLine >= 0 ? DOG_FOOD_WEIGHT.shop : 1), webWeight, dogLine,
      skus: [{ sku, supplier: sup, from: 0, replaces: null, prices: [first], keyed: [first] }],
    });
  };
  OWN_DRY_DOG.forEach((item, i) => addCore(item, 0, true, 'own', String(104010 + i), scale === 'small' && !item[4] ? -1 : i));
  const nextSku = [104020, 105010, 106010, 107010, 108010, 109010];
  for (const group of CORE) for (const item of group.items) addCore(item, group.dept, group.own, group.brand, String(nextSku[group.dept]++), -1);
  const coreCount = products.length;
  const dogLines = products.filter((p) => p.dogLine >= 0);

  // Price rises on two Mondays, a year apart, for about half the range each time.
  const rise = (p: Product, d: number, by: number, key: number): void => {
    const sku = p.skus[p.skus.length - 1];
    const now = sku.prices[sku.prices.length - 1];
    const row = price(d, between(3, 6, K.price, key, d, 3), shelf(now.retail * by), Math.round(now.cost * (1 + (by - 1) * 0.85)), 'price change', key);
    sku.prices.push(row);
    sku.keyed.push(row);
  };
  const rises: [string, number][] = [['2025-04-07', 1.04], ['2026-04-06', 1.03]];
  // A stock number changes when the supplier does. The barcode on the pack stays as it was.
  const changes: { product: Product; supplier: number; d: number; sku: string; viaBarcode: boolean; saving: number }[] = [];
  MOVED[scale].forEach(([label, supplier, date], i) => {
    const product = products.find((p) => p.name.endsWith(` ${label}`));
    if (product) changes.push({ product, supplier: supplierOf(supplier), d: day(date), sku: String(617401 + i), viaBarcode: false, saving: 0.97 + chance(K.price, i, 77) * 0.05 });
  });
  // Of the dog food lines the first five carry the old number in replaces_sku. The rest can only be matched by barcode.
  dogLines.forEach((product, i) => {
    changes.push({ product, supplier: MARIS_VALE, d: day(DATES.supplierSwitch), sku: String(618201 + product.dogLine), viaBarcode: scale === 'full' ? i >= 5 : i >= 2, saving: 0.94 });
  });
  const events: { d: number; run: () => void }[] = [];
  for (const [date, by] of rises) {
    products.slice(0, coreCount).forEach((p, i) => {
      if (chance(K.price, i, day(date)) < 0.45) events.push({ d: day(date), run: () => rise(p, day(date), by, i) });
    });
  }
  for (const change of changes) {
    events.push({
      d: change.d,
      run: () => {
        const old = change.product.skus[0];
        const now = old.prices[old.prices.length - 1];
        const row = price(change.d, 5, now.retail, Math.round(now.cost * change.saving), 'supplier change', Number(change.sku));
        change.product.skus.push({ sku: change.sku, supplier: change.supplier, from: change.d, replaces: change.viaBarcode ? null : old.sku, prices: [row], keyed: [row] });
      },
    });
  }
  // After today: four lines go up on Monday 22 June, keyed the Wednesday before.
  const juneRise = day('2026-06-22');
  [9, 17, 24, 30].forEach((i) => {
    if (i < coreCount && products[i].dogLine < 0) events.push({ d: juneRise, run: () => rise(products[i], juneRise, 1.02, i) });
  });
  events.sort((a, b) => a.d - b.d);
  for (const event of events) event.run();
  // Two prices were keyed wrong and corrected before they took effect. The later entry is the one that stands.
  [5, 31].slice(0, scale === 'full' ? 2 : 1).forEach((i) => {
    const sku = products[Math.min(i, coreCount - 1)].skus[0];
    const good = sku.prices.find((row) => row.reason === 'price change') ?? sku.prices[0];
    const wrong: PriceRow = { ...good, retail: good.retail * 10, entered: `${addDays(good.entered.slice(0, 10), -1)} 16:42:10` };
    const fixed: PriceRow = { ...good, reason: 'correction', entered: `${good.entered.slice(0, 10)} 09:05:31` };
    sku.keyed.splice(sku.keyed.indexOf(good), 1, wrong, fixed);
  });

  // The seasonal ranges: bought once, sold through, cleared.
  const estateShare = shops.length / SHOPS.length;
  const ranges = RANGES.map((spec, r) => {
    const items = spec.items.filter((item) => scale === 'full' || item[4]);
    const first = products.length;
    items.forEach(([label, retail, own, supplier], i) => {
      const sku = String(205010 + r * 100 + i);
      const n = Number(sku);
      const margin = DEPARTMENT_MARGIN[6] + (own ? 0.03 : 0) + (chance(K.price, n) - 0.5) * 0.06;
      const launch = day(spec.launch);
      const cost = costOf(retail, 0.2, margin);
      const rows = [
        price(launch - 28, 6, retail, cost, 'new line', n),
        price(day(spec.clearance), 4, shelf(retail * spec.steps[0]), cost, 'clearance', n),
        price(day(spec.clearance) + 14, 4, shelf(retail * spec.steps[1]), cost, 'clearance', n),
      ];
      products.push({
        name: own ? `${OWN} ${label}` : label, dept: 6, own, range: spec.name, vat: 0.2, barcode: barcodeOf(sku), weight: 0, webWeight: 0, dogLine: -1,
        skus: [{ sku, supplier: supplierOf(supplier), from: 0, replaces: null, prices: rows, keyed: [...rows] }],
      });
    });
    const launch = Math.floor(day(spec.launch) / 7);
    const clearance = Math.floor(day(spec.clearance) / 7);
    const ends = Math.floor(day(spec.ends) / 7);
    return { spec, first, count: items.length, launch, clearance, ends, bought: Math.round((spec.bought * estateShare * items.length) / spec.items.length) };
  });

  const skuOn = (p: Product, d: number): Sku => (p.skus.length > 1 && d >= p.skus[1].from ? p.skus[1] : p.skus[0]);
  const priceOn = (sku: Sku, d: number): PriceRow => {
    let found = sku.prices[0];
    for (const row of sku.prices) if (row.from <= d) found = row;
    return found;
  };

  // ---------------------------------------------------------------------------------------------- what each place stocks

  // Every shop ranges the best sellers. Of the rest each shop has its own pick, and a bigger shop picks more.
  // The dog food lines are in every shop.
  const byWeight = products.slice(0, coreCount).map((p, i) => ({ i, weight: p.dogLine >= 0 ? 1e9 : p.weight })).sort((a, b) => b.weight - a.weight || a.i - b.i);
  const rank = new Array<number>(coreCount);
  byWeight.forEach((entry, position) => (rank[entry.i] = position));
  const DC = shops.length;
  const places = shops.length + 1;
  const ranged: number[][] = shops.map((s) => {
    const everywhere = scale === 'full' ? 36 : 13;
    const lines = scale === 'full' ? 45 + s.sqft / 170 : 17 + s.sqft / 430;
    const share = (lines - everywhere) / (coreCount - everywhere);
    return products.slice(0, coreCount).flatMap((_, i) => (rank[i] < everywhere || chance(K.rank, s.n, i, 5) < share ? [i] : []));
  });
  ranged.push(products.slice(0, coreCount).flatMap((p, i) => (p.webWeight > 0 ? [i] : [])));
  const taste = (place: number, i: number): number => (place === DC ? 1 : 0.7 + chance(K.affinity, shops[place].n, i) * 0.6);
  /** What a line normally sells at a place in a week, in pence at the shelf price: the yardstick for stock and for gaps. */
  const usual: Float64Array[] = [];
  const webWeekly = shops.reduce((sum, _, s) => sum + (s === shops.findIndex((x) => x.no === OLD_WENDLE) ? 0 : base[s]), 0) * WEB_SHARE * 1.04;
  for (let place = 0; place < places; place++) {
    const row = new Float64Array(coreCount);
    const weights = ranged[place].map((i) => (place === DC ? products[i].webWeight : products[i].weight * taste(place, i)));
    const sum = weights.reduce((a, b) => a + b, 0);
    const weekly = place === DC ? webWeekly : base[place] * 1.04 * 0.9;
    ranged[place].forEach((i, k) => (row[i] = (weekly * weights[k]) / sum));
    usual.push(row);
  }
  const regionOf = (place: number): string => (place === DC ? 'DC' : shops[place].region === 'Coast' ? 'K' : 'NC');
  const open = (place: number, week: number): boolean => place === DC || (weekEnd(week) >= shops[place].firstDay && week * 7 <= shops[place].lastDay);

  // ---------------------------------------------------------------------------------------------- gaps on the shelf

  // out[place][line][week]: the line was out of stock at that place on the Sunday night.
  const out: Uint8Array[][] = [];
  for (let place = 0; place < places; place++) out.push(products.slice(0, coreCount).map(() => new Uint8Array(lastWeek + 2)));
  const lastOut: Int32Array[] = [];
  for (let place = 0; place < places; place++) lastOut.push(new Int32Array(coreCount).fill(-1000));
  const REST_WEEKS = 8;
  const storyWeek = Math.floor(day(DATES.storyFrom) / 7);
  const inStory = (i: number, week: number): boolean => products[i].dogLine >= 0 && week >= storyWeek;

  // Ordinary gaps. Each supplier runs at a steady cost in lost sales week after week; which of its lines are
  // short changes. For the wholesalers the shortage sits mostly in one department, and moves on each month.
  for (let week = detailWeek; week <= lastWeek; week++) {
    const sunday = weekEnd(week);
    const tight = 2 + (monthOf(Math.min(sunday, lastIndex)) % 4);
    for (let supplier = 0; supplier < 8; supplier++) {
      const lines: { place: number; i: number; value: number; weight: number }[] = [];
      let sells = 0;
      let carried = 0;
      for (let place = 0; place < places; place++) {
        if (!open(place, week)) continue;
        for (const i of ranged[place]) {
          const product = products[i];
          if (skuOn(product, week * 7).supplier !== supplier || inStory(i, week)) continue;
          const value = usual[place][i] / (1 + product.vat);
          sells += value;
          if (out[place][i][week] === 1) carried += value;
          // A line that has just been short at a place is watched for a while, and does not run out again there.
          else if (week - lastOut[place][i] > REST_WEEKS) lines.push({ place, i, value, weight: ((WHOLESALERS.includes(supplier) && product.dept === tight ? 8 : 1) * 1e9) / (value * (value + GAP_SKEW)) });
        }
      }
      let room = sells * GAP_RATE[scale] * SUPPLIERS[supplier].gaps - carried;
      for (let pick = 0; room > 0 && lines.length > 0 && pick < 60; pick++) {
        let at = chance(K.gap, week, supplier, pick) * lines.reduce((sum, line) => sum + line.weight, 0);
        let k = 0;
        while (k < lines.length - 1 && (at -= lines[k].weight) >= 0) k++;
        const [line] = lines.splice(k, 1);
        // One that would overshoot by a long way is passed over for a smaller one.
        if (line.value > room * 1.6 && pick < 50) continue;
        const roll = chance(K.gap, week, supplier, pick, 1);
        const weeks = roll < 0.7 ? 1 : roll < 0.95 ? 2 : 3;
        for (let w = week; w < week + weeks && w <= lastWeek && !inStory(line.i, w); w++) {
          out[line.place][line.i][w] = 1;
          lastOut[line.place][line.i] = w;
        }
        room -= line.value;
      }
    }
  }
  // The dog food lines once Maris Vale's deliveries start to slip. A shop that runs out early stays out.
  for (const [date, gaps] of Object.entries(scale === 'small' ? { ...SHELF_GAPS, ...SHELF_GAPS_SMALL } : SHELF_GAPS)) {
    const week = Math.floor(day(date) / 7);
    if (week > lastWeek) continue;
    for (let place = 0; place < places; place++) {
      if (!open(place, week)) continue;
      const share = gaps[regionOf(place) as 'NC' | 'K' | 'DC'];
      if (share === undefined) continue;
      for (const i of ranged[place]) {
        const line = products[i].dogLine;
        if (line < 0) continue;
        const early = place !== DC && shops[place].no === SALLOW_QUAY ? 0.2 : 1;
        if (chance(K.rank, place === DC ? 999 : shops[place].n, line) * early < share[line % 2 === 0 ? 1 : 0]) out[place][i][week] = 1;
      }
    }
  }
  /** Days of the week a line could not be bought at a place. */
  const daysOut = (place: number, i: number, week: number): number => {
    const now = out[place][i][week] === 1;
    const before = week > detailWeek && out[place][i][week - 1] === 1;
    const key = place === DC ? 999 : shops[place].n;
    if (now && before) return 7;
    if (now) return between(1, 4, K.gap, key, i, week, 7);
    if (before) return between(1, 4, K.gap, key, i, week, 8);
    return 0;
  };
  /** Whether a line is out at a place on a night: gone from the day it ran out, back from the day the van came. */
  const outOn = (place: number, i: number, d: number): boolean => {
    const week = Math.floor(d / 7);
    const gone = daysOut(place, i, week);
    if (gone === 0) return false;
    if (gone === 7) return true;
    return out[place][i][week] === 1 ? d % 7 >= 7 - gone : d % 7 < gone;
  };

  // ---------------------------------------------------------------------------------------------- the seasonal buys

  // For each range: what each shop was sent of each line, and what it sold each week at full price and on clearance.
  const seasonal = ranges.map((range) => {
    const { spec } = range;
    const stockists = shops.flatMap((s, i) => (weekEnd(range.launch) >= s.firstDay && range.launch * 7 <= s.lastDay ? [i] : []));
    const lineWeights = products.slice(range.first, range.first + range.count).map((p, i) => ((0.7 + chance(K.range, range.first + i) * 0.6) * 2400) / (p.skus[0].prices[0].retail + 900));
    const perLine = apportion(range.bought, lineWeights);
    const weeksOnSale = range.clearance - range.launch;
    const sold: { full: Int32Array; cleared: Int32Array; sent: number }[][] = [];
    perLine.forEach((bought, k) => {
      const perShop = apportion(bought, stockists.map((s) => size[s] * (0.85 + chance(K.range, s, range.first + k) * 0.3)));
      sold.push(
        shops.map((shop, s) => {
          const sent = stockists.includes(s) ? perShop[stockists.indexOf(s)] : 0;
          const full = new Int32Array(lastWeek + 2);
          const cleared = new Int32Array(lastWeek + 2);
          const rate = Math.min(1, spec.sellThrough + (chance(K.range, shop.n, range.first + k, 1) - 0.5) * spec.spread);
          const atFull = apportion(Math.round(sent * rate), spec.curve.slice(0, weeksOnSale));
          atFull.forEach((units, w) => {
            if (range.launch + w <= lastWeek) full[range.launch + w] = units;
          });
          const atClearance = apportion(Math.round((sent - Math.round(sent * rate)) * Math.min(1, spec.cleared + (chance(K.range, shop.n, range.first + k, 2) - 0.5) * 0.2)), spec.clearanceCurve);
          atClearance.forEach((units, w) => {
            if (range.clearance + w <= lastWeek) cleared[range.clearance + w] = units;
          });
          // A shop that has shut sells nothing more.
          for (let w = 0; w <= lastWeek; w++) if (w * 7 > shop.lastDay) full[w] = cleared[w] = 0;
          return { full, cleared, sent };
        }),
      );
    });
    return { ...range, sold };
  });
  /** Units of a seasonal line a shop holds at the end of a week. */
  const seasonalStock = (r: number, k: number, s: number, week: number): number => {
    const range = seasonal[r];
    const line = range.sold[k][s];
    const [first, second] = range.spec.delivered.map((date) => Math.floor(day(date) / 7));
    if (week * 7 > shops[s].lastDay) return 0;
    let held = week >= second ? line.sent : week >= first ? Math.round(line.sent * 0.6) : 0;
    for (let w = range.launch; w <= week; w++) held -= line.full[w] + line.cleared[w];
    return Math.max(0, held);
  };

  // ---------------------------------------------------------------------------------------------- what the tills rang

  const SALES = ['store_no', 'week_ending', 'sku', 'price_type', 'line_type', 'units', 'gross_amount', 'discount_amount', 'vat_amount'];
  const salesRows = new Map<number, Value[][]>();
  /** What each shop's tills took for products each week, in pence: the figure the Z-reads have to agree with. */
  const taken: Float64Array[] = shops.map(() => new Float64Array(lastWeek + 1));
  const vatIn = (paid: number, rate: number): number => Math.round((paid * rate) / (1 + rate));
  const onPromotion = (i: number, week: number): boolean => products[i].dogLine < 0 && chance(K.promo, i, week >> 1) < 0.09;

  for (let week = 0; week <= lastWeek; week++) {
    const rows: Value[][] = [];
    shops.forEach((shop, s) => {
      const due = weekTarget(s, week);
      if (due === 0) return;
      if (week < detailWeek) {
        taken[s][week] = Math.round(due);
        return;
      }
      const ending = dates[weekEnd(week)];
      const friday = week * 7 + 4;
      let total = 0;
      const row = (sku: string, type: string, line: string, units: number, gross: number, discount: number, vat: number): void => {
        rows.push([shop.no, ending, sku, type, line, units, money(gross), money(discount), money(vatIn(gross - discount, vat))]);
        total += line === 'SALE' ? gross - discount : discount - gross;
      };

      // Sales rung on a department key instead of scanned: about one and a half percent of the week.
      const keyed = due * (0.009 + chance(K.key, shop.n, week) * 0.012);
      const first = between(0, 6, K.key, shop.n, week, 1);
      [first, (first + 3) % 7].forEach((dept, n) => {
        const amount = Math.round(keyed * (n === 0 ? 0.6 : 0.4));
        row(`DK0${dept + 1}`, 'FULL', 'SALE', Math.max(1, Math.round(amount / 650)), amount, 0, dept === 4 ? 0 : 0.2);
      });

      // The seasonal ranges sell what the plan says.
      seasonal.forEach((range) => {
        range.sold.forEach((line, k) => {
          const units = line[s].full[week] + line[s].cleared[week];
          if (units === 0) return;
          const product = products[range.first + k];
          const retail = priceOn(product.skus[0], friday).retail;
          row(product.skus[0].sku, 'FULL', 'SALE', units, units * retail, 0, 0.2);
          // A member of staff buys one now and then.
          if (chance(K.staff, shop.n, week, range.first + k) < 0.02 && line[s].full[week] > 0) row(product.skus[0].sku, 'STAFF', 'SALE', 1, retail, Math.round(retail * 0.15), 0.2);
        });
      });

      // The rest of the week is shared over the core lines the shop ranges.
      const lines = ranged[s];
      const pull = lines.map((i) => {
        const product = products[i];
        const winter = product.dept !== 4 ? 1 : [0, 1, 2, 3, 4, 5, 6, 7, 8, 44, 45, 46, 47, 48, 49, 50, 51].includes(week % 52) ? 1.35 : week % 52 > 13 && week % 52 < 40 ? 0.75 : 1;
        return usual[s][i] * winter * (1 - daysOut(s, i, week) / 7) * (onPromotion(i, week) ? 1.5 : 1) * (0.8 + chance(K.week, shop.n, i, week) * 0.4);
      });
      const pullSum = pull.reduce((a, b) => a + b, 0);
      const rest = Math.max(due * 0.4, due - total);
      const plan = lines.map((i, k) => {
        const product = products[i];
        const current = skuOn(product, friday);
        const retail = priceOn(current, friday).retail;
        const promoted = onPromotion(i, week);
        // What a unit brings in once the promotion discount is off, so the week still comes to what it should.
        const wanted = (rest * pull[k]) / pullSum / (promoted ? retail * 0.83 : retail);
        const units = Math.floor(wanted) + (chance(K.week, shop.n, i, week, 1) < wanted - Math.floor(wanted) ? 1 : 0);
        let promo = promoted ? Math.round(units * 0.85) : 0;
        let full = units - promo;
        const staff = chance(K.staff, shop.n, i, week) < 6 / lines.length && units > 1 ? 1 : 0;
        if (staff === 1 && full > 0) full -= 1;
        else if (staff === 1) promo -= 1;
        const refund = units > 0 && chance(K.refund, shop.n, i, week) < 7 / lines.length ? 1 : 0;
        return { product, current, retail, full, promo, staff, refund };
      });
      // Whole units never land on the figure exactly. The difference is put right a unit at a time, dearest lines first.
      const paid = (line: (typeof plan)[number]): number => line.full * line.retail + line.promo * (line.retail - Math.round(line.retail * 0.2)) + line.staff * (line.retail - Math.round(line.retail * 0.15)) - line.refund * line.retail;
      let short = rest - plan.reduce((sum, line) => sum + paid(line), 0);
      for (const line of [...plan].sort((x, y) => y.retail - x.retail || (x.current.sku < y.current.sku ? -1 : 1))) {
        const add = Math.max(-line.full, short > 0 ? Math.floor(short / line.retail) : Math.ceil(short / line.retail));
        line.full += add;
        short -= add * line.retail;
      }
      for (const line of plan) {
        const { product, current, retail } = line;
        // The week a stock number changes, the last of the old one is still going through the tills.
        if (product.skus.length > 1 && line.full > 0) {
          const since = Math.floor((friday - product.skus[1].from) / 7);
          const old = since === 0 ? Math.round(line.full * 0.3) : since === 1 ? Math.round(line.full * 0.08) : 0;
          const was = priceOn(product.skus[0], friday).retail;
          if (old > 0 && was === retail) {
            row(product.skus[0].sku, 'FULL', 'SALE', old, old * was, 0, product.vat);
            line.full -= old;
          }
        }
        if (line.full > 0) row(current.sku, 'FULL', 'SALE', line.full, line.full * retail, 0, product.vat);
        if (line.promo > 0) row(current.sku, 'PROMO', 'SALE', line.promo, line.promo * retail, line.promo * Math.round(retail * 0.2), product.vat);
        if (line.staff > 0) row(current.sku, 'STAFF', 'SALE', 1, retail, Math.round(retail * 0.15), product.vat);
        if (line.refund > 0) row(current.sku, 'FULL', 'REFUND', 1, retail, 0, product.vat);
      }
      taken[s][week] = total;
    });
    if (rows.length > 0) salesRows.set(week, rows);
  }
  // Sallow Quay's week ending 15 March 2026 went into the first export twice.
  const doubled = (salesRows.get(Math.floor(day(DATES.doubledWeek) / 7)) ?? []).filter((row) => row[0] === SALLOW_QUAY);

  // The Z-read: each day's share of the week, with gift cards and carrier bags on top.
  const TILLS = ['store_no', 'trading_date', 'transactions', 'takings', 'non_merchandise', 'over_short', 'tills_reporting'];
  const tillRows: Value[][][] = [];
  for (let d = 0; d <= lastIndex; d++) tillRows.push([]);
  shops.forEach((shop, s) => {
    const spend = 1875 * (s === hexby ? 1 : 0.94 + chance(K.till, shop.n) * 0.12);
    for (let week = 0; week <= lastWeek; week++) {
      const days: number[] = [];
      for (let d = week * 7; d < week * 7 + 7 && d <= lastIndex; d++) if (target[s][d] > 0) days.push(d);
      if (days.length === 0) continue;
      const split = apportion(Math.round(taken[s][week]), days.map((d) => target[s][d]));
      days.forEach((d, k) => {
        // The tills and the product report never agree to the penny.
        const rung = split[k] + (chance(K.till, shop.n, d, 1) < 0.4 ? between(-200, 200, K.till, shop.n, d, 2) : 0);
        const extras = Math.round(rung * (0.001 + chance(K.till, shop.n, d, 3) * 0.002)) + (chance(K.till, shop.n, d, 4) < 0.15 ? 500 * between(2, 10, K.till, shop.n, d, 5) : 0);
        const quiet = s === hexby && d >= roadworksFrom && d <= roadworksTo ? ROADWORKS.takings / ROADWORKS.customers : 1;
        const basket = spend * quiet * (1 + 0.02 * (Number(dates[d].slice(0, 4)) - 2026)) * (0.97 + chance(K.till, shop.n, d, 6) * 0.06);
        const overShort = chance(K.till, shop.n, d, 7) < 0.3 ? between(-400, 400, K.till, shop.n, d, 8) : 0;
        tillRows[d].push([shop.no, dates[d], Math.max(1, Math.round(rung / basket)), money(rung + extras), money(extras), money(overShort), 2 + (shop.sqft > 4000 ? 1 : 0) + (shop.sqft > 6000 ? 1 : 0)]);
      });
    }
  });

  // ---------------------------------------------------------------------------------------------- book stock

  const POSITIONS = ['position_date', 'location_code', 'sku', 'on_hand', 'ranged'];
  const location = (place: number): string => (place === DC ? 'DC1' : `L${shops[place].n}`);
  const placeKey = (place: number): number => (place === DC ? 999 : shops[place].n);
  /** Book stock of a core line at a place on a Sunday when it is in stock: between one and five weeks of sales. */
  const held = (place: number, i: number, week: number): number => {
    const product = products[i];
    const weekly = usual[place][i] / priceOn(skuOn(product, week * 7), week * 7).retail;
    const cycle = 2 + ((placeKey(place) + i) % 3);
    const cover = 2.3 + ((placeKey(place) * 3 + i * 5 - week + 1040) % cycle) + chance(K.cover, placeKey(place), i, week) * 0.8;
    // Twice a year the shop counts everything, and the book figure jumps to what is really there.
    const counted = place !== DC && (week + placeKey(place)) % 26 === 0 ? 0.75 + chance(K.cover, placeKey(place), i, week, 1) * 0.6 : 1;
    return Math.max(1, Math.round(weekly * cover * counted));
  };
  /** Rows for one night. On a Sunday the figures are the week's close; other nights sit between two Sundays. */
  const positions = (d: number): Value[][] => {
    const rows: Value[][] = [];
    const week = Math.floor(d / 7);
    const sunday = d % 7 === 6;
    for (let place = 0; place < places; place++) {
      if (place !== DC && (d < shops[place].firstDay || d > shops[place].lastDay)) continue;
      const key = placeKey(place);
      for (const i of ranged[place]) {
        const product = products[i];
        const current = skuOn(product, d);
        let onHand: number;
        if (outOn(place, i, d)) {
          // Out is zero on the book as often as not, and below zero the rest of the time: sold before it was
          // booked in. A line that simply never arrived sits at zero.
          const roll = chance(K.night, key, i, sunday ? week : d);
          onHand = roll < 0.5 || inStory(i, week) ? 0 : -between(1, 6, K.night, key, i, sunday ? week : d, 1);
        } else if (sunday) {
          onHand = held(place, i, week);
        } else {
          // Run down from last Sunday towards the next, or just delivered if it was out.
          const before = week > detailWeek && out[place][i][week - 1] === 0 ? held(place, i, week - 1) : held(place, i, week) + 6;
          const after = out[place][i][week] === 0 ? held(place, i, week) : 1;
          onHand = Math.max(1, Math.round(before + ((after - before) * (d % 7 + 1)) / 7));
        }
        rows.push([dates[d], location(place), current.sku, onHand, 'Y']);
        // The last of an old stock number sits on the book for a fortnight after the change, no longer ranged.
        if (product.skus.length > 1 && d >= product.skus[1].from && d < product.skus[1].from + 14) {
          rows.push([dates[d], location(place), product.skus[0].sku, between(1, 5, K.night, key, i, 3), 'N']);
        }
      }
      if (place === DC) continue;
      // Seasonal lines: ranged while on sale and in stock, listed after that only if some is left.
      seasonal.forEach((range, r) => {
        for (let k = 0; k < range.count; k++) {
          const left = seasonalStock(r, k, place, sunday ? week : week - 1);
          if (left === 0) continue;
          rows.push([dates[d], location(place), products[range.first + k].skus[0].sku, left, week >= range.launch && week <= range.ends ? 'Y' : 'N']);
        }
      });
    }
    return rows;
  };

  // ---------------------------------------------------------------------------------------------- purchase orders

  const poLines: PoLine[] = [];
  let poNumber = 240000;
  const drops: [string, number[]][] = [
    ['N', shops.flatMap((s, i) => (s.region === 'North' ? [i] : []))],
    ['C', shops.flatMap((s, i) => (s.region === 'Central' ? [i] : []))],
    ['K', shops.flatMap((s, i) => (s.region === 'Coast' ? [i] : []))],
    ['DC1', [DC]],
  ];
  const firstOrder = day(DATES.detail);
  /** A fortnight of a line's sales through a drop, in whole cases of six. */
  const orderSize = (i: number, served: number[], d: number): number => {
    const retail = priceOn(skuOn(products[i], d), d).retail;
    const weekly = served.reduce((sum, place) => sum + usual[place][i], 0) / retail;
    return Math.max(6, Math.ceil((weekly * 2) / 6) * 6);
  };
  // Core lines are ordered a fortnight at a time, half the lines one week and half the next.
  for (let week = detailWeek; week <= lastWeek; week++) {
    for (let supplier = 0; supplier < 8; supplier++) {
      const terms = SUPPLIERS[supplier];
      const ordered = week * 7 + terms.orderDay;
      if (ordered < firstOrder || ordered > lastIndex) continue;
      const due = ordered + terms.lead;
      for (const [to, served] of drops) {
        const lines = products.slice(0, coreCount).flatMap((p, i) => {
          if (skuOn(p, ordered).supplier !== supplier) return [];
          if (to === 'DC1' && p.webWeight === 0) return [];
          if (supplier !== MARIS_VALE) return i % 2 === week % 2 ? [i] : [];
          // Maris Vale sends the drops one half of its lines each week, and the website's warehouse each half once in four weeks.
          const second = p.dogLine % 2 === 0;
          if (to === 'DC1') return week % 4 === (second ? 1 : 2) ? [i] : [];
          return week % 2 === (second ? 1 : 0) ? [i] : [];
        });
        if (lines.length === 0) continue;
        poNumber += 1;
        lines.forEach((i, n) => {
          poLines.push({ id: `PO${poNumber}-${pad(n + 1, 2)}`, supplier, sku: skuOn(products[i], ordered + 10).sku, to, ordered, due, quantity: orderSize(i, served, ordered), received: due });
        });
      }
    }
  }
  // The seasonal buys: two deliveries to each drop, weeks before the range goes on sale.
  seasonal.forEach((range) => {
    range.spec.delivered.forEach((date, n) => {
      const due = day(date);
      if (due - 21 > lastIndex) return;
      for (const [to, served] of drops.slice(0, 3)) {
        const bySupplier = new Map<number, number>();
        for (let k = 0; k < range.count; k++) {
          const product = products[range.first + k];
          const sent = served.reduce((sum, s) => sum + range.sold[k][s].sent, 0);
          const quantity = n === 0 ? Math.round(sent * 0.6) : sent - Math.round(sent * 0.6);
          if (quantity === 0) continue;
          const supplier = product.skus[0].supplier;
          if (!bySupplier.has(supplier)) bySupplier.set(supplier, (poNumber += 1));
          const count = poLines.filter((line) => line.id.startsWith(`PO${bySupplier.get(supplier)}-`)).length;
          poLines.push({ id: `PO${bySupplier.get(supplier)}-${pad(count + 1, 2)}`, supplier, sku: product.skus[0].sku, to, ordered: due - 21 - n, due, quantity, received: due, buy: true });
        }
      }
    });
  });
  // Maris Vale: the orders that slipped.
  for (const line of poLines) {
    if (line.supplier !== MARIS_VALE) continue;
    const when = MARIS_VALE_RECEIVED[dates[line.due]]?.[line.to as 'N' | 'C' | 'K' | 'DC1'];
    if (when !== undefined) line.received = day(when);
  }
  // Everyone else: a few lines late each month, some of them delivered short first; now and then a line
  // cancelled, and a due date keyed before its order date.
  const others = [0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].filter((supplier) => scale === 'full' || SUPPLIERS[supplier].small);
  const dueIn = new Map<string, PoLine[]>();
  for (const line of poLines) {
    if (line.supplier === MARIS_VALE || line.due > lastIndex + 30) continue;
    const key = `${dates[line.due].slice(0, 7)}/${line.supplier}`;
    dueIn.set(key, [...(dueIn.get(key) ?? []), line]);
  }
  for (const [key, lines] of dueIn) {
    const [month, supplierText] = key.split('/');
    const supplier = Number(supplierText);
    if (supplier >= 8 || lines.length < 6) continue;
    const m = Number(month.slice(0, 4)) * 12 + Number(month.slice(5));
    // Corbeck Feeds runs at about 95% on time in full, the rest nearer 97%.
    const late = LATE_LINES[month]?.[others.indexOf(supplier)] ?? (supplier === CORBECK ? between(3, 4, K.late, supplier, m) : between(1, 3, K.late, supplier, m));
    for (let n = 0, tries = 0; n < late && tries < 40; tries++) {
      const line = lines[Math.floor(chance(K.late, supplier, m, tries) * lines.length)];
      if (line.received !== line.due) continue;
      n += 1;
      line.received = line.due + between(1, 6, K.late, supplier, m, n, 1);
      if (chance(K.late, supplier, m, n, 2) < 0.4) line.part = { day: line.due, quantity: Math.round(line.quantity * (0.5 + chance(K.late, supplier, m, n, 3) * 0.3)) };
    }
  }
  poLines.forEach((line, n) => {
    if (line.supplier === MARIS_VALE || line.buy === true || line.received !== line.due) return;
    const roll = chance(K.po, n);
    if (roll < 0.005) {
      // A due date that cannot be right. The goods still came when they came.
      line.due = line.ordered - between(1, 20, K.po, n, 1);
    } else if (roll < 0.009) {
      line.cancelled = line.ordered + between(1, 3, K.po, n, 2);
      line.received = undefined;
    } else if (roll < 0.3) {
      line.received = line.due - 1;
    }
  });
  const PO = ['po_line_id', 'supplier_code', 'sku', 'deliver_to', 'order_date', 'due_date', 'received_date', 'qty_ordered', 'qty_received', 'status'];
  /** A line as the purchasing module would show it at the end of a day. */
  const poRow = (line: PoLine, d: number): Value[] => {
    const head = [line.id, SUPPLIERS[line.supplier].code, line.sku, line.to, dates[line.ordered], dates[line.due]];
    if (line.cancelled !== undefined && line.cancelled <= d) return [...head, null, line.quantity, 0, 'cancelled'];
    if (line.received !== undefined && line.received <= d) return [...head, dates[line.received], line.quantity, line.quantity, 'received'];
    if (line.part !== undefined && line.part.day <= d) return [...head, dates[line.part.day], line.quantity, line.part.quantity, 'part'];
    return [...head, null, line.quantity, 0, 'open'];
  };
  const poChanged = (line: PoLine, d: number): boolean => line.ordered === d || line.received === d || line.cancelled === d || line.part?.day === d;

  // ---------------------------------------------------------------------------------------------- website orders

  const webLines: WebLine[] = [];
  const webRange = ranged[DC];
  let orderNumber = 4100000;
  let owed = 0;
  const customers = Math.round(9000 * estateShare);
  for (let d = firstOrder; d <= lastIndex; d++) {
    const week = Math.floor(d / 7);
    let shopsTook = 0;
    for (let s = 0; s < shops.length; s++) shopsTook += taken[s][week];
    owed += shopsTook * WEB_SHARE * WEB_DAY_SHARE[d % 7];
    const weights = webRange.map((i) => (outOn(DC, i, d) ? 0 : products[i].webWeight));
    const weightSum = weights.reduce((a, b) => a + b, 0);
    let n = 0;
    while (owed > 0 && n < 4000) {
      orderNumber += 1;
      const order = `W${orderNumber}`;
      const at = `${dates[d]} ${pad(between(6, 23, K.web, d, n), 2)}:${pad(between(0, 59, K.web, d, n, 1), 2)}:${pad(between(0, 59, K.web, d, n, 2), 2)}`;
      const customer = `C${pad(10000 + Math.floor(chance(K.web, d, n, 3) * chance(K.web, d, n, 4) * customers), 5)}`;
      const lineCount = chance(K.web, d, n, 5) < 0.55 ? 1 : chance(K.web, d, n, 6) < 0.7 ? 2 : 3;
      const cancelled = chance(K.web, d, n, 7) < 0.012 ? d + between(0, 1, K.web, d, n, 8) : undefined;
      const dispatched = cancelled === undefined ? d + (chance(K.web, d, n, 9) < 0.6 ? 1 : chance(K.web, d, n, 10) < 0.75 ? 2 : 3) : undefined;
      let orderValue = 0;
      for (let k = 0; k < lineCount; k++) {
        let roll_ = chance(K.web, d, n, 11, k) * weightSum;
        let pick = 0;
        while (pick < webRange.length - 1 && (roll_ -= weights[pick]) >= 0) pick++;
        const product = products[webRange[pick]];
        const retail = priceOn(skuOn(product, d), d).retail;
        const roll = chance(K.web, d, n, 12, k);
        const quantity = roll < 0.25 ? 1 : roll < 0.6 ? 2 : roll < 0.75 ? 3 : roll < 0.9 ? 4 : 6;
        const amount = quantity * retail;
        const discount = chance(K.web, d, n, 13, k) < 0.12 ? Math.round(amount * 0.1) : 0;
        const returned = dispatched !== undefined && chance(K.web, d, n, 14, k) < 0.022 ? dispatched + between(4, 16, K.web, d, n, 15, k) : undefined;
        webLines.push({ id: `${order}-${k + 1}`, order, at, customer, barcode: product.barcode, quantity, amount, discount, vat: vatIn(amount - discount, product.vat), created: d, dispatched, cancelled, returned });
        orderValue += amount - discount;
        if (cancelled === undefined) owed -= amount - discount;
      }
      // Small orders pay for delivery.
      if (orderValue < 4000) webLines.push({ id: `${order}-${lineCount + 1}`, order, at, customer, barcode: 'DELIVERY', quantity: 1, amount: 395, discount: 0, vat: 66, created: d, dispatched, cancelled });
      n += 1;
    }
  }
  const WEB = ['order_line_id', 'order_id', 'ordered_at', 'customer_ref', 'barcode', 'quantity', 'line_amount', 'discount_amount', 'vat_amount', 'status', 'dispatched_date', 'returned_date'];
  const webRow = (line: WebLine, d: number): Value[] => {
    const head = [line.id, line.order, line.at, line.customer, line.barcode, line.quantity, money(line.amount), money(line.discount), money(line.vat)];
    if (line.cancelled !== undefined && line.cancelled <= d) return [...head, 'cancelled', null, null];
    if (line.returned !== undefined && line.returned <= d) return [...head, 'returned', dates[line.dispatched as number], dates[line.returned]];
    if (line.dispatched !== undefined && line.dispatched <= d) return [...head, 'dispatched', dates[line.dispatched], null];
    return [...head, 'placed', null, null];
  };
  const webChanged = (line: WebLine, d: number): boolean => line.created === d || line.dispatched === d || line.cancelled === d || line.returned === d;

  // ---------------------------------------------------------------------------------------------- the spreadsheets and the product file

  const STORES = ['store_no', 'store_name', 'region', 'format', 'sq_ft', 'opened_date', 'closed_date'];
  const storeRows: Value[][] = shops.map((s) => [s.no, s.name, s.region, s.format, s.sqft, s.opened, s.closed]);

  // The budget is last year's level and two and a half percent, set each December, to the nearest ten pounds.
  const BUDGET = ['store_no', 'week_commencing', 'budget_takings'];
  const budgetRows: Value[][] = [];
  shops.forEach((shop, s) => {
    let sum = 0;
    let count = 0;
    for (let d = 364; d < 728; d++) {
      sum += level[s][d];
      count += 1;
    }
    const levels = [1.025, (sum / count) * 1.025];
    for (let week = detailWeek; week < detailWeek + 104; week++) {
      let due = 0;
      for (let d = week * 7; d < week * 7 + 7; d++) {
        if (d < shop.firstDay || d > shop.lastDay || shut(d)) continue;
        due += base[s] * SEASON[week % 52] * weekOfYear(week) * DAY_SHARE[d % 7] * special(d) * levels[week < detailWeek + 52 ? 0 : 1];
      }
      if (due > 0) budgetRows.push([shop.n, dates[week * 7], money(Math.round(due / 1000) * 1000)]);
    }
  });

  const PRODUCTS = ['sku', 'description', 'department', 'supplier_code', 'supplier_name', 'barcode', 'own_label', 'seasonal_range', 'vat_rate', 'status', 'replaces_sku'];
  const productRows: Value[][] = [];
  for (const product of products) {
    product.skus.forEach((sku, n) => {
      if (sku.from > todayIndex) return;
      const supplier = SUPPLIERS[sku.supplier];
      const replaced = n === 0 && product.skus.length > 1 && product.skus[1].from <= todayIndex;
      productRows.push([
        sku.sku, product.name, DEPARTMENTS[product.dept], supplier.code, supplier.typed[Math.floor(chance(K.typed, Number(sku.sku)) * supplier.typed.length)],
        product.barcode, product.own ? 'Y' : 'N', product.range === '' ? null : product.range, product.vat === 0 ? '0.00' : '0.20', replaced ? 'discontinued' : 'active', sku.replaces,
      ]);
    });
  }
  // The buyer's own spelling of each supplier is on the row keyed last.
  SUPPLIERS.forEach((supplier) => {
    for (let n = productRows.length - 1; n >= 0; n--) {
      if (productRows[n][3] === supplier.code) {
        productRows[n][4] = supplier.name;
        break;
      }
    }
  });

  const PRICES = ['sku', 'effective_date', 'entered_at', 'retail_price', 'cost_price', 'reason'];
  const priceRows: { entered: number; row: Value[] }[] = [];
  for (const product of products) {
    for (const sku of product.skus) {
      for (const row of sku.keyed) priceRows.push({ entered: day(row.entered.slice(0, 10)), row: [sku.sku, addDays(start, row.from), row.entered, money(row.retail), money(row.cost), row.reason] });
    }
  }
  priceRows.sort((a, b) => a.entered - b.entered || (String(a.row[2]) < String(b.row[2]) ? -1 : 1) || (String(a.row[0]) < String(b.row[0]) ? -1 : 1));

  // ---------------------------------------------------------------------------------------------- the files

  const file = (source: string, table: string, name: string, on: string, columns: string[], rows: Value[][]): LandingFile => ({
    path: `landing/${source}/${table}/${name}.csv`,
    source,
    table,
    day: on,
    text: toCsv(columns, rows),
  });
  const lateShop = (row: Value[]): boolean => row[0] === LATE_Z_READ_SHOP && row[1] === DATES.lateZRead;

  return {
    initial() {
      const name = `history-to-${today}`;
      // Everything up to the end of yesterday.
      const upTo = todayIndex - 1;
      const sales: Value[][] = [];
      for (let week = detailWeek; weekEnd(week) <= upTo; week++) sales.push(...(salesRows.get(week) ?? []));
      sales.push(...doubled);
      const tills: Value[][] = [];
      for (let d = 0; d <= upTo; d++) tills.push(...tillRows[d]);
      // The stock system has kept its Sunday nights and nothing else.
      const stock: Value[][] = [];
      for (let week = detailWeek; weekEnd(week) <= upTo; week++) stock.push(...positions(weekEnd(week)));
      return [
        file('pos', 'product_sales', name, today, SALES, sales),
        file('pos', 'till_summary', name, today, TILLS, tills),
        file('sheets', 'budget', name, today, BUDGET, budgetRows),
        file('sheets', 'stores', name, today, STORES, storeRows),
        file('stock', 'po_lines', name, today, PO, poLines.filter((line) => line.ordered <= upTo).map((line) => poRow(line, upTo))),
        file('stock', 'positions', name, today, POSITIONS, stock),
        file('stock', 'price_history', name, today, PRICES, priceRows.filter((p) => p.entered <= upTo).map((p) => p.row)),
        file('stock', 'products', name, today, PRODUCTS, productRows),
        file('web', 'order_lines', name, today, WEB, webLines.filter((line) => line.created <= upTo).map((line) => webRow(line, upTo))),
      ];
    },

    filesFor(on) {
      if (!(on > today && on <= end)) {
        throw new Error(`There are files for the days after ${today} up to ${end}, and ${JSON.stringify(on)} is not one of them.`);
      }
      // A file that arrives on a day holds the day before.
      const d = day(on) - 1;
      const files: LandingFile[] = [];
      // Shop 003's Z-read for Monday 8 June comes a day late.
      const tills = [...tillRows[d].filter((row) => !lateShop(row)), ...(d > 0 ? tillRows[d - 1].filter(lateShop) : [])];
      if (tills.length > 0) files.push(file('pos', 'till_summary', on, on, TILLS, tills));
      if (d % 7 === 6) files.push(file('pos', 'product_sales', on, on, SALES, salesRows.get(Math.floor(d / 7)) ?? []));
      files.push(file('stock', 'positions', on, on, POSITIONS, positions(d)));
      const orders = poLines.filter((line) => poChanged(line, d));
      if (orders.length > 0) files.push(file('stock', 'po_lines', on, on, PO, orders.map((line) => poRow(line, d))));
      const prices = priceRows.filter((p) => p.entered === d);
      if (prices.length > 0) files.push(file('stock', 'price_history', on, on, PRICES, prices.map((p) => p.row)));
      const web = webLines.filter((line) => webChanged(line, d));
      if (web.length > 0) files.push(file('web', 'order_lines', on, on, WEB, web.map((line) => webRow(line, d))));
      return files;
    },
  };
};
