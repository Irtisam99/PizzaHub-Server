import { MongoClient } from "mongodb";
import { env } from "./env.js";

const client = new MongoClient(env.mongoUri);
const db = client.db(env.dbName);

// "user" is managed by Better Auth on the client application.
export const collections = {
  users: db.collection("user"),
  menuItems: db.collection("menuItems"),
  orders: db.collection("orders"),
  transactions: db.collection("transactions"),
};

let indexes;

export function ensureIndexes() {
  indexes ??= Promise.all([
    collections.menuItems.createIndex({ status: 1, createdAt: -1 }),
    collections.menuItems.createIndex({ vendorId: 1 }),
    collections.orders.createIndex({ customerId: 1, createdAt: -1 }),
    collections.orders.createIndex({ vendorId: 1, createdAt: -1 }),
    // One active order per customer, item and delivery date.
    collections.orders.createIndex(
      { customerId: 1, itemId: 1, deliveryDate: 1 },
      {
        unique: true,
        partialFilterExpression: { status: { $in: ["pending", "accepted"] } },
      },
    ),
    collections.transactions.createIndex({ stripeSessionId: 1 }, { unique: true }),
  ]).catch((error) => {
    indexes = undefined;
    throw error;
  });
  return indexes;
}

export { client };
