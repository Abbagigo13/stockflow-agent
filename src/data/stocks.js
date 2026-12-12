export const TRACKED_STOCKS = [
  {
    symbol: "NVDAx",
    name: "NVIDIA xStock",
    underlyingSymbol: "NVDA",
    category: "Technology",
    matchNames: ["nvidia"],
  },
  {
    symbol: "AAPLx",
    name: "Apple xStock",
    underlyingSymbol: "AAPL",
    category: "Technology",
    matchNames: ["apple"],
  },
  {
    symbol: "TSLAx",
    name: "Tesla xStock",
    underlyingSymbol: "TSLA",
    category: "Automotive",
    matchNames: ["tesla"],
  },
  {
    symbol: "SPYx",
    name: "SPDR S&P 500 ETF xStock",
    underlyingSymbol: "SPY",
    category: "ETF",
    matchNames: ["spdr s&p 500", "s&p 500", "spy"],
  },
  {
    symbol: "MSFTx",
    name: "Microsoft xStock",
    underlyingSymbol: "MSFT",
    category: "Technology",
    matchNames: ["microsoft"],
  },
  {
    symbol: "AMZNx",
    name: "Amazon.com xStock",
    underlyingSymbol: "AMZN",
    category: "Consumer",
    matchNames: ["amazon"],
  },
  {
    symbol: "GOOGLx",
    name: "Alphabet xStock",
    underlyingSymbol: "GOOGL",
    category: "Technology",
    matchNames: ["alphabet", "google"],
  },
  {
    symbol: "METAx",
    name: "Meta xStock",
    underlyingSymbol: "META",
    category: "Technology",
    matchNames: ["meta platforms", "meta"],
  },
  {
    symbol: "QQQx",
    name: "Nasdaq xStock",
    underlyingSymbol: "QQQ",
    category: "ETF",
    matchNames: ["invesco qqq", "nasdaq", "qqq"],
  },
  {
    symbol: "COINx",
    name: "Coinbase xStock",
    underlyingSymbol: "COIN",
    category: "Financials",
    matchNames: ["coinbase"],
  },
];

export const stocks = TRACKED_STOCKS.map(
  ({ symbol, name, underlyingSymbol, category }) => ({
    symbol,
    name,
    underlyingSymbol,
    category,
  })
);