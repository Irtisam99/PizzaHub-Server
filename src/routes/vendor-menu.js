import { Router } from "express";
import { collections } from "../config/db.js";
import { imageUpload, uploadToImgbb } from "../services/images.js";
import { assertFreeSlot } from "../services/plan.js";
import { categories, toMenuItem } from "../utils/menu.js";
import { HttpError, requireText, toObjectId } from "../utils/http.js";

const router = Router();

function parseFields(body = {}) {
  const category = requireText(body.category, "Category", 60);
  if (!categories.includes(category)) throw new HttpError(400, "Choose a valid category.");
  const price = Number(body.price);
  if (!Number.isFinite(price) || price <= 0 || price > 1_000_000) {
    throw new HttpError(400, "Price must be a number greater than zero.");
  }
  return {
    itemName: requireText(body.itemName, "Item name", 80),
    category,
    description: requireText(body.description, "Description", 500),
    price,
    location: requireText(body.location, "Location", 100),
  };
}

// Every lookup is scoped to the signed-in vendor, so ownership is always enforced.
async function findOwnItem(req) {
  const item = await collections.menuItems.findOne({
    _id: toObjectId(req.params.id, "menu item"),
    vendorId: req.user._id,
  });
  if (!item) throw new HttpError(404, "Menu item not found.");
  return item;
}

router.get("/", async (req, res) => {
  const items = await collections.menuItems
    .find({ vendorId: req.user._id })
    .sort({ createdAt: -1 })
    .toArray();
  res.json(items.map((item) => toMenuItem(item)));
});

router.get("/:id", async (req, res) => {
  res.json(toMenuItem(await findOwnItem(req)));
});

router.post("/", imageUpload, async (req, res) => {
  const fields = parseFields(req.body);
  if (!req.files?.length) throw new HttpError(400, "Upload at least one item image.");
  await assertFreeSlot(req.user);

  const images = await Promise.all(req.files.map(uploadToImgbb));
  const item = {
    vendorId: req.user._id,
    ...fields,
    images,
    status: "pending",
    createdAt: new Date(),
  };
  const { insertedId } = await collections.menuItems.insertOne(item);
  res.status(201).json(toMenuItem({ ...item, _id: insertedId }));
});

// Edited content goes back to the admin for review.
router.patch("/:id", imageUpload, async (req, res) => {
  const item = await findOwnItem(req);
  const fields = parseFields(req.body);
  if (item.status !== "inactive") await assertFreeSlot(req.user, item._id);

  const images = req.files?.length
    ? await Promise.all(req.files.map(uploadToImgbb))
    : item.images;
  const update = {
    ...fields,
    images,
    status: item.status === "inactive" ? "inactive" : "pending",
    needsReview: true,
  };
  await collections.menuItems.updateOne({ _id: item._id }, { $set: update });
  res.json(toMenuItem({ ...item, ...update }));
});

router.patch("/:id/availability", async (req, res) => {
  const item = await findOwnItem(req);
  const available = req.body?.available;
  if (typeof available !== "boolean") throw new HttpError(400, "Availability must be true or false.");

  let status;
  if (!available) {
    if (item.status !== "approved") throw new HttpError(409, "Only approved items can be hidden.");
    status = "inactive";
  } else {
    if (item.status !== "inactive") throw new HttpError(409, "This item is not hidden.");
    await assertFreeSlot(req.user, item._id);
    status = item.needsReview ? "pending" : "approved";
  }
  await collections.menuItems.updateOne({ _id: item._id }, { $set: { status } });
  res.json(toMenuItem({ ...item, status }));
});

router.delete("/:id", async (req, res) => {
  const item = await findOwnItem(req);
  await collections.orders.updateMany(
    { itemId: item._id, status: "pending" },
    { $set: { status: "rejected", respondedAt: new Date() } },
  );
  await collections.menuItems.deleteOne({ _id: item._id });
  res.json({ message: "Menu item deleted." });
});

export default router;
