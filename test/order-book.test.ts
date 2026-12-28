import test from 'node:test';
import assert from 'node:assert/strict';
import { OrderBook, type Order, type Side, type Trade } from '../src/order-book.ts';

const trades = (r: ReturnType<OrderBook['limit']>) => { assert.notEqual(r.status, 'rejected'); return (r as { trades: Trade[] }).trades; };

test('best price first, then whoever came first, at the waiting order’s price', () => {
  const b = new OrderBook();
  b.limit({ id: 'dear', side: 'sell', price: 101, qty: 5 }); b.limit({ id: 'first', side: 'sell', price: 100, qty: 2 }); b.limit({ id: 'second', side: 'sell', price: 100, qty: 2 });
  assert.deepEqual(trades(b.limit({ id: 'buyer', side: 'buy', price: 101, qty: 5 })), [
    { maker: 'first', taker: 'buyer', price: 100, qty: 2 }, { maker: 'second', taker: 'buyer', price: 100, qty: 2 }, { maker: 'dear', taker: 'buyer', price: 101, qty: 1 }]);
  assert.deepEqual(b.depth('sell'), [{ price: 101, qty: 4, orders: 1 }]);
});
test('a partly filled order keeps its place in the queue', () => {
  const b = new OrderBook();
  b.limit({ id: 'a', side: 'buy', price: 50, qty: 10 }); b.limit({ id: 'b', side: 'buy', price: 50, qty: 10 }); b.market({ id: 'm1', side: 'sell', qty: 4 });
  assert.deepEqual(trades(b.market({ id: 'm2', side: 'sell', qty: 8 })).map(t => [t.maker, t.qty]), [['a', 6], ['b', 2]]);
});
test('the same order sent twice trades once', () => {
  const b = new OrderBook(); b.limit({ id: 's', side: 'sell', price: 10, qty: 5 });
  assert.equal(b.limit({ id: 'x', side: 'buy', price: 10, qty: 1 }).status, 'filled');
  assert.deepEqual(b.limit({ id: 'x', side: 'buy', price: 10, qty: 1 }), { status: 'rejected', reason: 'duplicate' });
  assert.equal(b.depth('sell')[0]!.qty, 4);
});
test('a market order never waits, a cancelled order never trades, a broken number never enters', () => {
  const b = new OrderBook(); b.limit({ id: 's', side: 'sell', price: 10, qty: 5 }); assert.equal(b.cancel('s'), true); assert.equal(b.cancel('s'), false);
  assert.deepEqual(b.market({ id: 'm', side: 'buy', qty: 3 }), { status: 'cancelled', trades: [], left: 3 }); assert.equal(b.best('buy'), null);
  for (const qty of [0, -1, 1.5, NaN, Infinity]) assert.equal(b.limit({ id: `q${qty}`, side: 'buy', price: 1, qty }).status, 'rejected');
});
test('20,000 random orders agree with a slow book that is easy to trust', () => {
  let s = 7; const r = (n: number) => { s = (s * 1103515245 + 12345) & 0x7fffffff; return (s >>> 8) % n; };
  const book = new OrderBook(); let slow: (Order & { at: number })[] = []; let bought = 0, sold = 0;
  for (let i = 0; i < 20_000; i++) {
    if (slow.length && r(5) === 0) { const { id } = slow[r(slow.length)]!; assert.equal(book.cancel(id), true); slow = slow.filter(o => o.id !== id); continue; }
    const side: Side = r(2) ? 'buy' : 'sell', o = { id: `${i}`, side, price: 90 + r(21), qty: 1 + r(20) }, want: Trade[] = []; let left = o.qty;
    const others = slow.filter(x => x.side !== side && (side === 'buy' ? x.price <= o.price : x.price >= o.price)).sort((a, b) => (side === 'buy' ? a.price - b.price : b.price - a.price) || a.at - b.at);
    for (const m of others) { if (!left) break; const q = Math.min(left, m.qty); want.push({ maker: m.id, taker: o.id, price: m.price, qty: q }); m.qty -= q; left -= q; }
    slow = slow.filter(x => x.qty); if (left) slow.push({ ...o, qty: left, at: i });
    const got = trades(book.limit(o)); assert.deepEqual(got, want); for (const t of got) side === 'buy' ? bought += t.qty : sold += t.qty;
    const [bid, ask] = [book.best('buy'), book.best('sell')]; assert.ok(bid === null || ask === null || bid < ask, 'the book never crosses');
  }
  const total = (x: Side) => slow.filter(o => o.side === x).reduce((a, o) => a + o.qty, 0);
  for (const x of ['buy', 'sell'] as const) assert.equal(book.depth(x, 100).reduce((a, l) => a + l.qty, 0), total(x), 'nothing is lost'); assert.ok(bought && sold);
});

test('asking for no levels returns none', () => {
  const book = new OrderBook();
  book.limit({ id: 'a', side: 'buy', price: 10, qty: 1 });
  assert.deepEqual(book.depth('buy', 0), []);
});
