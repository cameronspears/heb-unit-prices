// Checks the unit-price math on real HEB titles that once came out wrong.
// Run with: node test.js
const fs = require("fs");
const assert = require("node:assert/strict");

// Load content.js's logic (everything above "--- start-up ---") with a tiny fake page.
const src = fs.readFileSync(`${__dirname}/content.js`, "utf8");
const body = src.slice(src.indexOf("(() => {") + 8, src.indexOf("// --- start-up ---"));
const el = (text = "") => {
  const e = { textContent: text, className: "", style: {}, dataset: {}, nextElementSibling: null,
    after(o) { this.nextElementSibling = o; } };
  e.classList = { contains: (c) => e.className.split(/\s+/).includes(c) };
  return e;
};
const { render, readInfo, order, collect, ranking } = new Function("document", `${body}\nreturn { render, readInfo, order, collect, ranking };`)({ createElement: () => el() });

// HEB's category for a product, as its page data carries it.
let nextId = 1;
function category(cat) {
  const id = String(nextId++);
  const data = { __typename: "Product", id, fullCategoryHierarchy: cat };
  readInfo({ getElementById: () => ({ textContent: JSON.stringify({ props: [data] }) }) });
  return id;
}

// What the extension shows for one card: [per lb / fl oz / sq ft text, per item text].
function show(title, unit, price, soldBy = "each", cat = "") {
  const link = { getAttribute: () => `/product-detail/x/${cat ? category(cat) : 0}` };
  const parts = {
    'a[href*="/product-detail/"]': link,
    '[data-qe-id="productTitle"]': el(title),
    '[data-component="product-price-price-per-unit"]': unit ? el(unit) : null,
    '[data-component="product-price-price"]': el(price),
    '[data-component="product-price-sale-price"]': el(price),
    '[data-component="product-price-list-price-unit"]': soldBy ? el(soldBy) : null,
  };
  const card = { dataset: {}, querySelector: (s) => parts[s] || null };
  render(card);
  const anchor = parts['[data-component="product-price-price-per-unit"]'] || parts['[data-component="product-price-price"]'];
  const out = anchor.nextElementSibling;
  return [out?.dataset.measureText || "", out?.dataset.itemText || "", card];
}

// [title, HEB's unit price, price, expected measure, expected per-item ("" = none)]
const cases = [
  // Diaper weight ranges and "13g Protein" aren't package sizes.
  ["Huggies Little Movers Baby Diapers, Size 4 (22-37 lbs), 120 ct", "($0.34 / ct)", "$41.14", "", "($0.34 / diaper)"],
  ["H-E-B Mootopia 13g Protein Lactose Free 2% Reduced Fat Milk, 1/2 gal", "($0.09 / oz)", "$5.48", "($0.086 / fl oz)", ""],
  ["Oikos Pro 20g Protein Greek Yogurt - Vanilla, 4 ct", "($0.27 / oz)", "$5.78", "(~$4.32 / lb)", "($1.45 / item)"],
  // ".75 oz" is three quarters of an ounce, not 75.
  ["Bolner's Fiesta Dried Whole Shrimp, .75 oz", "($4.37 / oz)", "$3.28", "($69.97 / lb)", ""],
  ["Milk-Bone Crunchy Large Dog Treats, Original Beef Flavor, 10 Pounds", "($0.09 / oz)", "$14.98", "($1.50 / lb)", ""],
  // HEB's own figure is wrong; the package price and size win.
  ["Force of Nature Grass Fed Regenerative Ground Beef - Ancestral Blend, 16 oz", "($2.16 / oz)", "$12.99", "($12.99 / lb)", ""],
  ["Wyman's 18g Protein Smoothie Blend - Strawberry Banana, 2 lbs", "($5.49 / oz)", "$10.98", "($5.49 / lb)", ""],
  ["Martinelli's Gold Medal 100% Apple Juice 4 pk Bottles, 10 oz", "($0.65 / oz)", "$6.47", "($0.16 / fl oz)", "($1.62 / item)"],
  ["Jarritos Mineragua Sparkling Water 6 pk Bottles, 17.7 oz", "($1.54 / fl oz)", "$7.48", "($0.070 / fl oz)", "($1.25 / item)"],
  ["Juicy Juice 100% Apple 6 pk Juice Bottles, 60 oz", "($0.08 / oz)", "$4.98", "($0.083 / fl oz)", "($0.83 / item)"],
  ["Ocean Spray Cran-Grape Juice 6 pk Bottles, 10 oz", "($0.50 / oz)", "$4.98", "($0.083 / fl oz)", "($0.83 / item)"],
  ["Bob Evans Macaroni & Cheese Twin Cups, 2 ct, 12 oz", "($0.33 / oz)", "$3.97", "($5.29 / lb)", "($1.99 / cup)"],
  // ...but a lower HEB figure means the title left out the count, so HEB's stays.
  ["Dasani Purified Water Bottles Enhanced With Minerals, 16.9 oz", "($0.04 / oz)", "$4.28", "($0.04 / fl oz)", ""],
  // "Variety Pack" isn't a multipack count.
  ["Kellogg's Fun Pak Variety Pack Cold Breakfast Cereal, 8.56 oz, 8 Ct", "($0.62 / oz)", "$5.26", "(~$9.92 / lb)", "($0.66 / item)"],
  ["a2 Milk 2% Reduced Fat Hershey's Chocolate Milk 12 pk Boxes, 8 oz", "($0.12 / fl oz)", "$11.98", "($0.12 / fl oz)", "($1.00 / item)"],
  // Units HEB uses that can't be compared directly.
  ["H-E-B Texas Tough Heavy Duty 12\" Aluminum Foil, 50 sq ft", "($0.01 / in)", "$5.18", "($0.10 / sq ft)", ""],
  ["all Free Clear Odor Relief Liquid Laundry Detergent, 118 oz", "($0.20 / load)", "$16.13", "", "($0.20 / load)"],
  // Per-item sizes: "1/3 lb Patties, 4 ct" is 4/3 lb.
  ["H-E-B Ground Beef Sirloin 1/3 lb Burger Patties, 90% Lean, 4 ct", "", "$10.99", "($8.24 / lb)", "($2.75 / item)"],
  ["Hill Country Fare Purified Drinking Water 40 pk Bottles - Texas-Size Pack, 16.9 oz", "($0.14 / pack)", "$5.47", "($0.0081 / fl oz)", "($0.14 / item)"],
  ["Great Catch Frozen Peeled Deveined Tail-Off Large Raw Shrimp, 41 - 50 ct/lb, 2 lbs", "($0.53 / oz)", "$16.97", "($8.49 / lb)", ""],
  // Mixed numbers: "1 1/2 lb" is one and a half pounds.
  ["H-E-B Long Grain White Rice, 1 1/2 lb", "", "$3.00", "($2.00 / lb)", ""],
  ["H-E-B Whole Milk, 1 1/2 gal", "($0.02 / oz)", "$3.84", "($0.020 / fl oz)", ""],
  ["H-E-B Prime 1 Ground Beef Chuck, 80% Lean, 1 lb", "($0.47 / oz)", "$7.49", "($7.49 / lb)", ""],
  // Tiny sizes are per piece; HEB's figure can still show the size is the whole pack.
  ["Happy Baby Organics Teethers Sweet Potato & Banana Organic Baby Snack, 0.14 oz, 12 ct", "", "$4.56", "($43.43 / lb)", "($0.38 / item)"],
  ["Kit Kat Snack Size Candy Bars, 10 pk, .49 oz", "($0.60 / oz)", "$2.92", "($9.53 / lb)", "($0.29 / bar)"],
  ["Hershey's Milk Chocolate Snack Size Bars, 4 pk, 1.8 oz", "($0.82 / oz)", "$1.48", "($13.16 / lb)", "($0.37 / bar)"],
  ["H-E-B Colby & Monterey Jack Cheese Snack Bars, 10 ct, 7.5 oz", "($0.39 / oz)", "$2.89", "($6.17 / lb)", "($0.29 / bar)"],
  ["Snickers Full Size Chocolate Candy Bars, 6 pk, 11.16 oz", "($1.31 / ct)", "$7.88", "($11.30 / lb)", "($1.31 / bar)"],
  ["Twix Caramel Milk Chocolate Cookie Candy Bars, 6 pk, 10.74 oz", "", "$7.88", "($11.74 / lb)", "($1.31 / bar)"],
  // Deals, produce, sold by the pound, toilet paper.
  ["Bolthouse Farms Strawberry Banana Smoothie, 15.2 oz", "", "2 for $5.00", "($0.16 / fl oz)", ""],
  ["Fresh Large Hass Avocado, Each", "", "$0.97", "(≈$1.76 / lb)", "($0.97 / item)"],
  ["SunRidge Farms Banana Chips Sweetened Natural, lb", "($0.25 / oz)", "$3.98", "($3.98 / lb)", "", "lb"],
  ["Charmin Ultra Soft Toilet Paper 2-ply Bath Tissue, 12 Mega Rolls", "($0.06 / sq ft)", "$14.97", "($0.06 / sq ft · $1.25 / roll)", "($1.25 / roll)"],
  // HEB sometimes prices an item from the full deal, sometimes from one pack.
  ["Large Eggs, 12 ct", "($0.40 / ct)", "2 for $4.80", "", "($0.20 / item)"],
  ["Large Eggs, 12 ct", "($0.20 / ct)", "2 for $4.80", "", "($0.20 / item)"],
  ["Water 6 pk Bottles, 16.9 oz", "($1.00 / ct)", "2 for $6.00", "($0.030 / fl oz)", "($0.50 / item)"],
  ["Laundry Detergent, 60 loads", "($0.30 / load)", "2 for $18", "", "($0.15 / load)"],
  ["Snack Bars, 10 ct", "($0.50 / ct)", "2/$5.00", "", "($0.25 / bar)"],
  ["Pasta, 1 lb", "", "2/$5", "($2.50 / lb)", ""],
  // Drinks the title doesn't name: HEB's category says so.
  ["Shiner Home For The Holidays Variety Pack 12 pk Bottles, 12 oz", "", "$20.57", "($0.14 / fl oz)", "($1.71 / item)", "each", "Beverages/Beer & wine/Beer"],
  ["Kool-Aid Jammers Variety Pack 30 pk Pouches, 6 oz", "($0.28 / ct)", "$8.47", "($0.047 / fl oz)", "($0.28 / item)", "each", "Beverages/Juice"],
  ["Canada Dry Tonic Water 10 oz Bottles, 6 pk", "($0.08 / oz)", "$4.99", "($0.083 / fl oz)", "($0.83 / item)"],
  ["Starbucks Coffee & 22g Protein - Caffè Mocha, 12 oz", "($0.27 / oz)", "$3.28", "($0.27 / fl oz)", "", "each", "Beverages/Coffee"],
  ["High Brew Double Espresso Coffee 4 pk Cans, 8 oz", "($0.30 / oz)", "$9.48", "($0.30 / fl oz)", "($2.37 / item)", "each", "Beverages/Coffee"],
  // ...but not grounds, loose tea, or fruit packed in juice.
  ["French Market Coffee & Chicory Medium-Dark Roast Coffee, 12 oz", "($0.75 / oz)", "$8.98", "($11.97 / lb)", "", "each", "Beverages/Coffee"],
  ["Laird Superfood 10g Protein Coffee Vanilla, 5.3 oz", "($3.39 / oz)", "$17.99", "($54.31 / lb)", "", "each", "Beverages/Coffee"],
  ["Community Coffee Pecan Praline Ground Coffee, 12 oz", "($0.75 / oz)", "$8.98", "($11.97 / lb)", "", "each", "Beverages/Coffee/Ground coffee"],
  ["Tiesta Tea Immunity Maui Mango Tea, 2.2 oz", "($2.67 / oz)", "$5.88", "($42.76 / lb)", "", "each", "Beverages/Tea/Loose leaf tea"],
  ["Dole Mandarin Oranges in 100% Fruit Juice, 23.5 oz", "($0.21 / oz)", "$4.82", "($3.28 / lb)", ""],
];

const deal = show("Large Eggs, 12 ct", "($0.40 / ct)", "2 for $4.80")[2];
const regular = show("Large Eggs, 18 ct", "($0.25 / ct)", "$4.50")[2];
const { best } = order(collect({ children: [regular, deal] }), "eggs");
assert.equal([...best.keys()][0]?.card, deal);
const grid = { children: [regular, deal] };
const ranked = ranking(collect(grid), "eggs");
assert.equal(ranking(collect(grid), "eggs"), ranked);
regular.dataset.hupItem = "0.15";
assert.equal(ranking(collect(grid), "eggs").sorted[0].card, regular);

async function checkPages() {
  for (const failure of ["offline", "server", "empty", "permanent", "repeat", "stuck", "overlap"]) {
    let tries = 0;
    const fetch = async () => {
      tries++;
      if (failure === "overlap") return { ok: true, text: async () => "1,2" };
      if (failure === "stuck" || (failure === "repeat" && tries === 1))
        return { ok: true, text: async () => "1" };
      if (tries === 1 || failure === "permanent") {
        if (failure === "offline") throw new Error();
        return { ok: failure === "empty", text: async () => "" };
      }
      return { ok: true, text: async () => "2" };
    };
    const button = { classList: { toggle() {} } };
    const doc = { querySelector: () => ({ parentElement: { querySelector: () => button } }) };
    const run = new Function("document", "fetch", "requestAnimationFrame", `${body}
      readInfo = () => {};
      const DOMParser = class { parseFromString(text) {
        return {querySelectorAll: () => text ? text.split(",").map(id => ({
          querySelector: () => ({ getAttribute: () => "/product-detail/eggs/" + id + "?promo=1" })
        })) : []};
      }};
      adoptCard = card => card;
      return async job => { imports = job; await loadPages(job); sortButton("egg", 2); };
    `)(doc, fetch, () => {});
    const job = { base: new URL("https://example.test"), total: 2, loaded: 1, missing: [], cards: [], seen: new Set(["1"]) };
    await run(job);
    const incomplete = failure === "permanent" || failure === "stuck";
    assert.equal(tries, failure === "overlap" ? 1 : 2);
    assert.equal(job.cards.length, incomplete ? 0 : 1);
    assert.equal(job.loaded, incomplete ? 1 : 2);
    assert.match(button.textContent, incomplete ? /Missing page 2/ : /all 2/);
  }
}

let failed = 0;
for (const [title, unit, price, measure, item, soldBy, cat] of cases) {
  const got = show(title, unit, price, soldBy, cat);
  if (got[0] !== measure || got[1] !== item) {
    failed++;
    console.log(`FAIL ${title}\n  want ${measure || "-"} ${item || "-"}\n  got  ${got[0] || "-"} ${got[1] || "-"}`);
  }
}
console.log(failed ? `${failed} of ${cases.length} failed` : `All ${cases.length} passed`);
if (failed) process.exitCode = 1;
checkPages().catch((error) => { console.error(error); process.exitCode = 1; });
