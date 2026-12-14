import { Router } from "express";
import { collections } from "../config/db.js";

const router = Router();

// Payment records are read only: there are deliberately no write routes here.
router.get("/", async (req, res) => {
  const transactions = await collections.transactions
    .aggregate([
      { $sort: { createdAt: -1 } },
      { $limit: 500 },
      { $lookup: { from: "user", localField: "vendorId", foreignField: "_id", as: "vendor" } },
      { $unwind: { path: "$vendor", preserveNullAndEmptyArrays: true } },
    ])
    .toArray();

  res.json(
    transactions.map((t) => ({
      id: String(t._id),
      vendor: t.vendor
        ? { name: t.vendor.businessName || t.vendor.name, email: t.vendor.email }
        : null,
      plan: t.plan,
      amount: t.amount,
      currency: t.currency,
      status: t.status,
      stripeSessionId: t.stripeSessionId,
      createdAt: t.createdAt,
    })),
  );
});

export default router;
