import "dotenv/config";
import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer as createViteServer } from "vite";

import rwaMarketsHandler from "./api/rwa-markets.js";
import priceHistoryHandler from "./api/price-history.js";
import poolDetailsHandler from "./api/pool-details.js";
import xstocksAssetHandler from "./api/xstocks-asset.js";
import jupiterQuoteHandler from "./api/jupiter-quote.js";
import walletHoldingsHandler from "./api/wallet-holdings.js";
import agentHandler from "./api/agent.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 3000;

type ApiHandler = (req: Request, res: Response) => Promise<unknown> | unknown;

function wrapVercelHandler(handler: ApiHandler) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      await handler(req, res);
    } catch (err) {
      next(err);
    }
  };
}

async function startServer() {
  const app = express();
  app.set("trust proxy", true);
  app.use(express.json({ limit: "1mb" }));

  app.all("/api/rwa-markets", wrapVercelHandler(rwaMarketsHandler));
  app.all("/api/price-history", wrapVercelHandler(priceHistoryHandler));
  app.all("/api/pool-details", wrapVercelHandler(poolDetailsHandler));
  app.all("/api/xstocks-asset", wrapVercelHandler(xstocksAssetHandler));
  app.all("/api/jupiter-quote", wrapVercelHandler(jupiterQuoteHandler));
  app.all("/api/wallet-holdings", wrapVercelHandler(walletHoldingsHandler));
  app.all("/api/agent", wrapVercelHandler(agentHandler));

  if (process.env.NODE_ENV === "production") {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`StockFlow server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
