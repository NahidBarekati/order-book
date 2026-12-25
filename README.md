# order-book

[![CI](https://github.com/NahidBarekati/order-book/actions/workflows/ci.yml/badge.svg)](https://github.com/NahidBarekati/order-book/actions/workflows/ci.yml)

A small matching engine in TypeScript. Buyers and sellers leave orders; the book decides who trades with whom, at what price, and in what order. No dependencies.

**[▶ Try the live demo](https://nahidbarekati.github.io/order-book/)**: the real engine, running in your browser.

```ts
import { OrderBook } from './src/order-book.ts';

const book = new OrderBook();
book.limit({ id: 'a', side: 'sell', price: 101, qty: 5 });
book.limit({ id: 'b', side: 'sell', price: 100, qty: 2 });

book.limit({ id: 'c', side: 'buy', price: 101, qty: 4 });
// { status: 'filled', left: 0, trades: [
//   { maker: 'b', taker: 'c', price: 100, qty: 2 },
//   { maker: 'a', taker: 'c', price: 101, qty: 2 } ] }
```

## What it promises

- **Best price first, then first come, first served.** The order that was waiting sets the price.
- **A partly filled order keeps its place** in the queue.
- **The same order id never trades twice**, so a client may safely retry.
- **Prices and quantities are whole numbers** (ticks and lots). Anything else is rejected.
- **The book never crosses:** the best buy price is always below the best sell price.

## How it is built

Price levels sit in a sorted array with the best price at the end, where most of the traffic is. Each level is a `Map`, which keeps insertion order: a queue that can also drop any order without a scan. An index from id to price finds the level for a cancel.

| Operation | Cost |
|---|---|
| Best price | O(1) |
| One trade | O(1) |
| Cancel | O(log P) to find the level; removing an emptied level shifts the array |
| New price level | O(log P) to find the place, then an array insert |

P is the number of price levels on one side. With many thousands of sparse levels, a balanced tree would be the better choice.

## Tests

```bash
npm test
```

Besides the individual rules, 20,000 random orders and cancels run against a slow, obvious version of the book. Every trade has to be the same, and no quantity may appear or disappear.

## Speed

```bash
npm run bench
```

One million random limit orders over 201 prices, median of five runs: between 0.75 and 1.1 million orders a second on a Windows desktop with Node.js 24, depending on what else the machine is doing. One thread, in memory. This leaves out the network, storage and risk checks, which is where a real system spends most of its time.

## What it leaves out

Persistence, balances, fees, self-trade prevention and stop orders. Seen ids are kept in memory for as long as the book lives; a real service would expire them or keep them in its database.

Needs Node.js 22.18 or later, which runs TypeScript directly.
