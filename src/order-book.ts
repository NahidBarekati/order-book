/** Prices and quantities are whole numbers (ticks and lots). Money in floating point loses pennies. */
export type Side = 'buy' | 'sell';
export interface Order { id: string; side: Side; price: number; qty: number }
export interface Trade { maker: string; taker: string; price: number; qty: number }
export type Result =
  | { status: 'filled' | 'resting' | 'cancelled'; trades: Trade[]; left: number }
  | { status: 'rejected'; reason: 'duplicate' | 'bad-number' };

/** One price. A Map keeps insertion order, so it is a queue that can also drop any order in one step. */
interface Level { price: number; orders: Map<string, number>; total: number }

const whole = (n: number) => Number.isSafeInteger(n) && n > 0;

export class OrderBook {
  // Best price last: the level that trades most is added and removed at the cheap end of the array.
  readonly #sides: Record<Side, Level[]> = { buy: [], sell: [] };
  readonly #resting = new Map<string, { side: Side; price: number }>();
  readonly #seen = new Set<string>();

  /** A limit order. What cannot trade now waits in the book. */
  limit(order: Order): Result { return this.#take(order, order.price, true); }

  /** A market order. It takes whatever is there and never waits. */
  market({ id, side, qty }: Omit<Order, 'price'>): Result { return this.#take({ id, side, qty, price: 1 }, null, false); }

  cancel(id: string): boolean {
    const at = this.#resting.get(id);
    if (!at) return false;
    const levels = this.#sides[at.side], i = this.#find(at.side, at.price), level = levels[i]!;
    level.total -= level.orders.get(id)!;
    level.orders.delete(id);
    this.#resting.delete(id);
    if (!level.orders.size) levels.splice(i, 1);
    return true;
  }

  best(side: Side): number | null { return this.#sides[side].at(-1)?.price ?? null; }

  depth(side: Side, n = 10): { price: number; qty: number; orders: number }[] {
    if (n <= 0) return []; // slice(-0) would be the whole side
    return this.#sides[side].slice(-n).reverse().map(l => ({ price: l.price, qty: l.total, orders: l.orders.size }));
  }

  #take(order: Order, limit: number | null, rest: boolean): Result {
    if (!whole(order.qty) || !whole(order.price)) return { status: 'rejected', reason: 'bad-number' };
    if (this.#seen.has(order.id)) return { status: 'rejected', reason: 'duplicate' }; // a retry must not trade twice
    this.#seen.add(order.id);

    const against = this.#sides[order.side === 'buy' ? 'sell' : 'buy'];
    const crosses = (price: number) => limit === null || (order.side === 'buy' ? price <= limit : price >= limit);
    const trades: Trade[] = [];
    let left = order.qty;

    while (left > 0) {
      const level = against.at(-1);
      if (!level || !crosses(level.price)) break;
      for (const [maker, available] of level.orders) {
        const qty = Math.min(left, available);
        trades.push({ maker, taker: order.id, price: level.price, qty }); // the waiting order sets the price
        level.total -= qty;
        left -= qty;
        if (qty === available) { level.orders.delete(maker); this.#resting.delete(maker); }
        else level.orders.set(maker, available - qty); // same key: it keeps its place in the queue
        if (!left) break;
      }
      if (!level.orders.size) against.pop();
    }

    if (!left) return { status: 'filled', trades, left };
    if (!rest) return { status: 'cancelled', trades, left };
    this.#rest(order, left);
    return { status: 'resting', trades, left };
  }

  #rest({ id, side, price }: Order, qty: number): void {
    const levels = this.#sides[side], i = this.#find(side, price);
    if (levels[i]?.price !== price) levels.splice(i, 0, { price, orders: new Map(), total: 0 });
    const level = levels[i]!;
    level.orders.set(id, qty);
    level.total += qty;
    this.#resting.set(id, { side, price });
  }

  /** Where a price is, or where it belongs. */
  #find(side: Side, price: number): number {
    const levels = this.#sides[side], worse = (p: number) => side === 'buy' ? p < price : p > price;
    let lo = 0, hi = levels.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (worse(levels[mid]!.price)) lo = mid + 1; else hi = mid; }
    return lo;
  }
}
