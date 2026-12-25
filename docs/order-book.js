const whole = (n)=>Number.isSafeInteger(n) && n > 0;
export class OrderBook {
    #sides = {
        buy: [],
        sell: []
    };
    #resting = new Map();
    #seen = new Set();
    limit(order) {
        return this.#take(order, order.price, true);
    }
    market({ id, side, qty }) {
        return this.#take({
            id,
            side,
            qty,
            price: 1
        }, null, false);
    }
    cancel(id) {
        const at = this.#resting.get(id);
        if (!at) return false;
        const levels = this.#sides[at.side], i = this.#find(at.side, at.price), level = levels[i];
        level.total -= level.orders.get(id);
        level.orders.delete(id);
        this.#resting.delete(id);
        if (!level.orders.size) levels.splice(i, 1);
        return true;
    }
    best(side) {
        return this.#sides[side].at(-1)?.price ?? null;
    }
    depth(side, n = 10) {
        return this.#sides[side].slice(-n).reverse().map((l)=>({
                price: l.price,
                qty: l.total,
                orders: l.orders.size
            }));
    }
    #take(order, limit, rest) {
        if (!whole(order.qty) || !whole(order.price)) return {
            status: 'rejected',
            reason: 'bad-number'
        };
        if (this.#seen.has(order.id)) return {
            status: 'rejected',
            reason: 'duplicate'
        };
        this.#seen.add(order.id);
        const against = this.#sides[order.side === 'buy' ? 'sell' : 'buy'];
        const crosses = (price)=>limit === null || (order.side === 'buy' ? price <= limit : price >= limit);
        const trades = [];
        let left = order.qty;
        while(left > 0){
            const level = against.at(-1);
            if (!level || !crosses(level.price)) break;
            for (const [maker, available] of level.orders){
                const qty = Math.min(left, available);
                trades.push({
                    maker,
                    taker: order.id,
                    price: level.price,
                    qty
                });
                level.total -= qty;
                left -= qty;
                if (qty === available) {
                    level.orders.delete(maker);
                    this.#resting.delete(maker);
                } else level.orders.set(maker, available - qty);
                if (!left) break;
            }
            if (!level.orders.size) against.pop();
        }
        if (!left) return {
            status: 'filled',
            trades,
            left
        };
        if (!rest) return {
            status: 'cancelled',
            trades,
            left
        };
        this.#rest(order, left);
        return {
            status: 'resting',
            trades,
            left
        };
    }
    #rest({ id, side, price }, qty) {
        const levels = this.#sides[side], i = this.#find(side, price);
        if (levels[i]?.price !== price) levels.splice(i, 0, {
            price,
            orders: new Map(),
            total: 0
        });
        const level = levels[i];
        level.orders.set(id, qty);
        level.total += qty;
        this.#resting.set(id, {
            side,
            price
        });
    }
    #find(side, price) {
        const levels = this.#sides[side], worse = (p)=>side === 'buy' ? p < price : p > price;
        let lo = 0, hi = levels.length;
        while(lo < hi){
            const mid = lo + hi >> 1;
            if (worse(levels[mid].price)) lo = mid + 1;
            else hi = mid;
        }
        return lo;
    }
}
