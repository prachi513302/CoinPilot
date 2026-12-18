# CoinPilot – Technical Indicators: Design, Assumptions, and Limitations

## 1. Overview

CoinPilot calculates three technical indicators on the Coin Detail page and via the backend indicator endpoint:

- **SMA** (Simple Moving Average)
- **EMA** (Exponential Moving Average)
- **RSI** (Relative Strength Index, using Wilder's smoothing)

Indicator values are derived from historical candlestick (`klines`) closing prices sourced from the Binance Spot REST API through the CoinPilot backend (`/api/market/klines/:symbol` and `/api/indicators`), with live updates for the active candle received over Socket.IO.

---

## 2. Formulas & Implementation

Implementations reside in:
- Frontend: `Frontend/src/utils/indicators.ts` (`calculateSMA`, `calculateEMA`, `calculateRSI`, `calculateIndicatorsFromCandles`)
- Backend: `Backend/src/services/technicalIndicatorService.ts` (`calculateSMA`, `calculateEMA`, `calculateRSI`, `calculateIndicators`)

### 2.1 Simple Moving Average (SMA)
- **Formula:** Arithmetic mean of the most recent $N$ closing prices:
  $$\text{SMA}_N = \frac{1}{N} \sum_{i = t - N + 1}^{t} C_i$$
- **Minimum data:** Requires at least `period` ($N$) candles; returns `null` when `candles.length < period`.

### 2.2 Exponential Moving Average (EMA)
- **Smoothing factor:** $k = \frac{2}{N + 1}$
- **Initialization:** Seeded with the SMA of the first $N$ closing prices in the fetched candle array.
- **Recurrence:** For each subsequent candle $i \ge N$:
  $$\text{EMA}_i = (C_i - \text{EMA}_{i-1}) \cdot k + \text{EMA}_{i-1}$$
- **Minimum data:** Requires at least `period` ($N$) candles; returns `null` when `candles.length < period`.

### 2.3 Relative Strength Index (RSI – Wilder's Smoothing)
- **Price changes:** $\Delta_i = C_i - C_{i-1}$ separated into `gain = max(Δ, 0)` and `loss = max(-Δ, 0)`.
- **Initial averages:** Simple average of gains and losses over the first $N$ price changes (`i = 1 .. period`).
- **Wilder's smoothing:** For each subsequent candle $i > N$:
  $$\text{avgGain}_i = \frac{\text{avgGain}_{i-1} \cdot (N - 1) + \text{gain}_i}{N}, \quad \text{avgLoss}_i = \frac{\text{avgLoss}_{i-1} \cdot (N - 1) + \text{loss}_i}{N}$$
- **RS & RSI:** $\text{RS} = \frac{\text{avgGain}}{\text{avgLoss}}$, $\text{RSI} = 100 - \frac{100}{1 + \text{RS}}$, clamped to $[0, 100]$.
- **Edge cases:**
  - `avgLoss === 0 && avgGain === 0` (completely flat prices) $\rightarrow 50$
  - `avgLoss === 0` (all gains) $\rightarrow 100$
  - `avgGain === 0` (all losses) $\rightarrow 0$
- **Minimum data:** Requires at least `period + 1` candles (for $N$ price changes); returns `null` when `candles.length <= period`.
- **UI threshold labels (analytical reference only):**
  - `RSI >= 70`: Overbought
  - `RSI <= 30`: Oversold
  - `30 < RSI < 70`: Neutral

---

## 3. Assumptions

1. **Positive finite closing prices:** Every candle must have a finite numeric `close > 0`. Invalid, missing, `NaN`, or non-positive values throw a validation error (`"Invalid closing prices."`).
2. **Chronological order & uniform intervals:** Candles are assumed to be ordered oldest-to-newest (`openTime` ascending) at a consistent timeframe (`1m`, `5m`, `15m`, `1h`, `4h`, `1d`, `1w` in the UI; 15 Binance intervals supported on `/api/indicators`) without missing bars.
3. **Configurable integer periods:**
   - Coin Detail UI offers presets of `7`, `14` (default), and `20` candles.
   - Backend `/api/indicators` accepts integer periods from `2` to `200` and candle limits from `2` to `1000`.
4. **Close-price-only basis:** All three indicators use candle `close` prices only; `open`, `high`, `low`, and `volume` are displayed on the candlestick chart/market stats but are not inputs to SMA, EMA, or RSI.
5. **Single exchange feed:** Market data reflects Binance Spot prices (via CoinPilot's backend cache/REST/WebSocket pipeline) and may differ slightly from other exchanges.

---

## 4. Limitations & Disclaimers

1. **Finite lookback window (100 candles in Coin Detail UI):**
   - The Coin Detail view fetches the most recent 100 candles (`getCryptoKlines(symbol, interval, 100)`).
   - Because **EMA** and **Wilder's RSI** are recursive (path-dependent), seeding them from the start of a 100-candle window can produce small differences compared to platforms that seed over 500+ candles—especially for larger periods such as `20` or longer.
2. **In-progress (unclosed) candle updates:**
   - Live Socket.IO `kline` updates modify the latest candle's `close` price before the interval closes, so SMA, EMA, and RSI update dynamically and are not final for the current bar until that candle closes.
3. **Lagging & single-dimensional signals:**
   - **SMA** and **EMA** are lagging trend-following averages; they react after price moves have already started and can produce whipsaws in sideways markets.
   - **RSI** is a momentum oscillator; during strong trends it can remain above `70` (overbought) or below `30` (oversold) for extended periods without an immediate reversal.
4. **Excluded market context:**
   - Indicators do not account for trading volume, order-book liquidity, bid/ask spreads, slippage, network/exchange outages, or macroeconomic and project-specific news.
5. **Timeframe sensitivity:**
   - Short intervals (e.g., `1m`, `5m`) carry significantly higher noise than higher timeframes (`4h`, `1d`, `1w`), so indicator interpretations depend heavily on the selected interval.
6. **Educational use only — not financial advice:**
   - Indicators and RSI labels (`Overbought`, `Oversold`, `Neutral`) are analytical tools for learning and market exploration. They are **not** guaranteed trading signals, price predictions, or personalized buy/sell recommendations.
