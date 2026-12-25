# pump-6h-sprint-dec24

[![make.fun](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-24-476f775b.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-24-476f775b)
[![rank](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-24-476f775b/zzbz98/pump-6h-sprint-dec24/rank.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-24-476f775b/leaderboard)
[![reward](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-24-476f775b/zzbz98/pump-6h-sprint-dec24/reward.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-24-476f775b)

Entry for the [Pump.fun 6H Paper Sprint (Dec 24 Alpha)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-24-476f775b) on make.fun.

A deterministic paper-trading bot for make.fun's `pumpfun-replay` template
(`pumpfun-forward-6h`, ranked by net PnL, 10 SOL paper capital). Paper money
only; no real funds are traded.

Strategy, in short: trade rarely and small. Entries are only very fresh
launches with a modest creator buy, no sells yet, and several other wallets
already buying. Losers are cut quickly, winners are taken into strength, and
a trailing stop protects runners. No position is held long.

## Run it

```
node main.ts   # speaks agent-fun/replay/v2 on stdin/stdout
```

Node 22.18+ (TypeScript runs as-is), no dependencies, no network, no clock or
randomness: two executions produce byte-identical action logs.

- `main.ts` — the whole strategy.
- `vendor/makefun-bot.ts` — the kit's SDK shim, vendored byte for byte.
- `LICENSE` — MIT.
