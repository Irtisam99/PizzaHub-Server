import "dotenv/config";

export const env = {
  port: process.env.PORT || 8000,
  mongoUri: process.env.MONGO_DB_URI,
  dbName: process.env.DB_NAME || "pizzahubdb",
  clientUrl: (process.env.CLIENT_URL || "http://localhost:3000").replace(/\/$/, ""),
  authUrl: (process.env.BETTER_AUTH_URL || process.env.CLIENT_URL || "http://localhost:3000").replace(/\/$/, ""),
  imgbbKey: process.env.IMAGE_API_KEY,
  stripeKey: process.env.STRIPE_SECRET_KEY,
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
  premiumPrice: Number(process.env.PREMIUM_PRICE || 99900),
  premiumCurrency: process.env.PREMIUM_CURRENCY || "bdt",
};

if (!env.mongoUri) {
  throw new Error("MONGO_DB_URI is not set");
}
