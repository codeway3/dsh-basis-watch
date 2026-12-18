# Basis Watch · `dsh-basis-watch`

English | [简体中文](README.zh-CN.md)

A DSH (DeepSeek Harness) plugin that turns public market feeds into a **local-first dashboard**
for **basis / discount**, **cross-variety spreads**, **term structure** and **warehouse receipts**.

Release: **0.2.2** — see [CHANGELOG](CHANGELOG.md).

Ten boards ship today (77 varieties, including lithium hydroxide and corrugated medium CM):

- **油脂油料 (oilseeds)** — soybean meal / soybean oil / palm oil / rapeseed oil / rapeseed meal /
  soybean No.1 / soybean No.2 / sunflower oil: basis = spot − futures, plus receipts.
- **黑色 (ferrous)** — rebar RB, hot-rolled coil HC, iron ore I, coke J, ferrosilicon SF,
  silicomanganese SM, stainless SS: spot − futures, receipts, 螺矿比 / 卷螺差.
- **能化 (chemicals)** — PTA, methanol, urea, soda ash, PX, polyester staple fibre, bottle chip,
  PE, PP, PVC, MEG, styrene, natural rubber, TSR20, pulp, corrugated medium (CM), pure benzene, butadiene rubber,
  float glass, caustic soda, bitumen, propylene.
- **有色 (non-ferrous)** — copper / aluminium / zinc / nickel / tin / lead / alumina / international copper /
  cast aluminium alloy.
- **农产品 (agri)** — sugar / cotton / cotton yarn / corn / corn starch / eggs / hogs / red dates /
  apples / peanuts (eggs and hogs are converted to futures units).
- **贵金属 (precious)** — gold / silver / platinum / palladium, plus the gold-silver ratio.
- **新能源 (new energy)** — lithium carbonate / industrial silicon / polysilicon / lithium hydroxide
  (GFEX; LI listed 2026-11-26, 1 t/lot, 20 yuan/t tick).
- **能源 (energy)** — crude SC, LPG PG, fuel oil FU, low-sulphur fuel oil LU: no comparable onshore spot,
  so the "basis" is a **Brent × USD/CNY × factor** conversion, clearly labelled as such.
- **其他 (misc)** — a misc bucket for loosely-related contracts; currently containerised freight EC
  against the SCFIS Europe index (weekly settlement).
- **中金所 (CFFEX)** — index futures IF/IH/IC/IM (basis = futures − index, i.e. a discount, with
  annualized carry) and treasury futures T/TF/TS/TL (term structure and calendar spreads only;
  a real bond basis needs CTD/IRR, which no free feed provides).

Corrugated medium CM (listed 2026-12-18) has no free spot feed wired in yet: quotes, term structure and
calendar spreads are available, while the basis field is explicitly marked as not calculated.

Where the spot feed is not comparable the variety still ships, but its basis is explicitly empty with a
reason (e.g. caustic soda dry basis, TSR20 bonded quote, apples/red dates without a free spot source).
Float glass (元/㎡) and eggs/hogs (元/公斤) are converted to futures units instead of being dropped.

The board switch sits in the header, not inside a tab: the board decides the basis formula, whether
receipts exist and where news comes from, so it applies to every page at once.

The network is only used to append data. Every statistic, chart and percentile is computed from
local files, so the UI keeps working offline and history is never silently rewritten.

- The **期现瞭望 (Basis Watch)** sidebar entry is always visible. Configuration lives in the page's top-right **配置 (Config)** panel, not in DSH Settings.
- No composite score and no "overvalued / undervalued" label — statistics only, every page states its caliber.

## Features

- **Overview** — variety table (price, change, basis/discount rate, 3y percentile, receipts),
  dual-axis price/basis chart, spread snapshot, latest news, percentile legend
- **Detail** — key numbers, price percentiles (1/3/5/10y), basis percentiles, receipt curve,
  candlestick, basis-rate trend, seasonality band, forward curve, related spreads, foreign
  reference, data completeness, related news. CFFEX detail swaps "basis" for "discount" and shows
  the annualized discount plus expiry countdown for the main contract; treasury futures show a
  reason instead of a fabricated basis
- **Boards** — header-level dropdown across all ten boards; warehouse-receipt data is hidden for CFFEX and
  every board keeps its own news feed
- **Spreads** page has two modes: **cross-variety** (oil/meal ratio, soybean-palm, rapeseed-soybean oil,
  soybean vs rapeseed meal, PTA processing spread, plus SI/PS and LI/LC conversion spreads on the
  new-energy board) and **calendar spread** (contracts picked by open interest each day, **any two
  months paired**, with spread = near − far / spread rate / annualized carry / same-pair percentile)
- **Executable arbitrage** (oil chemicals + new energy): product − conversion factor × input, with
  3-year percentile, z-score, direction signal, theoretical hedge lots, round-trip cost and net edge.
  PTA uses `TA − 0.655×PX`; silicon uses `PS − 1.15×SI`; lithium salts use `LI − 0.88×LC`; costs
  assume one tick of slippage per leg per side and CNY 1/t fee per leg per side, excluding funding,
  storage, delivery and taxes. Conversion factors are estimates, not a risk-free arbitrage.
- **Inventory / News** pages; news follows the active board and tag (CFFEX shows exchange notices + filtered flashes)
- **Agent tools** (read-only): `oils_overview`, `oils_detail`, `oils_spreads`, `oils_term`, `oils_news`
- Adaptive layout and hand-drawn SVG charts (zero chart dependencies); plugin title/description are
  localized (en/zh) for the settings list, while the dashboard UI itself is Chinese for now
- Graceful degradation: missing data shows "no spot source" or "insufficient sample" instead of 0
  or stale values

## Install

```bash
git clone https://github.com/codeway3/dsh-basis-watch.git
cd dsh-basis-watch
dsh plugin --profile web add link:$PWD
```

Requires **DSH `^0.3.0-rc.2`** (0.3.x) and **Node.js 24.22.3+ / 26.13.1+**. No runtime dependencies; `react` is provided by
the host. Restart `dsh web` after installing.

Data lives outside the repository, under `<DSH_HOME>/dsh-basis-watch/data/`
(`daily/ basis/ stock/ news/ quotes/ continuous/ meta.json`).

## Data sources

| Data | Source | History | Limits |
|---|---|---|---|
| Quotes | Sina `hq.sinajs.cn` | realtime | GB18030 + Referer required; CFFEX has a different field layout |
| Daily bars (main + contracts) | Sina `getDailyKLine` | 2005 → | 4 nearest contracts |
| Index level (CFFEX spot leg) | Sina `s_sh000300` realtime + Eastmoney kline for history | index since 2005 | full history needed for 3y percentiles |
| Spot / basis | 100ppi spot-futures table | 2019 → | 54 commodities listed; only grade/unit-comparable ones are enabled; energy uses Brent×FX conversion, shipping uses SCFIS |
| Sunflower spot | Mysteel public quotes | same day, multi-market | trader quotes, not an exchange benchmark |
| Warehouse receipts | Eastmoney `RPT_FUTU_STOCKDATA` | ~67 trading days | accumulated locally over time |
| News (oilseeds) | chinagrain.com (6 columns) | latest list entries | titles only |
| News (all boards) | Jin10 flash + Eastmoney futures + Sina 7x24 + CFFEX notices + chinagrain | hundreds of candidates per run | tagged by board keywords, cross-source dedupe, market round-ups skipped |
| Energy reference | Sina `hf_OIL` (Brent) + `fx_susdcny` realtime; Brent daily via Sina global kline; USD/CNY history via frankfurter.dev (ECB) | Brent 2016 →, FX ~6y | conversion-level spot, **not** an onshore quote |
| Shipping spot | SCFIS Europe index (sse.net.cn, weekly) | weekly snapshots | Monday settlement, no intraday updates |
| Foreign reference | Sina `hf_S / hf_SM / hf_BO / hf_FCPO` | realtime | detail page only |

## Caliber (read before trusting a number)

| Item | How it is computed | Known limitation |
|---|---|---|
| Continuous contract | main contract inferred from contract bars, **ratio back-adjusted** (`lib/continuous.js`); rebuilt automatically after the close job, and rebuilt before the adjustment audit | rescales historical levels, so it is **not** used for price percentiles |
| Continuous freshness | `continuous.coverage.to` vs the daily series' last date; `lagDays` > 3 is reported as stale by `op=status` and shown as a warning bar in the detail page | a lagging rebuild (upstream failure) keeps the old series until the next successful close job |
| Price percentile / candles | **raw main-contract quotes**, 1/3/5/10y windows; windows with < 75 % of samples marked "insufficient" | real roll gaps remain |
| Max drawdown / volatility | ratio-adjusted series, restricted to the covered window (≈ 4.8 years) | shorter history than the 10y percentile |
| Seasonality | percent change from each year's first close; scaling cancels out, adjustment removes in-year roll gaps | only ~5 year points, so the band degrades from p10–p90 to p25–p75 |
| Basis | 100ppi spot vs the **specific contract** (e.g. 2611), not the continuous series | differs from the main-contract price (≈ 94 CNY in Nov 2026) |
| Cross-variety spread (spreads page) | both legs use the **adjusted** continuous series; bars after the adjusted coverage are appended from the raw main-contract dailies | the adjusted part keeps the back-adjusted level, so absolute spread levels differ slightly from the raw main-contract difference |
| Index-futures discount (CFFEX) | future close − index close, annualized by natural days to the main contract's third-Friday expiry | dividend season (Jun–Aug) makes the discount jump; percentile is of the historical discount series |
| Treasury futures basis | not computed | requires CTD/IRR from deliverable bonds, no free feed; only term structure and calendar spreads are shown |
| Conversion spread (oil chemicals / new energy) | product − conversion factor × input; 3-year percentile/z; 2σ signal filtered by round-trip cost | conversion factors and costs are estimates; no funding/storage/delivery/tax; LI needs ≥20 common days before a percentile exists |
| Trading calendar | built-in 2024–2027 CN holidays; scheduling uses Asia/Shanghai | 2028+ is approximated by weekdays and flagged via `/status` |
| Night session | per-variety end time: 01:00 for CU/AL/ZN/PB/NI/SN/SS/BC/AO/AD, 02:30 for AU/AG/SC, 23:00 for the rest | varieties with no night session are treated as closed for the whole night |
| Data time | `asOf` = source timestamp, `fetchedAt` = our fetch time | quotes refresh every 15 min, basis once per trading day |

## CLI (works without the DSH host)

```bash
node scripts/collect.mjs --status                     # coverage snapshot
node scripts/collect.mjs --bootstrap --years=2        # first fill (~5–10 min)
node scripts/collect.mjs --update                     # intraday quotes + news
node scripts/collect.mjs --update --mode=close        # after close: bars, receipts, basis
node scripts/collect.mjs --basis --date=2026-11-06 --force
node scripts/collect.mjs --contracts --years=3        # backfill contract bars, rebuild adjustment
node scripts/collect.mjs --rebuild-continuous
```

Every write goes through a cross-process lock (`job` for incremental work, `backfill` for long
backfills) and a per-dataset state machine, so the scheduler, HTTP API and CLI can run side by side.

The close job (`--update --mode=close`) rebuilds the ratio-adjusted continuous series after the daily
bars land and then audits its coverage; if the rebuilt series lags the daily series by more than three
trading days, the run is reported as stale instead of silently serving an old adjusted history.

## HTTP API

```
GET /basis-watch/api?op=status | overview | detail&code=M0 | spreads | term&code=M0 | news
GET /basis-watch/api?op=update&mode=intraday|close | bootstrap&years=2 | basis&date=...&force=1
```

`op=status` also returns `continuous` — the adjusted series' coverage (`from`/`to`), the daily series'
last date and the `lagDays` between them; the detail page shows the same lag as a warning bar.

`op=term` picks contracts by **open interest** (top 5 by default), pairs **any two** delivery months and
returns spread (near − far, the exchange combo-order convention), spread rate, annualized carry and the
pair's own historical percentile. Percentiles are only meaningful within one contract pair.

## Development

```bash
npm install          # only for tests: react/react-dom (devDependencies)
npm run check        # syntax check
npm run selftest     # data / host / correctness / client / shortcut / manifest
npm run selftest:all # everything above + SSR smoke + table audit (needs npm install)
```

`FR_REACT_DIR` defaults to the repo's own `node_modules` in `npm run selftest:all`; point it elsewhere
if your `react`/`react-dom` live outside the repo. The plugin itself carries no runtime dependencies.
See [CHANGELOG.md](CHANGELOG.md) for release notes.

The browser half is authored as small ordered fragments in `src/client/*.js` and concatenated into
`client.js` by `npm run build:client` (no bundler, because the DSH client half must stay a plain
script). Edit the fragments, then rebuild; `npm run check` fails if `client.js` is stale.

- `client.js` hot-reloads in the running DSH app.
- `index.js` / `lib/*` need a profile recomposition (toggle the plugin off/on in Settings → Plugins).

## Disclaimer

Not investment advice. Market, spot, receipt and news data come from third-party public endpoints
(Sina Finance, 100ppi, Eastmoney, chinagrain.com, Mysteel). They may change, rate-limit or shut
down; availability, timeliness and accuracy are not guaranteed. Fetch intervals are deliberately
low (15 min intraday, one basis pass per trading day, 200 ms throttle on backfills) — please do not
raise them, and check each source's terms before redistributing. Futures trading carries
substantial risk.

## License

[MIT](LICENSE) © dsh-basis-watch contributors
