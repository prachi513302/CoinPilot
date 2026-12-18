
# CoinPilot – Safe API Request Policy

## 1. Request Method
Use HTTP GET for public market-data requests.

## 2. Rate Limits
Follow Binance API request-weight and rate-limit rules.

## 3. Error Handling
- 400: Handle invalid requests.
- 403: Handle forbidden requests.
- 418: Stop requests during an IP ban.
- 429: Respect Retry-After.
- 500: Handle server errors.

## 4. Request Optimization
- Avoid unnecessary API calls.
- Cache frequently requested market data.
- Avoid duplicate requests.
- Use controlled retry mechanisms.

## 5. Security
- Never expose API secrets in frontend code.
- Keep environment variables in .env.
- Never commit .env files to GitHub.

## 6. Data Validation
- Validate trading symbols.
- Check API response status.
- Validate returned market data before processing.

## 7. Monitoring
Monitor API failures, response times,
and request-weight headers.

## 8. Compliance
Follow Binance API documentation,
applicable data-use terms, and rate limits.
