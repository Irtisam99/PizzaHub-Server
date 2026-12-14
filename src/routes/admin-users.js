import { Router } from "express";
import { collections } from "../config/db.js";
import { isPremium } from "../utils/menu.js";
import { escapeRegex, HttpError, queryText, toObjectId } from "../utils/http.js";

const router = Router();

function toUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    image: user.image ?? null,
    role: user.role ?? "customer",
    businessName: user.businessName ?? null,
    isBlocked: Boolean(user.isBlocked),
    subscriptionPlan: isPremium(user) ? "premium" : "free",
    subscriptionExpiresAt: user.subscriptionExpiresAt ?? null,
    createdAt: user.createdAt,
  };
}

router.get("/", async (req, res) => {
  const match = {};
  const search = queryText(req.query.search);
  if (search) {
    const term = new RegExp(escapeRegex(search), "i");
    match.$or = [{ name: term }, { email: term }];
  }
  if (["customer", "vendor", "admin"].includes(req.query.role)) match.role = req.query.role;

  const users = await collections.users.find(match).sort({ createdAt: -1 }).limit(500).toArray();
  res.json(users.map(toUser));
});

router.patch("/:id/block", async (req, res) => {
  const _id = toObjectId(req.params.id, "user");
  const isBlocked = req.body?.isBlocked;
  if (typeof isBlocked !== "boolean") throw new HttpError(400, "isBlocked must be true or false.");

  const user = await collections.users.findOne({ _id });
  if (!user) throw new HttpError(404, "User not found.");
  if (user.role === "admin") throw new HttpError(403, "Admin accounts cannot be blocked.");

  await collections.users.updateOne({ _id }, { $set: { isBlocked, updatedAt: new Date() } });
  res.json(toUser({ ...user, isBlocked }));
});

export default router;
