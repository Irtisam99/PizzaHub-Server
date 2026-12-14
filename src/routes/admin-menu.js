import { Router } from "express";
import { collections } from "../config/db.js";
import { categories, toMenuItem } from "../utils/menu.js";
import { escapeRegex, HttpError, queryText, toObjectId } from "../utils/http.js";

const router = Router();
const statuses = ["pending", "approved", "rejected", "inactive"];

router.get("/", async (req, res) => {
  const match = {};
  const search = queryText(req.query.search);
  if (search) match.itemName = new RegExp(escapeRegex(search), "i");
  if (statuses.includes(req.query.status)) match.status = req.query.status;
  if (categories.includes(req.query.category)) match.category = req.query.category;

  const items = await collections.menuItems
    .aggregate([
      { $match: match },
      { $sort: { createdAt: -1 } },
      { $limit: 500 },
      { $lookup: { from: "user", localField: "vendorId", foreignField: "_id", as: "vendor" } },
      { $unwind: { path: "$vendor", preserveNullAndEmptyArrays: true } },
    ])
    .toArray();
  res.json(items.map((item) => toMenuItem(item)));
});

router.patch("/:id/status", async (req, res) => {
  const _id = toObjectId(req.params.id, "menu item");
  const status = req.body?.status;
  if (!statuses.includes(status)) throw new HttpError(400, "Choose a valid status.");

  const result = await collections.menuItems.updateOne(
    { _id },
    { $set: { status, needsReview: status === "pending" } },
  );
  if (!result.matchedCount) throw new HttpError(404, "Menu item not found.");
  res.json({ message: `Item marked as ${status}.` });
});

router.delete("/:id", async (req, res) => {
  const _id = toObjectId(req.params.id, "menu item");
  const result = await collections.menuItems.deleteOne({ _id });
  if (!result.deletedCount) throw new HttpError(404, "Menu item not found.");
  await collections.orders.updateMany(
    { itemId: _id, status: "pending" },
    { $set: { status: "rejected", respondedAt: new Date() } },
  );
  res.json({ message: "Menu item deleted." });
});

export default router;
