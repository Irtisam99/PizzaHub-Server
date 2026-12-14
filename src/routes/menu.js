import { Router } from "express";
import { collections } from "../config/db.js";
import { verifyToken } from "../middleware/auth.js";
import { categories, toMenuItem, withVendor } from "../utils/menu.js";
import { escapeRegex, HttpError, queryText, toObjectId } from "../utils/http.js";

const router = Router();

const sorts = {
  newest: { createdAt: -1 },
  price_asc: { price: 1, createdAt: -1 },
  price_desc: { price: -1, createdAt: -1 },
};

/**
 * GET /api/menu-items
 * Query: search, category, location, minPrice, maxPrice, sort, page, limit
 */
router.get("/", async (req, res) => {
  const match = { status: "approved" };
  const search = queryText(req.query.search);
  const category = queryText(req.query.category);
  const location = queryText(req.query.location);

  if (categories.includes(category)) match.category = category;
  if (location) match.location = new RegExp(`^${escapeRegex(location)}$`, "i");

  const price = {};
  const min = Number(req.query.minPrice);
  const max = Number(req.query.maxPrice);
  if (req.query.minPrice && Number.isFinite(min)) price.$gte = min;
  if (req.query.maxPrice && Number.isFinite(max)) price.$lte = max;
  if (Object.keys(price).length) match.price = price;

  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(48, Math.max(1, Number.parseInt(req.query.limit, 10) || 12));

  const pipeline = [{ $match: match }, ...withVendor];
  if (search) {
    const term = new RegExp(escapeRegex(search), "i");
    pipeline.push({
      $match: {
        $or: [{ itemName: term }, { description: term }, { "vendor.businessName": term }],
      },
    });
  }
  pipeline.push({
    $facet: {
      items: [
        { $sort: sorts[req.query.sort] ?? sorts.newest },
        { $skip: (page - 1) * limit },
        { $limit: limit },
      ],
      total: [{ $count: "count" }],
    },
  });

  const [result] = await collections.menuItems.aggregate(pipeline).toArray();
  const total = result.total[0]?.count ?? 0;

  res.json({
    items: result.items.map((item) => toMenuItem(item)),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
  });
});

router.get("/locations", async (req, res) => {
  const locations = await collections.menuItems.distinct("location", { status: "approved" });
  res.json(locations.sort((a, b) => a.localeCompare(b)));
});

// Items from Premium vendors are placed first.
router.get("/featured", async (req, res) => {
  const items = await collections.menuItems
    .aggregate([
      { $match: { status: "approved" } },
      ...withVendor,
      {
        $addFields: {
          featured: {
            $and: [
              { $eq: ["$vendor.subscriptionPlan", "premium"] },
              { $gt: ["$vendor.subscriptionExpiresAt", new Date()] },
            ],
          },
        },
      },
      { $sort: { featured: -1, createdAt: -1 } },
      { $limit: 8 },
    ])
    .toArray();
  res.json(items.map((item) => toMenuItem(item)));
});

router.get("/:id", verifyToken, async (req, res) => {
  const _id = toObjectId(req.params.id, "menu item");
  const [item] = await collections.menuItems
    .aggregate([{ $match: { _id } }, ...withVendor])
    .toArray();

  const isOwner = item && String(item.vendorId) === String(req.user._id);
  if (!item || (item.status !== "approved" && !isOwner && req.user.role !== "admin")) {
    throw new HttpError(404, "This menu item does not exist or is not available.");
  }
  res.json(toMenuItem(item));
});

export default router;
