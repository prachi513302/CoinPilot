
# CoinPilot – Data Source Decision Record

## 1. Selected Data Source
Binance REST API

## 2. API Type
REST API using HTTP GET requests.

## 3. Market Type
Binance Spot Market.

## 4. Supported Trading Pairs
- BTCUSDT
- ETHUSDT
- BNBUSDT
- SOLUSDT

## 5. API Endpoints
- /api/v3/ping
- /api/v3/time
- /api/v3/exchangeInfo
- /api/v3/ticker/price
- /api/v3/ticker/24hr
- /api/v3/klines

## 6. Authentication
Public market-data endpoints do not require API authentication.

## 7. Response Format
JSON

## 8. Integration Technology
- Node.js
- Express.js
- TypeScript

## 9. Decision
Binance REST API is selected as the initial
market-data provider for CoinPilot.

## 10. Documentation
https://developers.binance.com/docs/binance-spot-api-docs/rest-api
