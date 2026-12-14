import { collections } from "../config/db.js";
import { HttpError } from "../utils/http.js";
import { isPremium } from "../utils/menu.js";

export const FREE_LIMIT = 3;
// Pending items hold a slot so approval can never push a Free vendor over the limit.
export const SLOT_STATUSES = ["pending", "approved"];

export async function assertFreeSlot(vendor, ignoreId) {
  if (isPremium(vendor)) return;
  const used = await collections.menuItems.countDocuments({
    vendorId: vendor._id,
    status: { $in: SLOT_STATUSES },
    ...(ignoreId ? { _id: { $ne: ignoreId } } : {}),
  });
  if (used >= FREE_LIMIT) {
    throw new HttpError(
      403,
      `The Free plan allows ${FREE_LIMIT} active menu items. Upgrade to Premium to publish more.`,
    );
  }
}

/** When Premium ends, keep the oldest three items live and deactivate the rest. */
export async function downgradeVendor(vendorId) {
  await collections.users.updateOne({ _id: vendorId }, { $set: { subscriptionPlan: "free" } });
  const extra = await collections.menuItems
    .find({ vendorId, status: { $in: SLOT_STATUSES } })
    .sort({ createdAt: 1 })
    .skip(FREE_LIMIT)
    .project({ _id: 1 })
    .toArray();
  if (extra.length) {
    await collections.menuItems.updateMany(
      { _id: { $in: extra.map((item) => item._id) } },
      { $set: { status: "inactive" } },
    );
  }
}
