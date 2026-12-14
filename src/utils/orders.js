export function toOrder(order) {
  return {
    id: String(order._id),
    itemId: String(order.itemId),
    itemName: order.item?.itemName ?? order.itemName,
    itemImage: order.item?.images?.[0] ?? null,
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
