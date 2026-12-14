import { Router } from "express";
import { collections } from "../config/db.js";
import { requireRole, verifyToken } from "../middleware/auth.js";

const router = Router();
router.use(verifyToken);

async function countBy(collection, match, field = "status") {
  const rows = await collection
    .aggregate([{ $match: match }, { $group: { _id: `$${field}`, count: { $sum: 1 } } }])
    .toArray();
  return Object.fromEntries(rows.map((row) => [row._id, row.count]));
}

// Orders per day for the last 14 days, used by the dashboard charts.
async function dailyOrders(match) {
  const since = new Date(Date.now() - 13 * 86_400_000);
  since.setUTCHours(0, 0, 0, 0);
  const rows = await collections.orders
    .aggregate([
      { $match: { ...match, createdAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } }, count: { $sum: 1 } } },
    ])
    .toArray();
  const counts = new Map(rows.map((row) => [row._id, row.count]));
  return Array.from({ length: 14 }, (_, index) => {
    const date = new Date(since.getTime() + index * 86_400_000).toISOString().slice(0, 10);
    return { date, orders: counts.get(date) ?? 0 };
  });
}

router.get("/customer", requireRole("customer"), async (req, res) => {
  const match = { customerId: req.user._id };
  const byStatus = await countBy(collections.orders, match);
  res.json({
    totalOrders: Object.values(byStatus).reduce((sum, n) => sum + n, 0),
    ordersByStatus: byStatus,
    daily: await dailyOrders(match),
  });
});

router.get("/vendor", requireRole("vendor"), async (req, res) => {
  const match = { vendorId: req.user._id };
  const [items, orders] = await Promise.all([
    countBy(collections.menuItems, match),
    countBy(collections.orders, match),
  ]);
  res.json({
    totalItems: Object.values(items).reduce((sum, n) => sum + n, 0),
    activeItems: items.approved ?? 0,
    itemsByStatus: items,
    ordersByStatus: orders,
    daily: await dailyOrders(match),
  });
});

router.get("/admin", requireRole("admin"), async (req, res) => {
  const [roles, items, transactions, itemsByCategory] = await Promise.all([
    countBy(collections.users, {}, "role"),
    countBy(collections.menuItems, {}),
    collections.transactions.countDocuments(),
    countBy(collections.menuItems, {}, "category"),
  ]);
  res.json({
    totalUsers: Object.values(roles).reduce((sum, n) => sum + n, 0),
    totalVendors: roles.vendor ?? 0,
    totalCustomers: roles.customer ?? 0,
    totalMenuItems: Object.values(items).reduce((sum, n) => sum + n, 0),
    pendingMenuItems: items.pending ?? 0,
    totalTransactions: transactions,
    itemsByCategory,
    daily: await dailyOrders({}),
  });
});

export default router;
