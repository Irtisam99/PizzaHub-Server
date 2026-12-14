import { collections } from "../config/db.js";

// Orders are kept as history, but nothing still awaiting delivery can stay open
// once its dish is gone. Accepted orders dated before today are left as they are.
export function cancelOpenOrders(itemId) {
  const today = new Date().toISOString().slice(0, 10);
  return collections.orders.updateMany(
    {
      itemId,
      $or: [{ status: "pending" }, { status: "accepted", deliveryDate: { $gte: today } }],
    },
    { $set: { status: "cancelled", respondedAt: new Date() } },
  );
}

export function toOrder(order) {
  return {
    id: String(order._id),
    itemId: String(order.itemId),
    itemName: order.item?.itemName ?? order.itemName,
    itemImage: order.item?.images?.[0] ?? null,
    itemRemoved: !order.item,
    price: order.price,
    vendor: order.vendor
      ? {
          id: String(order.vendor._id),
          name: order.vendor.businessName || order.vendor.name,
          email: order.vendor.email,
        }
      : null,
    customer: order.customer
      ? {
          id: String(order.customer._id),
          name: order.customer.name,
          email: order.customer.email,
          image: order.customer.image ?? null,
        }
      : null,
    deliveryDate: order.deliveryDate,
    deliveryAddress: order.deliveryAddress,
    message: order.message,
    status: order.status,
    createdAt: order.createdAt,
    respondedAt: order.respondedAt ?? null,
  };
}

const join = (from, field, as) => [
  { $lookup: { from, localField: field, foreignField: "_id", as } },
  { $unwind: { path: `$${as}`, preserveNullAndEmptyArrays: true } },
];

export const orderJoins = [
  ...join("menuItems", "itemId", "item"),
  ...join("user", "vendorId", "vendor"),
  ...join("user", "customerId", "customer"),
];
