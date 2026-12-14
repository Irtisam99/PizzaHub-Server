import { Router } from "express";
import { collections } from "../config/db.js";
import { requireRole, verifyToken } from "../middleware/auth.js";
import { orderJoins, toOrder } from "../utils/orders.js";
import { HttpError, requireText, toObjectId } from "../utils/http.js";

const router = Router();
router.use(verifyToken, requireRole("customer"));

function parseDeliveryDate(value) {
  const date = typeof value === "string" ? value : "";
  const parsed = new Date(`${date}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsed.getTime()) || !parsed.toISOString().startsWith(date)) {
    throw new HttpError(400, "Choose a valid delivery date.");
  }
  // Allow one day of slack for customers east or west of the server's timezone.
  const earliest = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const latest = new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10);
  if (date < earliest || date > latest) {
    throw new HttpError(400, "Delivery date must be within the next 60 days.");
  }
  return date;
}

router.post("/", async (req, res) => {
  const itemId = toObjectId(req.body?.itemId, "menu item");
  const item = await collections.menuItems.findOne({ _id: itemId, status: "approved" });
  if (!item) throw new HttpError(404, "This item is not available to order.");

  const vendor = await collections.users.findOne({ _id: item.vendorId });
  if (!vendor || vendor.isBlocked) throw new HttpError(409, "This restaurant is not taking orders.");
  if (String(item.vendorId) === String(req.user._id)) {
    throw new HttpError(403, "You cannot order your own item.");
  }

  const message = typeof req.body.message === "string" ? req.body.message.trim() : "";
  if (message.length > 300) throw new HttpError(400, "Message must be 300 characters or fewer.");

  // Customer and vendor are derived on the server, never taken from the request.
  const order = {
    itemId,
    itemName: item.itemName,
    price: item.price,
    vendorId: item.vendorId,
    customerId: req.user._id,
    deliveryDate: parseDeliveryDate(req.body.deliveryDate),
    deliveryAddress: requireText(req.body.deliveryAddress, "Delivery address", 250),
    message,
    status: "pending",
    createdAt: new Date(),
  };

  try {
    const { insertedId } = await collections.orders.insertOne(order);
    res.status(201).json(toOrder({ ...order, _id: insertedId, item }));
  } catch (error) {
    if (error.code === 11000) {
      throw new HttpError(409, "You already have an active order for this item on that date.");
    }
    throw error;
  }
});

router.get("/", async (req, res) => {
  const orders = await collections.orders
    .aggregate([{ $match: { customerId: req.user._id } }, { $sort: { createdAt: -1 } }, ...orderJoins])
    .toArray();
  res.json(orders.map(toOrder));
});

router.patch("/:id/cancel", async (req, res) => {
  const _id = toObjectId(req.params.id, "order");
  const order = await collections.orders.findOne({ _id });
  if (!order) throw new HttpError(404, "Order not found.");
  if (String(order.customerId) !== String(req.user._id)) {
    throw new HttpError(403, "You can only cancel your own orders.");
  }

  const result = await collections.orders.updateOne(
    { _id, status: "pending" },
    { $set: { status: "cancelled", respondedAt: new Date() } },
  );
  if (!result.modifiedCount) throw new HttpError(409, "Only pending orders can be cancelled.");
  res.json({ message: "Order cancelled." });
});

export default router;
