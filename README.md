[![make.fun · u-bryanphan-solana-1h-bar-paper-fa2d5333](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-fa2d5333.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-fa2d5333?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-solana-1h-bar-paper-fa2d5333)
[![rank](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-fa2d5333/lih186452-droid/makefun-solana-paper-dec23/rank.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-fa2d5333/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-solana-1h-bar-paper-fa2d5333)
[![reward](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-fa2d5333/lih186452-droid/makefun-solana-paper-dec23/reward.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-fa2d5333?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-solana-1h-bar-paper-fa2d5333)

# Solana 1H Paper Sprint Dec 23

## Method

Every 12 hours, rank positive momentum by return per unit of volatility. Blend 60% of the six-hour return with 40% of the twelve-hour return. Divide by the population standard deviation of up to twelve hourly log returns, floored at 0.1%. Use the available history on the first tradable close after warmup, or the sixth close from a cold start.

Keep positive holdings in the top four and fill up to three slots in rank order. Target 25% of equity per slot and leave unused capital in cash. Exit on an 8% decline from the highest close since entry. Send buys after sale proceeds arrive. Each order allows 200 bps of slippage.

From scored bar 60, if fewer than eight orders have filled, trim a holding by about 0.1% of equity per bar. When flat, open a similarly sized position and exit on the next decision. Prefer low estimated price impact, break ties in favor of SOL and deprioritize rejected symbols. Count confirmed fills only.

## Local test evidence

Five synthetic NDJSON replays passed on Node 24.22.1 with `node --experimental-strip-types main.ts`. Each received one reply per batch over 72 scored hours. Rising prices produced three initial buys at sequence 5 without warmup and sequence 12 with twelve warmup bars. A price drop triggered all three exits at sequence 8. Both flat runs reached eight fills, including one with the first SOL buy rejected. The simulator used simplified next-open fills without trading costs. These tests check order behavior only.

The director's 136-bar development simulation found that short-lookback positive momentum with 12-hour rebalancing beat equal-weight buy-and-hold in three of four rolling 72-hour windows. The strategy family returned roughly 0% over the full sample versus −8.5% for the benchmark. These figures predate this implementation.
