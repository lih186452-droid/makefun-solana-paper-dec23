import { BPS, runBars, type BarsState, type OrderInput } from './vendor/makefun-bars.ts';

const history = new Map<string, number[]>();
const peaks = new Map<string, bigint>();
const max_slippage_bps = 200;
let targets: string[] = [];
let next = 0;
let staged = false;
let fills = 0;

function score(prices: number[]) {
  const n = prices.length - 1;
  if (n < 1) return 0;
  const fast = prices[n] / prices[Math.max(0, n - 6)] - 1;
  const slow = prices[n] / prices[0] - 1;
  const logs = prices.slice(1).map((p, i) => Math.log(p / prices[i]));
  const mean = logs.reduce((a, b) => a + b, 0) / n;
  const variance = logs.reduce((a, b) => a + (b - mean) ** 2, 0) / n;
  return (0.6 * fast + 0.4 * slow) / Math.max(0.001, Math.sqrt(variance));
}

function select(state: BarsState) {
  const ranked = [...history].map(([symbol, prices]) => ({ symbol, rank: score(prices) }))
    .filter(x => x.rank > 0)
    .sort((a, b) => b.rank - a.rank)
    .map(x => x.symbol);
  const keep = ranked.slice(0, 4).filter(s => state.positions.has(s));
  return [...new Set([...keep, ...ranked])].slice(0, Math.min(3, state.hello.caps.max_open_positions));
}

await runBars({
  onHello(state) {
    next = state.warmupBars || 5;
    for (const symbol of state.symbols.keys()) history.set(symbol, []);
  },
  onBatch(state, batch) {
    for (const [symbol, prices] of history) {
      const close = state.close(symbol);
      if (!close) continue;
      prices.push(Number(close));
      if (prices.length > 13) prices.shift();
      if (!state.positions.has(symbol)) peaks.delete(symbol);
      else if (close > (peaks.get(symbol) ?? 0n)) peaks.set(symbol, close);
    }
    if (state.warmingUp) return [];
    fills += batch.fills.filter(f => f.status === 'filled').length;
    const rebalance = batch.seq >= next;
    if (rebalance) {
      targets = select(state);
      next = batch.seq + 12;
      staged = true;
    }
    const { caps, fees } = state.hello;
    const minimum = BigInt(fees.min_notional_quote_units);
    const cap = state.equity * BigInt(Math.min(2500, caps.max_weight_bps)) / BPS;
    const small = state.equity / 1000n;
    const size = small > 2n * minimum ? small : 2n * minimum;
    const shortfall = batch.seq - state.warmupBars >= 59 && fills < 8;
    const orders: OrderInput[] = [];
    function sell(symbol: string, qty: bigint) {
      orders.push({ side: 'sell', symbol, qty, max_slippage_bps });
    }
    for (const [symbol, p] of state.positions) {
      const peak = peaks.get(symbol);
      if (peak && state.close(symbol)! * 100n <= peak * 92n)
        targets = targets.filter(s => s !== symbol);
      const value = state.value(symbol, p.qty);
      if (!targets.includes(symbol)) sell(symbol, p.qty);
      else if (rebalance && value - cap >= minimum)
        sell(symbol, ((value - cap) * p.qty + value - 1n) / value);
    }
    if (orders.length) return orders.slice(0, caps.max_orders_per_bar);

    let cash = state.cash;
    function buy(symbol: string, amount: bigint) {
      if (amount > cash) amount = cash;
      if (amount < minimum || amount <= 0n || orders.length >= caps.max_orders_per_bar) return;
      orders.push({ side: 'buy', symbol, notional_quote_units: amount, max_slippage_bps });
      cash -= amount;
    }
    if (staged) {
      staged = false;
      for (const symbol of targets)
        buy(symbol, cap - state.value(symbol, state.positions.get(symbol)?.qty ?? 0n));
    }
    if (shortfall && !orders.length) {
      for (const [symbol, p] of state.positions) {
        const value = state.value(symbol, p.qty);
        if (value >= 2n * size) {
          sell(symbol, (size * p.qty + value - 1n) / value);
          return orders;
        }
      }
      // Outside the target set this small position exits on the next reply.
      if (!state.positions.size && size <= cap) {
        const rejected = new Set(batch.fills.filter(f => f.status === 'rejected').map(f => f.symbol));
        const candidates = batch.bars.map(({ symbol }) => ({
          symbol, impact: state.impactBps(symbol, size) ?? BPS,
        })).filter(x => x.impact + BigInt(fees.slippage_bps) < BigInt(max_slippage_bps));
        candidates.sort((a, b) =>
          Number(rejected.has(a.symbol)) - Number(rejected.has(b.symbol)) ||
          Number(a.impact - b.impact) ||
          Number(b.symbol === 'SOL') - Number(a.symbol === 'SOL'));
        if (candidates.length) buy(candidates[0].symbol, size);
      }
    }
    return orders;
  },
});
