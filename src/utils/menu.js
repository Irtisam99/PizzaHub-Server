export const categories = [
  "Classic Pizzas",
  "Vegetarian Pizzas",
  "Meat Lovers",
  "Specialty / Gourmet Pizzas",
  "Sides & Appetizers",
  "Beverages & Desserts",
];

export function isPremium(user) {
  return (
    user?.subscriptionPlan === "premium" &&
    (!user.subscriptionExpiresAt || new Date(user.subscriptionExpiresAt) > new Date())
  );
}

export function vendorSummary(vendor) {
  if (!vendor) return null;
  return {
    id: String(vendor._id),
    name: vendor.businessName || vendor.name,
    image: vendor.image ?? null,
    premium: isPremium(vendor),
  };
}

export function toMenuItem(item, vendor = item.vendor) {
  return {
    id: String(item._id),
    vendorId: String(item.vendorId),
    itemName: item.itemName,
    category: item.category,
    description: item.description,
    price: item.price,
    location: item.location,
    images: item.images ?? [],
    status: item.status,
    createdAt: item.createdAt,
    ...(vendor ? { vendor: vendorSummary(vendor) } : {}),
  };
}

/** Joins each menu item with its vendor and hides items from blocked vendors. */
export const withVendor = [
  { $lookup: { from: "user", localField: "vendorId", foreignField: "_id", as: "vendor" } },
  { $unwind: "$vendor" },
  { $match: { "vendor.isBlocked": { $ne: true } } },
];
