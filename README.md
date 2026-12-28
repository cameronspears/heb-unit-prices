# HEB Consistent Unit Prices

A Chrome extension that rewrites HEB.com unit prices so they all use the same unit:
weights per lb, liquids per fl oz (you can change both from the toolbar button), and sorts search results best deal first.

## Install

It isn't in the Chrome Web Store, so you add it by hand. It takes a minute.

1. [Download the code](https://github.com/cameronspears/heb-unit-prices/archive/refs/heads/main.zip) and unzip it.
2. Open `chrome://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and pick the unzipped `heb-unit-prices-main` folder.
5. Reload any open heb.com tab.

## Reading the numbers

- `($2.72 / lb)`: worked out exactly from the package price and size.
- `(~$7.36 / lb)`: converted from HEB's rounded figure, so it can be off by a few cents.
- `(≈$0.83 / lb)`: estimated from a typical weight, for produce sold one at a time.
- Hover a price to see what HEB originally showed and how the number was worked out.
- Multipacks HEB prices per item get converted too: "40 pk Bottles, 16.9 oz" at
  "$0.14 / pack" becomes `($0.0085 / fl oz)`.
- `($0.29 / item) · no weight listed`: HEB gives only a count for this
  product (common for dog treats), so it can't be priced by weight.
- For a deal like "2 for $4.80" or "2/$4.80" on 12-count cartons, the extension compares
  $2.40 per carton, or $0.20 per egg. It sorts before rounding the price for display.
- Toilet paper and paper towels show both: `(≈$0.023 / sq ft · $0.75 / roll)`.
- HEB's own unit price is sometimes plainly wrong ("$2.16 / oz" on a $12.99 pound
  of beef). When it's well above what the package price and size work out to,
  the extension goes by the package instead. Hover to see what HEB showed.

## Best deal first

Search results are sorted cheapest first automatically. There's nothing to pick:

- **The thing you searched for comes first.** A product ranks at the top only if its
  name matches your search *and* it's in the category HEB itself ranks first. So
  fresh tomatoes come before canned ones, pickles don't win a cucumber search, and
  wing-flavored soup doesn't win a chicken wings search. The rest follow in blocks
  (other matching categories, then close calls, then everything else), each block
  cheapest first.
- **It picks the fair way to compare:**
  - per lb for food sold by weight;
  - per fl oz for drinks, which never compete with dry goods (iced coffee isn't
    ground coffee);
  - per sq ft for toilet paper, paper towels and foil;
  - per load for laundry detergent (pods and bottles alike);
  - per item when most matches only give a count (eggs, diapers, trash bags).
    Bags and containers come in size blocks (all 13 gal bags, then 4 gal…), each
    with its own "Best 13 gal deal" tag, so a small wastebasket bag doesn't beat
    kitchen bags.
- **Products HEB gives no unit price still count.** The price is worked out from the
  size in the name ("Grillo's Pickles, 16 oz"). Produce sold one at a time with no
  weight ("Fresh Cucumber, Each") uses a typical weight, shown with `≈`. Bunches (green onions, cilantro) work the same way.
- **HEB's rounded sq ft prices get sharpened.** HEB rounds them to the cent, so a
  dozen toilet papers all show "$0.02 / sq ft". The extension estimates the real
  figure from the roll size (Double, Mega, Mega XXL…) and shows it as `≈$0.023`.
- Products at the top that can't be compared like the rest say why ("no weight
  listed", "sold by volume") and sit at the end of their block.
- The cheapest match gets a green "Best deal" tag. The red button next to the result
  count turns sorting off (HEB's own order) or back on, and that choice is remembered.

The extension compares up to 20 pages, about 1,200 products. If a page fails to load
or repeats only products you’ve already seen, it tries once more. If that fails,
you’ll see which pages are missing. Reload to try again.
The green tag marks the lowest comparable price only after every page loads.
For longer searches, the extension sorts the 20 pages it loaded and leaves the tag off. Products from
other pages show **View item** instead of **Add to cart**, since they aren't connected
to HEB's cart; open the item to add it.

## Checking the math

Run `node test.js` to check [unit prices and the best deal tag](test.js).

## License

MIT. See [LICENSE](LICENSE).
