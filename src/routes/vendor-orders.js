import { Router } from "express";
import { collections } from "../config/db.js";
import { orderJoins, toOrder } from "../utils/orders.js";
import { HttpError, toObjectId } from "../utils/http.js";

const router = Router();

router.get("/", async (req, res) => {
  const orders = await collections.orders
    .aggregate([{ $match: { vendorId: req.user._id } }, { $sort: { createdAt: -1 } }, ...orderJoins])
    .toArray();
  res.json(orders.map(toOrder));
});

router.patch("/:id", async (req, res) => {
  const _id = toObjectId(req.params.id, "order");
  const status = req.body?.status;
  if (!["accepted", "rejected"].includes(status)) {
    throw new HttpError(400, "Status must be accepted or rejected.");
  }

  const order = await collections.orders.findOne({ _id });
  if (!order) throw new HttpError(404, "Order not found.");
  if (String(order.vendorId) !== String(req.user._id)) {
    throw new HttpError(403, "This order belongs to another restaurant.");
  }

  // Filtering on "pending" makes the response a one-time action.
  const result = await collections.orders.updateOne(
    { _id, status: "pending" },
    { $set: { status, respondedAt: new Date() } },
  );
  if (!result.modifiedCount) throw new HttpError(409, "This order has already been handled.");
  res.json({ message: `Order ${status}.` });
});

export default router;
