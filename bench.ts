import { OrderBook } from './src/order-book.ts';
const N = 1_000_000, runs: number[] = [];
for (let run = 0; run < 5; run++) {
  let s = 7; const r = (n: number) => { s = (s * 1103515245 + 12345) & 0x7fffffff; return (s >>> 8) % n; };
  const orders = Array.from({ length: N }, (_, i) => ({ id: `${i}`, side: r(2) ? 'buy' as const : 'sell' as const, price: 9_900 + r(201), qty: 1 + r(50) })), book = new OrderBook(); let trades = 0;
  const t = performance.now(); for (const o of orders) { const x = book.limit(o); if (x.status !== 'rejected') trades += x.trades.length; } const ms = performance.now() - t; runs.push(ms); if (!run) console.log(`${N.toLocaleString('en')} orders, ${trades.toLocaleString('en')} trades`);
}
runs.sort((a, b) => a - b); console.log(`median of ${runs.length}: ${runs[2]!.toFixed(0)} ms, ${Math.round(N / runs[2]! * 1000).toLocaleString('en')} orders a second, one thread, in memory`);
