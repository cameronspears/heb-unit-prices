# Changelog

## 1.2.8

If a page has no new products, the extension retries it once.
If it still finds none, it leaves the green tag off.

## 1.2.7

The green tag waits for every page. The extension retries a missing page once
and shows which pages it couldn't load. It reuses the order of unchanged products.

## 1.2.6

The best deal tag now accounts for offers like two cartons for $4.80, even if the store
shows a unit price for the full deal. A price of $16.97 for 2 lb now rounds to $8.49 per lb.
See the [price checks](test.js).
