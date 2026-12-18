
# CoinPilot – Binance Market API

Base URL: `http://localhost:5000/api/market`

## 1. Get Current Crypto Price

GET `/price/:symbol`

Example:
`/price/BTCUSDT`

Returns the latest trading price.

## 2. Get 24-Hour Ticker

GET `/ticker/:symbol`

Example:
`/ticker/BTCUSDT`

Returns:
- Latest price
- Price change
- Price change percentage
- 24-hour high and low
- Trading volume

## 3. Get Candlestick Data

GET `/klines/:symbol`

Query parameters:
- `interval`: 1m, 5m, 15m, 30m, 1h, 4h, 1d, 1w, 1M
- `limit`: 1–1000

Example:
`/klines/BTCUSDT?interval=1h&limit=10`

Returns historical candlestick data.

## Data Source

Binance Spot REST API

https://developers.binance.com/docs/binance-spot-api-docs/rest-api
