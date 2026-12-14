import cors from "cors";
import express from "express";
import { client, ensureIndexes } from "./config/db.js";
import { env } from "./config/env.js";
import { errorHandler, notFound } from "./middleware/error.js";
import menuRoutes from "./routes/menu.js";
import { requireRole, verifyToken } from "./middleware/auth.js";
import vendorMenuRoutes from "./routes/vendor-menu.js";
import orderRoutes from "./routes/orders.js";
import vendorOrderRoutes from "./routes/vendor-orders.js";
import statsRoutes from "./routes/stats.js";
import adminUserRoutes from "./routes/admin-users.js";
import adminMenuRoutes from "./routes/admin-menu.js";
import adminTransactionRoutes from "./routes/admin-transactions.js";
import subscriptionRoutes from "./routes/subscription.js";
import webhookRoutes from "./routes/webhook.js";

const app = express();

app.use(cors({ origin: env.clientUrl }));
app.use(async (req, res, next) => {
  // Reconnects if an earlier attempt left the driver closed; otherwise a no-op.
  await client.connect();
  await ensureIndexes();
  next();
});

// The webhook is mounted before the JSON parser because it needs the raw body.
app.use("/api/stripe/webhook", webhookRoutes);
app.use(express.json({ limit: "100kb" }));

app.get("/", (req, res) => {
  res.json({ service: "PizzaHub API", status: "running" });
});

// API routes
app.use("/api/menu-items", menuRoutes);
app.use("/api/vendor", verifyToken, requireRole("vendor"));
app.use("/api/vendor/menu-items", vendorMenuRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/vendor/orders", vendorOrderRoutes);
app.use("/api/stats", statsRoutes);
app.use("/api/admin", verifyToken, requireRole("admin"));
app.use("/api/admin/users", adminUserRoutes);
app.use("/api/admin/menu-items", adminMenuRoutes);
app.use("/api/admin/transactions", adminTransactionRoutes);
app.use("/api/subscription", subscriptionRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
