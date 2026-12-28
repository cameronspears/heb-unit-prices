// Puts HEB search results in best-deal order automatically, and rewrites unit
// prices into one consistent unit (per lb, per fl oz, per sq ft, per item).
// HEB's own unit price element is hidden, not edited, so React keeps ownership
// of it; ours sits right after it (or after the price, when HEB shows none).
(() => {
  // Factors convert 1 of the unit into the base unit (oz, fl oz, sq ft).
  const WEIGHT = { oz: 1, lb: 16, lbs: 16, g: 1 / 28.3495, kg: 35.274 };
  const VOLUME = {
    "fl oz": 1, gal: 128, qt: 32, pt: 16, cup: 8,
    l: 33.814, liter: 33.814, ml: 0.033814,
  };
  const AREA = { "sq ft": 1, sqft: 1 };

  // Target choices offered in the popup; the factor is in base units.
  const TARGETS = {
    weight: { lb: { label: "lb", factor: 16 }, oz: { label: "oz", factor: 1 },
              kg: { label: "kg", factor: 35.274 }, "100g": { label: "100 g", factor: 3.5274 } },
    volume: { "fl oz": { label: "fl oz", factor: 1 }, gal: { label: "gal", factor: 128 },
              l: { label: "L", factor: 33.814 }, "100ml": { label: "100 mL", factor: 3.3814 } },
    area: { "sq ft": { label: "sq ft", factor: 1 } },
  };
  const target = (kind) => TARGETS[kind][settings[kind]] || Object.values(TARGETS[kind])[0];

  // HEB sells some produce one at a time with no weight anywhere on the page.
  // To compare a single cucumber with a 1 lb bag, use a typical weight (lb).
  // Checked in order, so more specific names come first.
  const TYPICAL_LB = [
    [/seedless cucumber|english cucumber/, 0.75], [/cucumber/, 0.6],
    [/tropical avocado|florida avocado/, 1.5], [/small.*avocado/, 0.3], [/jumbo.*avocado|extra large.*avocado/, 0.7], [/large.*avocado/, 0.55],
    [/avocado/, 0.4], [/lemon/, 0.25], [/lime/, 0.15], [/bell pepper/, 0.4],
    [/mango/, 0.75], [/grapefruit/, 0.7], [/orange/, 0.5], [/kiwi/, 0.17],
    [/pomegranate/, 0.6], [/artichoke/, 0.6], [/eggplant/, 1.2],
    [/cauliflower/, 2], [/colossal garlic|jumbo garlic|elephant garlic/, 0.25], [/garlic/, 0.12],
    // Sold by the bunch.
    [/green onion|scallion/, 0.2], [/cilantro|parsley/, 0.15], [/cantaloupe/, 3], [/honeydew/, 5], [/pineapple/, 3.5],
  ];

  const DEFAULTS = { weight: "lb", volume: "fl oz", hebOrder: false };
  let settings = { ...DEFAULTS };

  const PRODUCT_SEL = '[data-component="product-card"]';
  const UNIT_SEL = '[data-component="product-price-price-per-unit"]';
  const PRICE_SEL = '[data-component="product-price-price"]';
  const SALE_SEL = '[data-component="product-price-sale-price"]';
  const LIST_UNIT_SEL = '[data-component="product-price-list-price-unit"]';
  const TITLE_SEL = '[data-qe-id="productTitle"]';
  const GRID_SEL = '[data-qe-id="productCardContainer"]';
  const COUNT_SEL = '[data-qe-id="searchResultCount"]';
  const OUT_CLASS = "hup-unit-price";
  const BEST_CLASS = "hup-best";
  const FLAG_CLASS = "hup-flag";
  const SORT_BTN_CLASS = "hup-sort-btn";
  const IMPORTED_CLASS = "hup-imported";
  const PAGER_SEL = 'nav[aria-label="Category Page Pagination"]';
  const MAX_PAGES = 20;

  // Not a size: the top of a range ("Size 4 (22-37 lbs)" diapers) or a
  // nutrition fact ("13g Protein").
  const SIZE_RE = new RegExp(String.raw`(?<![\d.]\s*[-–]\s*)(?<![\d.])(\d+\s+\d+\/\d+|\d+\/\d+|\d*\.?\d+)\s*`
    + String.raw`(fl\.?\s*oz|sq\.?\s*ft|oz|ounces?|lbs?|pounds?|kg|g|gal(?:lon)?s?|qt|quarts?|pt|pints?|ml|l|liters?)\b`
    + String.raw`(?!\s*(?:of\s+)?(?:protein|fiber|sugars?|(?:net\s+)?carbs?|fat)\b)`, "gi");
  // Counts in a title: "12 ct", "40 pk", "12 Mega XXL Rolls", "92 Loads".
  const ROLL_SIZE = "((?:(?:mega|double|triple|family|huge|super|giant|jumbo|regular|big|xl|xxl|plus)\\s+){0,3})";
  const COUNT_RE = new RegExp(String.raw`(\d+)\s*-?\s*${ROLL_SIZE}(loads?|pk|packs?|ct|count|rolls?|`
    + String.raw`pods?|pacs?|sheets?|tablets?|capsules?|wipes?|bags?|filters?|diapers?|bars?|cups?|pieces?|pcs)\b(?!\s*\/)`, "gi");
  const ROLL_RE = new RegExp(`${ROLL_SIZE}rolls?\\b`, "i");
  // Units HEB uses for one item of a multipack ("$0.14 / pack").
  const COUNT_UNIT_RE = /^(pack|pk|ct|count|each|ea|carton|bottle|can|roll|load)s?$/;
  // "12 pk", "12 Pack", "Bottles"; but not "Variety Pack" or "Value Pack".
  const VESSEL_RE = /\b(bottles|cans|bags|pouches|cups|boxes|cartons|jars|packets)\b/i;
  const CONTAINER_RE = new RegExp(String.raw`\d\s*-?\s*(pk|packs?)\b|${VESSEL_RE.source}`, "i");
  // A volume with a number ("2 L"), so "Li'l Smokies" isn't liters.
  const LIQUID_RE = /\d\s*(fl\.?\s*oz|gal(?:lon)?s?|qt|quarts?|pt|pints?|ml|l|liters?)\b/i;
  // HEB also writes plain "oz" on some drinks ("Fairlife Milk, 52 oz").
  const DRINK_RE = /\b(milk|juice|soda|water|creamer|broth|lemonade|kombucha|seltzer|beer|wine|drinks?|beverages?|cold brew|latte|iced (?:coffee|tea)|sweet tea|smoothie)\b/i;
  // "Canada Dry" and chocolate milk are drinks; "Peaches in 100% Juice" isn't.
  const NOT_DRINK_RE = /\b(milk chocolate|powder(?:ed)?|dry milk|bars?|candy|cereal|cheese|chestnuts|bread|cookies|crackers|treats?)\b|\bin\b[^,]*\b(juice|water|syrup)\b/i;
  // HEB's own category catches drinks whose title doesn't say so ("Shiner
  // Variety Pack 12 pk Bottles, 12 oz"). Its coffee and tea aisles also sell
  // beans, grounds and loose leaf, so there it takes a drink-sized package
  // (6 oz or more) whose title doesn't say roast, grind or blend.
  const DRINK_CAT_RE = /^Beverages\/(?!Coffee|Tea|Mixes|Cocoa)|^Dairy & eggs\/Milk/;
  const BREW_CAT_RE = /^Beverages\/(Coffee|Tea)(\/|$)/;
  const BEANS_RE = /\b(roast|grind|blend)\b/i;
  const DRY_RE = /\b(powder(?:ed)?|ground|whole bean|instant|k-?cups?|pods|single serve|bags|drink mix|tea mix|packets|sticks|singles|loose leaf)\b/i;
  // "Fresh Cucumber, Each", "Fresh Organic Seedless Cucumber, Each".
  const SINGLE_PRODUCE_RE = /^fresh\s+(?:organic\s+)?((?:\S+\s+){0,3}\S+),\s*each$/i;
  // What one item is called, for "$0.98 / roll".
  const NOUNS = { load: "load", roll: "roll", pod: "pod", pac: "pod", sheet: "sheet", tablet: "tablet",
    capsule: "pod", wipe: "wipe", bag: "bag", filter: "filter", diaper: "diaper", bar: "bar", cup: "cup" };
  const NOUN_IN_TITLE_RE = /\b(rolls?|pods?|pacs?|tablets?|capsules?|wipes?|bags?|filters?|diapers?|bars?|cups?)\b/i;
  // "13 Gallon Trash Bags": a volume that's what the product holds, not what's
  // in it. ("5 lb bag" of rice is still a weight.)
  const CAPACITY_RE = /\b(bags?|liners?|containers?|trash|storage)\b/i;

  const norm = (u) => u.toLowerCase().replace(/\./g, "").replace(/\s+/g, " ").trim()
    .replace(/^gallons?$/, "gal").replace(/^liters?$/, "l")
    .replace(/^pounds?$/, "lb").replace(/^ounces?$/, "oz").replace(/^quarts?$/, "qt").replace(/^pints?$/, "pt");

  function classify(unit) {
    const u = norm(unit);
    if (u in WEIGHT) return { kind: "weight", factor: WEIGHT[u] };
    if (u in VOLUME) return { kind: "volume", factor: VOLUME[u] };
    if (u in AREA) return { kind: "area", factor: AREA[u] };
    return null;
  }

  // Sizes written in the product title, e.g. "5 lb bag", "Avg. 2.51 lbs", "16.9 oz".
  function itemSizes(text, ozIsVolume) {
    const sizes = [];
    const capacity = CAPACITY_RE.test(text);
    for (const m of text.matchAll(SIZE_RE)) {
      const c = ozIsVolume && norm(m[2]) === "oz" ? classify("fl oz") : classify(m[2]);
      if (capacity && c?.kind === "volume") continue;
      // "1/2 gal", "1 1/2 lb"
      const amount = m[1].split(/\s+/).reduce((sum, part) => {
        const [num, den = 1] = part.split("/").map(Number);
        return sum + num / den;
      }, 0);
      const each = /^\s*[a-z]/i.test(text.slice(m.index + m[0].length)); // "1/3 lb Patties"
      if (c) sizes.push({ base: amount * c.factor, kind: c.kind, factor: c.factor, label: m[0], each });
    }
    return sizes;
  }

  // Each count with its noun and the roll size before it ("Mega XXL").
  // Detergent loads count first; "1000 Sheets …, 4 Rolls": sheets are per
  // roll, so they count last.
  const rankOf = (k) => (/^load/.test(k.word) ? 0 : /^sheet/.test(k.word) ? 2 : 1);
  const counts = (text) => [...text.matchAll(COUNT_RE)]
    .map((m) => ({ n: parseInt(m[1], 10), size: m[2].trim().toLowerCase(), word: m[3].toLowerCase() }))
    .sort((a, b) => rankOf(a) - rankOf(b));

  // What one of a count is: "8 ct" of "Double Roll Paper Towels" is 8 rolls,
  // and a laundry pod is one load.
  function nounFor(k, title) {
    let w = k?.word.replace(/s$/, "") || "";
    if (/^(ct|count|pk|pack)$/.test(w)) w = title.match(NOUN_IN_TITLE_RE)?.[1].toLowerCase().replace(/s$/, "") || w;
    if (/^(pod|pac|tablet|capsule)$/.test(w) && /laundry|detergent/i.test(title)) return "load";
    return NOUNS[w] || "item";
  }

  // How many items a title size is for: "6 pk Bottles, 10 oz", "1/3 lb
  // Burger Patties, 4 ct" and "Baby Snack, 0.14 oz, 12 ct" (under 2 oz) give
  // one item's size; "Cheese Sticks, 24 ct, 20 oz" gives the whole package.
  // Candy multipacks give the whole weight ("Candy Bars, 6 pk, 11.16 oz")
  // unless each piece is under an ounce ("Snack Size Candy Bars, 10 pk, .49 oz").
  function packOf(title, size) {
    const n = counts(title).find((k) => k.n >= 2)?.n;
    if (!n) return 1;
    if (VESSEL_RE.test(title) || size.each) return n;
    if (/\bcandy\b/i.test(title)) return size.base < 1 ? n : 1;
    return CONTAINER_RE.test(title) || size.base < 2 ? n : 1;
  }

  // Possible package sizes, the likeliest first: a multipack's size times its
  // count; otherwise the size, then the size times any count ("1.4 oz, 12 ct").
  // A multipack can still give the whole size ("Candy Bars, 4 pk, 1.8 oz",
  // "Mac & Cheese Twin Cups, 2 ct, 12 oz"), so that's tried second. Not for
  // drink bottles and cans up to 40 oz, where HEB often wrongly divides by
  // one bottle ("Juice 6 pk Bottles, 10 oz" at "$0.50 / oz").
  const titleSizes = (text, ozIsVolume) => itemSizes(text, ozIsVolume).flatMap((s) => {
    const n = packOf(text, s), k = counts(text)[0]?.n;
    const one = { ...s, n: 1 };
    const total = !s.each && (!VESSEL_RE.test(text) || s.kind !== "volume" || s.base > 40);
    if (n > 1) return [{ ...s, n, base: s.base * n }, ...(total ? [one] : [])];
    return [one, ...(k > 1 ? [{ ...s, n: k, base: s.base * k }] : [])];
  });

  function money(v) {
    // A half cent can land just below the midpoint after division ($16.97 ÷ 2).
    // Correct for floating-point error only at display time. Sort on the original price.
    const price = v * (1 + 2 * Number.EPSILON);
    return `$${price.toFixed(price < 0.01 ? 4 : price < 0.1 ? 3 : 2)}`;
  }

  // Works out what one card costs per weight/volume/area and per item, and
  // writes the result on the card for rank() to sort by.
  function render(card) {
    const unitEl = card.querySelector(UNIT_SEL);
    const anchor = unitEl || card.querySelector(PRICE_SEL);
    if (!anchor) return;
    const prev = anchor.nextElementSibling?.classList.contains(OUT_CLASS) ? anchor.nextElementSibling : null;
    const raw = unitEl ? unitEl.textContent.replace(/\s+/g, " ").trim() : "";
    const title = (card.querySelector(TITLE_SEL)?.textContent || "").replace(/\s+/g, " ").trim();
    const saleText = card.querySelector(SALE_SEL)?.textContent || "";
    const soldBy = card.querySelector(LIST_UNIT_SEL)?.textContent.trim() || "";

    // Skip work when nothing changed since the last pass.
    const cat = info.get(productId(card))?.cat || "";
    const key = [raw, saleText, soldBy, title, cat, settings.weight, settings.volume].join("|");
    if (card.dataset.hupKey === key && (prev || card.dataset.hupOut !== "1")) return;
    card.dataset.hupKey = key;

    // "2 for $1.05" is a price for two, so one costs $0.525.
    const deal = saleText.match(/(?<![\d.])([1-9]\d*)\s*(?:for|\/)\s*\$([\d,]+(?:\.\d{2})?)(?![\d.])/i);
    const bundle = deal ? Number(deal[1]) : 1;
    const price = deal?.[2] ?? saleText.match(/\$([\d,]+(?:\.\d{2})?)(?![\d.])/)?.[1];
    const sale = Number(price?.replace(/,/g, "")) / bundle;
    const m = raw.match(/^\(\$([\d,]+(?:\.\d+)?)\s*\/\s*([a-z .]+)\)$/i);
    const shown = m ? parseFloat(m[1].replace(/,/g, "")) : NaN;
    const shownUnit = m ? m[2] : "";
    // A title weighed in lb ("Smoothie Blend, 2 lbs") isn't a drink.
    const sizes = itemSizes(title, true);
    const drinkCat = !DRY_RE.test(title)
      && (DRINK_CAT_RE.test(cat) || (BREW_CAT_RE.test(cat) && !BEANS_RE.test(title) && sizes.some((s) => s.base >= 6)));
    const liquid = (LIQUID_RE.test(title) || (DRINK_RE.test(title) && !NOT_DRINK_RE.test(title)) || drinkCat)
      && !sizes.some((s) => s.kind === "weight");
    // A unit HEB gives that can't be used ("$0.01 / in" on foil) counts as none.
    const usable = m && (classify(shownUnit) || COUNT_UNIT_RE.test(norm(shownUnit)));

    const prices = { sale, shown, shownUnit, bundle };
    const item = itemPrice(prices, title);

    // Produce sold one at a time can show HEB's "($0.72 / item)", which has
    // no weight, so it still gets the typical-weight estimate.
    const measure = (m && fromHeb(prices, soldBy, title, liquid, item?.n))
      || (sale && (!usable || SINGLE_PRODUCE_RE.test(title)) ? fromTitle(sale, soldBy, title, liquid) : null);
    if (!measure && !item) { clear(card, unitEl, prev); return; }

    const heb = (raw ? `HEB showed ${raw.slice(1, -1)}` : "HEB showed no unit price")
      + (deal ? `; ${deal[0]} is ${money(sale)} each` : "");
    const out = prev || document.createElement("span");
    out.className = `${unitEl ? unitEl.className : ""} ${OUT_CLASS}`;
    if (!measure) { delete out.dataset.measureText; delete out.dataset.measureTitle; }
    if (!item) { delete out.dataset.itemText; delete out.dataset.itemTitle; }
    const itemText = item && `${money(item.per)} / ${item.noun}`;
    if (measure) {
      const t = target(measure.kind);
      const sameUnit = !!raw && !!classify(shownUnit) && measure.factor !== undefined && Math.abs(measure.factor - t.factor) < 1e-9;
      const mark = measure.estimate ? "≈" : measure.exact ? "" : "~";
      // HEB's own figure, but always labelled "fl oz" for drinks, never "oz".
      let text = sameUnit && !measure.exact ? raw.slice(1, -1).replace(/\/.*$/, `/ ${t.label}`) : `${mark}${money(measure.perBase * t.factor)} / ${t.label}`;
      // HEB rounds sq ft prices to the cent ($0.02, $0.03), too rough on its
      // own, so the price per roll goes alongside.
      if (measure.kind === "area" && item) text += ` · ${itemText}`;
      out.dataset.measureText = `(${text})`;
      out.dataset.measureTitle = `${heb}; ${measure.how}`;
    }
    if (item) {
      out.dataset.itemText = `(${itemText})`;
      out.dataset.itemTitle = heb + (item.how ? `; worked out as ${item.how}` : "");
    }
    // rank() picks which of the two texts to show.
    if (!out.textContent) out.textContent = out.dataset.measureText || out.dataset.itemText;
    if (!prev) anchor.after(out);
    if (unitEl) unitEl.style.display = "none";

    const d = card.dataset;
    d.hupOut = "1";
    d.hupKind = measure ? measure.kind : "count";
    // Weight and volume share one scale (1 fl oz of most groceries weighs about
    // 1 oz) so a mixed search still sorts as one list.
    const set = (k, v) => { if (v === undefined) delete d[k]; else d[k] = String(v); };
    set("hupOz", measure && measure.kind !== "area" ? measure.perBase : undefined);
    set("hupSqft", measure && measure.kind === "area" ? measure.perBase : undefined);
    set("hupItem", item ? item.per : undefined);
    set("hupNoun", item ? item.noun : undefined);
    // For refining HEB's rounded sq ft prices in order().
    const first = counts(title)[0];
    const rolls = counts(title).find((k) => /^roll/.test(k.word))
      || (nounFor(first, title) === "roll" && { n: first.n, size: (title.match(ROLL_RE)?.[1] || "").trim().toLowerCase() });
    const rough = measure?.kind === "area" && !measure.exact && rolls && sale;
    set("hupRough", rough ? `${sale}|${rolls.n}|${rolls.size}` : undefined);
    // What a bag or container holds ("13 gal"), for comparing like with like.
    const cap = CAPACITY_RE.test(title) && [...title.matchAll(SIZE_RE)].find((m) => classify(m[2])?.kind === "volume");
    set("hupCap", cap ? `${cap[1]} ${norm(cap[2])}` : undefined);
  }

  // HEB gave a unit price ("($0.13 / oz)"). Prefer an exact figure from the
  // package price and size, but only when it agrees with HEB's rounded one.
  // On "2 for $1.05" deals HEB sometimes works its figure out from the price
  // of both, so that is checked too.
  function fromHeb({ shown, shownUnit, sale, bundle }, soldBy, title, liquid, count) {
    const u = norm(shownUnit);
    // When HEB says "fl oz", the title's "oz" means fluid ounces too.
    const ozIsVolume = (u === "oz" && liquid) || u === "fl oz";
    const c = ozIsVolume ? classify("fl oz") : classify(shownUnit);
    if (c) {
      const measure = { kind: c.kind, factor: c.factor, perBase: shown / c.factor, exact: false,
        how: "converted from HEB's rounded figure" };
      // Items sold by weight show "$6.29 lb"; that is a price for 1 lb.
      if (sale) {
        for (const s of titleSizes(`1 ${soldBy}\n${title}`, ozIsVolume)) {
          if (s.kind !== c.kind) continue;
          for (const n of new Set([1, bundle])) {
            if (Math.abs((sale * n / s.base) * c.factor - shown) <= 0.0051) {
              return { ...measure, perBase: sale / s.base, exact: true, how: "worked out from package price and size" };
            }
          }
        }
        // HEB's figure is sometimes plain wrong ("$2.16 / oz" for a $12.99
        // pound of beef, "$0.65 / oz" for a 4-pack of 10 oz bottles). When it's
        // well above what the package works out to, go by the package.
        const s = !classify(soldBy) && titleSizes(title, ozIsVolume).find((t) => t.kind === c.kind);
        if (s && shown > (sale / s.base) * c.factor * 1.1 + 0.005) {
          const size = s.n > 1 ? `(${s.n} × ${s.label})` : s.label;
          return { ...measure, perBase: sale / s.base, exact: true,
            how: `HEB's figure doesn't match the package, so worked out as $${sale.toFixed(2)} ÷ ${size}` };
        }
      }
      if (c.kind === "area") measure.how = "HEB rounds this to the cent, so ties are broken by price per roll";
      return measure;
    }
    // A price per load compares detergents by the load, not by weight.
    if (COUNT_UNIT_RE.test(u) && u !== "load" && sale) {
      const pack = multipack(sale, count, title, liquid);
      if (pack) return { kind: pack.kind, perBase: pack.perBase, exact: true, how: `worked out as ${pack.how}` };
    }
    return null;
  }

  // HEB gave no unit price ("Grillo's Pickles, 16 oz", "Fresh Cucumber, Each"):
  // work one out from the price and whatever the title says.
  function fromTitle(sale, soldBy, title, liquid) {
    const c = classify(soldBy); // sold by weight: "$1.98 lb"
    if (c) return { kind: c.kind, factor: c.factor, perBase: sale / c.factor, exact: true, how: `priced per ${soldBy}` };
    const size = itemSizes(title, liquid)[0];
    if (size) {
      const n = packOf(title, size);
      const how = n === 1 ? `$${sale.toFixed(2)} ÷ ${size.label}` : `$${sale.toFixed(2)} ÷ (${n} × ${size.label})`;
      return { kind: size.kind, perBase: sale / (n * size.base), exact: true, how: `worked out as ${how}` };
    }
    const single = title.match(SINGLE_PRODUCE_RE);
    const typical = single && TYPICAL_LB.find(([re]) => re.test(single[1].toLowerCase()));
    if (typical) {
      return { kind: "weight", factor: 16, perBase: sale / (typical[1] * 16), exact: false, estimate: true,
        how: `HEB sells it one at a time; estimated from a typical weight of about ${typical[1]} lb each` };
    }
    return null;
  }

  // Price per item: HEB's own per-count price, the package price ÷ the count
  // in the title ("Greenies … 130 ct" at $41.96 is $0.32 a treat), or the price
  // itself for things sold one at a time ("…, Each").
  function itemPrice({ sale, shown, shownUnit, bundle }, title) {
    const ns = counts(title).filter((k) => k.n >= 2);
    const byCount = COUNT_UNIT_RE.test(norm(shownUnit));
    // HEB can divide either the single price or the full deal by the pack count.
    // Keep that count so the price per ounce uses the same number of items.
    const k = byCount ? ns.find(({ n }) => Math.abs(sale / n - shown) <= 0.0051
      || (bundle > 1 && Math.abs(sale * bundle / n - shown) <= 0.0051)) : ns[0];
    if (sale && k) return { n: k.n, per: sale / k.n, noun: nounFor(k, title), how: `${money(sale)} ÷ ${k.n}` };
    if (byCount) return { per: shown, noun: ns[0] ? nounFor(ns[0], title) : NOUNS[norm(shownUnit)] || "item", how: "" };
    if (!sale) return null;
    if (/,\s*each$/i.test(title)) return { per: sale, noun: "item", how: "" };
    return null;
  }

  // HEB prices some products per item ("$0.14 / pack", "$0.45 / ct") even when
  // the title gives a size. Returns a price per base unit, or null when unclear.
  function multipack(sale, n, title, liquid) {
    const size = itemSizes(title, liquid)[0];
    if (!size) return null;
    // "40 pk Bottles, 16.9 oz": a count matching HEB's per-item price, on a
    // title whose size is one item's, means the package holds n of them.
    if (n && packOf(title, size) > 1) {
      return { kind: size.kind, perBase: sale / (n * size.base), how: `$${sale.toFixed(2)} ÷ (${n} × ${size.label})` };
    }
    // "Pedigree Dentastix, 2.08 lb": otherwise the size is the whole package.
    // Drinks are the exception ("Pure Life Water, 16.9 oz" is 28 bottles), so
    // they stay priced by count.
    if (liquid) return null;
    return { kind: size.kind, perBase: sale / size.base, how: `$${sale.toFixed(2)} ÷ ${size.label}` };
  }

  function clear(card, unitEl, prev) {
    prev?.remove();
    if (unitEl) unitEl.style.display = "";
    for (const k of ["hupOut", "hupKind", "hupOz", "hupSqft", "hupItem", "hupNoun", "hupRough", "hupCap"]) delete card.dataset[k];
  }

  // HEB's own data for each product, read from the page data its search pages
  // carry: the category ("Pantry/Pickles") tells a pickle from a cucumber.
  const info = new Map(); // product id -> { cat }

  function readInfo(doc) {
    let data;
    try { data = JSON.parse(doc.getElementById("__NEXT_DATA__")?.textContent || ""); } catch { return; }
    (function walk(o) {
      if (!o || typeof o !== "object") return;
      if (o.__typename === "Product" && o.id && o.fullCategoryHierarchy) {
        info.set(String(o.id), { cat: o.fullCategoryHierarchy });
      }
      for (const k in o) walk(o[k]);
    })(data);
  }

  const productHref = (card) => card.querySelector('a[href*="/product-detail/"]')?.getAttribute("href");
  const productId = (card) => productHref(card)?.match(/\/(\d+)(?:[/?#]|$)/)?.[1];
  // A promoted link can use a different slug or tracking code for the same product.
  const productKey = (card) => productId(card) || productHref(card)?.split(/[?#]/, 1)[0];

  // "Cucumbers" and "cucumber" are the same word; "egg" is not "eggplant".
  const words = (text) => text.toLowerCase().split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1)
    .map((w) => (w.length > 3 ? w.replace(/([^s])s$/, "$1").replace(/e$/, "") : w));

  // Is the name the thing searched for? Every searched word must be in it,
  // either together as written ("Chicken Wing Drummettes") or with the last
  // one naming what the product is ("Grade A Large White Eggs" for "large
  // eggs"), so Buffalo Wild Wings chicken soup isn't "chicken wings".
  function nameMatches(query, title) {
    const all = words(title);
    if (!query.length || !query.every((w) => all.includes(w))) return false;
    const together = all.some((_, i) => query.every((w, j) => all[i + j] === w));
    const name = words(title.split(/,| - /)[0]);
    return together || name[name.length - 1] === query[query.length - 1];
  }

  // Reads the sort inputs off each card in the grid.
  function collect(grid) {
    return [...grid.children].map((card, i) => {
      const d = card.dataset;
      return { card, i, out: card.querySelector(`.${OUT_CLASS}`), kind: d.hupKind,
        title: card.querySelector(TITLE_SEL)?.textContent || "", cat: info.get(productId(card))?.cat,
        oz: parseFloat(d.hupOz), sqft: parseFloat(d.hupSqft), item: parseFloat(d.hupItem), noun: d.hupNoun,
        rough: d.hupRough?.split("|"), cap: d.hupCap };
    });
  }

  // HEB rounds sq ft prices to the cent, so "$0.02" means anywhere from
  // $0.015 to $0.025, and a dozen rolls of toilet paper tie. Roll size settles
  // it: across these results, work out how many sq ft each kind of roll
  // ("Double", "Mega", "Mega XXL") typically holds, estimate each product from
  // that, and keep the estimate within what HEB's rounded figure allows.
  function refineArea(items) {
    const rough = items.filter((it) => it.rough && it.sqft > 0);
    const perRoll = new Map();
    for (const it of rough) {
      const [sale, n, size] = it.rough;
      perRoll.set(size, [...(perRoll.get(size) || []), sale / it.sqft / n]);
    }
    const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
    for (const it of rough) {
      const [sale, n, size] = it.rough;
      const estimate = sale / (n * median(perRoll.get(size)));
      it.fine = Math.min(it.sqft + 0.005, Math.max(it.sqft - 0.005, estimate));
    }
  }

  // Decides the order. Four tiers, each cheapest first:
  //  0. the thing searched for: the name matches, in the category HEB itself
  //     ranks first (fresh tomatoes for "tomatoes");
  //  1. the name matches, in another big category (canned tomatoes);
  //  2. close calls: the name matches but the category is a one-off (chicken
  //     broth in a chicken search), or the category matches but the name doesn't;
  //  3. everything else HEB showed (pickles in a cucumber search).
  // Within tier 0 it compares the way most products there can be compared:
  // by weight or volume (not both: ground coffee isn't iced coffee), by sq ft
  // (paper goods), or by item (eggs, detergent loads).
  const names = new WeakMap();
  function order(items, queryText) {
    const query = words(queryText);
    for (const it of items) {
      const previous = names.get(it.card);
      if (previous?.query === queryText && previous.title === it.title) it.name = previous.match;
      else {
        it.name = nameMatches(query, it.title);
        if (it.card) names.set(it.card, { query: queryText, title: it.title, match: it.name });
      }
    }
    const named = items.filter((it) => it.name);
    // Nothing matches by name (a typo, a brand)? Go by HEB's top results.
    const pool = named.length ? named : items.slice(0, 10);
    const catCounts = new Map(), catScores = new Map();
    for (const it of pool) {
      if (!it.cat) continue;
      catCounts.set(it.cat, (catCounts.get(it.cat) || 0) + 1);
      catScores.set(it.cat, (catScores.get(it.cat) || 0) + 1 / (it.i + 3)); // HEB's top results weigh most
    }
    const primary = [...catScores].sort((a, b) => b[1] - a[1])[0]?.[0];
    const top = Math.max(0, ...catCounts.values());
    const main = new Set([...catCounts].filter(([, n]) => n >= Math.max(Math.min(top, 2), top * 0.3)).map(([c]) => c));
    for (const it of items) {
      const strong = named.length ? it.name : true;
      if (!it.cat || !primary) it.tier = strong ? 0 : 3;
      else if (strong && it.cat === primary) it.tier = 0;
      else if (strong && main.has(it.cat)) it.tier = 1;
      else it.tier = strong || main.has(it.cat) ? 2 : 3;
    }

    const t0 = items.filter((it) => it.tier === 0);
    const has = (k) => t0.filter((it) => it[k] >= 0).length;
    // Weight is the fairest comparison, then area, then counting items.
    const scores = { oz: has("oz") * 2, sqft: has("sqft") * 1.5, item: has("item") };
    const mode = Object.keys(scores).reduce((a, b) => (scores[b] > scores[a] ? b : a));
    const volumes = t0.filter((it) => it.oz >= 0 && it.kind === "volume").length;
    const kind = volumes > has("oz") / 2 ? "volume" : "weight";
    if (mode === "sqft") refineArea(items);
    for (const it of items) {
      it.cmp = mode === "oz" ? (it.oz >= 0 && it.kind === kind ? it.oz : undefined)
        : mode === "sqft" ? it.fine ?? it.sqft : it.item;
      if (!(it.cmp >= 0)) it.cmp = undefined;
      // Products in tier 0 that can't be compared like the rest say why.
      it.why = it.tier !== 0 || it.cmp !== undefined ? ""
        : mode === "oz" && it.oz >= 0 ? (it.kind === "volume" ? "sold by volume" : "sold by weight")
        : mode === "oz" ? "no weight listed" : mode === "sqft" ? "no size listed" : "no count listed";
    }
    // A 4 gal wastebasket bag isn't a cheaper 13 gal kitchen bag: when the top
    // tier comes in several sizes, each size gets its own block, cheapest
    // first, sizes in the order HEB favors.
    const caps = new Map();
    for (const it of t0) if (it.cap) caps.set(it.cap, (caps.get(it.cap) || 0) + 1 / (it.i + 3));
    const bySize = mode === "item" && caps.size > 1 && t0.filter((it) => it.cap).length >= t0.length / 2;
    const sizes = [...caps].sort((a, b) => b[1] - a[1]).map(([c]) => c);
    const block = (it) => (bySize && it.tier === 0 ? (it.cap ? sizes.indexOf(it.cap) : sizes.length) : 0);

    const group = (it) => it.tier * 2 + (it.cmp === undefined ? 1 : 0);
    const fallback = (it) => [it.cmp, it.oz, it.sqft, it.item].find((v) => v >= 0) ?? Infinity;
    const sorted = [...items].sort((a, b) => a.tier - b.tier || block(a) - block(b) || group(a) - group(b)
      || fallback(a) - fallback(b) || (a.item || 0) - (b.item || 0) || a.i - b.i);
    // The cheapest of the top tier, or of each size block.
    const best = new Map(); // item -> tag text
    if (t0.length > 1) {
      for (const it of sorted) {
        if (it.tier !== 0 || it.cmp === undefined) continue;
        const label = bySize ? (it.cap ? `Best ${it.cap} deal · ` : "") : "Best deal · ";
        if (label && ![...best.values()].includes(label)) best.set(it, label);
        if (!bySize) break;
      }
    }

    let unit = "item";
    if (mode === "oz") unit = target(kind).label;
    else if (mode === "sqft") unit = "sq ft";
    else {
      const counts = new Map();
      for (const { noun } of t0) if (noun) counts.set(noun, (counts.get(noun) || 0) + 1);
      let most = 0;
      for (const [noun, n] of counts) if (n > most) { most = n; unit = noun; }
    }
    return { sorted, mode, best, unit };
  }

  // Keep only the last grid. React can reuse a card or replace its price label.
  let lastRank;
  function ranking(items, query) {
    if (lastRank && lastRank.query === query && lastRank.weight === settings.weight &&
        lastRank.volume === settings.volume && items.length === lastRank.items.length &&
        items.every((it, i) => {
          const old = lastRank.items[i];
          return it.card === old.card && it.out === old.out && it.title === old.title &&
            it.cat === old.cat && it.noun === old.noun && it.kind === old.kind && it.cap === old.cap &&
            Object.is(it.item, old.item) && Object.is(it.oz, old.oz) && Object.is(it.sqft, old.sqft) &&
            it.rough?.join("|") === old.rough?.join("|");
        })) return lastRank.result;
    const result = order(items, query);
    lastRank = { items, query, weight: settings.weight, volume: settings.volume, result };
    return result;
  }

  // Applies the order. CSS `order` moves cards visually without touching the
  // DOM order React keeps track of.
  function rank() {
    const grid = document.querySelector(GRID_SEL);
    if (!grid) { lastRank = null; return; }
    const items = collect(grid);
    const { sorted, mode, best, unit } = ranking(items, new URL(location.href).searchParams.get("q") || "");
    const on = !settings.hebOrder;
    const complete = on && (!imports || (imports.loaded === imports.total && !imports.capped));
    sorted.forEach((it, pos) => { it.card.style.order = on ? String(pos) : ""; });

    for (const it of sorted) {
      if (!it.out) continue;
      const measured = mode === "sqft" ? it.sqft >= 0 : it.oz >= 0 || it.sqft >= 0;
      const showItem = mode === "item" ? it.item >= 0 : !measured && it.item >= 0;
      let text = showItem ? it.out.dataset.itemText : it.out.dataset.measureText;
      if (it.fine !== undefined && !showItem) text = text.replace(/^\([^/]+/, `(≈${money(it.fine)} `);
      if (text && it.out.textContent !== text) it.out.textContent = text;
      it.out.title = (showItem ? it.out.dataset.itemTitle : it.out.dataset.measureTitle) || "";
      it.out.classList.toggle(BEST_CLASS, complete && best.has(it));
      if (complete && best.has(it)) it.out.dataset.best = best.get(it);
      else delete it.out.dataset.best;
      it.out.classList.toggle(FLAG_CLASS, !!it.why);
      if (it.why) it.out.dataset.why = it.why;
    }
    sortButton(unit, items.filter((it) => it.card.matches(PRODUCT_SEL)).length);
  }

  // HEB shows 60 products per page. While sorting, the other pages of the same
  // search are fetched and their cards appended here, so the sort covers every
  // result. Pages are cached until the search or filters change.
  let imports = null; // { key, base, total, loaded, capped, cards, seen }

  function searchKey(url) {
    const u = new URL(url);
    u.searchParams.delete("sct");
    return `${u.pathname}?${u.searchParams}`;
  }

  function pageCount(root) {
    const labels = [...root.querySelectorAll(`${PAGER_SEL} a[aria-label^="Go to page"]`)]
      .map((a) => parseInt(a.getAttribute("aria-label").replace(/\D+/g, ""), 10));
    return Math.max(1, ...labels.filter(Number.isFinite));
  }

  async function fetchPage(url) {
    const response = await fetch(url, { credentials: "include", signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error("Page unavailable");
    const html = await response.text();
    const doc = new DOMParser().parseFromString(html, "text/html");
    readInfo(doc);
    return doc;
  }

  // The page HEB loaded first carries its own data; after that HEB changes
  // pages without reloading, so the current page is fetched once to read it.
  const infoRead = new Set();
  function syncInfo() {
    const url = location.href;
    if (infoRead.has(url)) return;
    infoRead.add(url);
    if (infoRead.size === 1) { readInfo(document); return; }
    fetchPage(url).then(queueRender, () => {});
  }

  function syncImports(grid) {
    const key = searchKey(location.href);
    if (imports && imports.key !== key) {
      imports.cards.forEach((c) => c.remove());
      imports = null;
    }
    const pager = document.querySelector(PAGER_SEL);
    if (settings.hebOrder) {
      imports?.cards.forEach((c) => c.remove());
      if (pager) pager.style.display = "";
      return;
    }
    if (!imports) {
      const pages = pageCount(document);
      if (pages < 2) return;
      imports = {
        key, base: new URL(location.href), total: Math.min(pages, MAX_PAGES), loaded: 1,
        capped: pages > MAX_PAGES, cards: [], missing: [],
        seen: new Set([...grid.children].map(productKey).filter(Boolean)),
      };
      loadPages(imports);
    }
    for (const c of imports.cards) if (c.parentElement !== grid) grid.appendChild(c);
    if (pager) pager.style.display = "none";
  }

  async function loadPages(job) {
    const current = parseInt(job.base.searchParams.get("page") || "1", 10);
    const queue = [];
    for (let p = 1; queue.length < job.total - 1; p++) if (p !== current) queue.push({ page: p });

    const worker = async () => {
      while (queue.length && imports === job) {
        const { page, retry } = queue.shift();
        try {
          const url = new URL(job.base);
          url.searchParams.set("page", page);
          const doc = await fetchPage(url);
          if (imports !== job) return;
          const cards = doc.querySelectorAll(`${GRID_SEL} > ${PRODUCT_SEL}`);
          const before = job.cards.length;
          for (const card of cards) {
            const id = productKey(card);
            if (!id || job.seen.has(id)) continue;
            job.cards.push(adoptCard(card));
            job.seen.add(id);
          }
          // A successful response can still be an empty page or a copy of an earlier one.
          if (job.cards.length === before) throw new Error("No new products");
          job.loaded++;
        } catch {
          if (imports !== job) return;
          if (!retry) { queue.push({ page, retry: true }); continue; }
          job.missing.push(page);
        }
        queueRender();
      }
    };
    await Promise.all([worker(), worker(), worker()]);
  }

  // Fetched cards are plain HTML, not wired to HEB's cart or lists, so their
  // buttons become a link to the product page instead.
  function adoptCard(card) {
    const node = document.importNode(card, true);
    node.classList.add(IMPORTED_CLASS);
    node.querySelector('[data-qe-id="addToList"]')?.remove();
    const href = productHref(node);
    for (const btn of node.querySelectorAll("button")) {
      if (!href || !/add to cart/i.test(btn.textContent)) continue;
      const link = document.createElement("a");
      link.href = href;
      link.className = btn.className;
      link.textContent = "View item";
      btn.replaceWith(link);
    }
    return node;
  }

  // Sorting is on by default; this one button says how it's sorted and turns
  // it off (HEB's own order) or back on.
  function sortButton(unit, shown) {
    const header = document.querySelector(COUNT_SEL)?.parentElement;
    if (!header) return;
    let btn = header.querySelector(`.${SORT_BTN_CLASS}`);
    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.className = SORT_BTN_CLASS;
      btn.addEventListener("click", () => setSetting("hebOrder", !settings.hebOrder));
      header.querySelector(COUNT_SEL).after(btn);
    }
    const on = !settings.hebOrder;
    const loading = imports && imports.loaded + imports.missing.length < imports.total;
    const missing = imports?.missing.join(", ");
    const text = !on ? "Sort by best deal"
      : loading ? `Loading pages ${imports.loaded} of ${imports.total}…`
      : missing ? `Missing ${imports.missing.length === 1 ? "page" : "pages"} ${missing} · Reload to retry`
      : imports?.capped ? `Comparing ${MAX_PAGES} pages only · by $ / ${unit}`
      : `✓ Best deal first · ${imports ? `all ${shown}, ` : ""}by $ / ${unit}`;
    if (btn.textContent !== text) btn.textContent = text;
    btn.classList.toggle("hup-on", on);
    btn.title = on
      ? "Cheapest first among the products that are what you searched for. Click for HEB's own order."
        + (imports?.capped ? ` Only ${MAX_PAGES} pages are included.` : "")
      : "Click to put the cheapest products first.";
  }

  function injectStyles() {
    const style = document.createElement("style");
    style.textContent = `
      .${BEST_CLASS} { background: #e3f6e8; color: #116b2c; border-radius: 4px; padding: 0 4px; font-weight: 600; }
      .${BEST_CLASS}::before { content: attr(data-best); }
      .${FLAG_CLASS}::after { content: " · " attr(data-why); opacity: 0.75; }
      .${SORT_BTN_CLASS} { margin-left: 12px; padding: 6px 14px; border-radius: 999px; cursor: pointer;
        border: 1.5px solid #dc291e; background: #fff; color: #dc291e; font-family: inherit; font-size: 14px; font-weight: 600; }
      .${SORT_BTN_CLASS}.hup-on { background: #dc291e; color: #fff; }
    `;
    document.head.appendChild(style);
  }

  const renderAll = () => {
    const grid = document.querySelector(GRID_SEL);
    if (grid) { syncInfo(); syncImports(grid); }
    document.querySelectorAll(PRODUCT_SEL).forEach(render);
    rank();
  };

  // Batch DOM changes (infinite scroll, filters, client-side navigation) into one pass.
  let queued = false;
  function queueRender() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; renderAll(); });
  }

  // --- start-up --- (everything above is logic a test page can run on its own)
  const observer = new MutationObserver((mutations) => {
    if (mutations.every((mu) => mu.target.classList?.contains(OUT_CLASS) ||
        mu.target.parentElement?.classList.contains(OUT_CLASS))) return;
    queueRender();
  });

  function start() {
    injectStyles();
    renderAll();
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  const store = globalThis.chrome?.storage?.sync;
  // Saved settings re-render through onChanged; without storage, apply directly.
  function setSetting(key, value) {
    if (store) store.set({ [key]: value });
    else { settings[key] = value; renderAll(); }
  }

  if (store) {
    store.remove("sortBy"); // from the old two-button version
    store.get(DEFAULTS, (s) => { settings = s; start(); });
    chrome.storage.onChanged.addListener((changes) => {
      for (const k of Object.keys(changes)) settings[k] = changes[k].newValue;
      renderAll();
    });
  } else {
    start();
  }
})();
