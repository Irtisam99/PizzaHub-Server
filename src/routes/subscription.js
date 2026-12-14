import { Router } from "express";
import { env } from "../config/env.js";
import { requireRole, verifyToken } from "../middleware/auth.js";
import { applyCheckoutSession, stripe, syncSubscription } from "../services/subscription.js";
import { isPremium } from "../utils/menu.js";
import { HttpError } from "../utils/http.js";

const router = Router();
router.use(verifyToken, requireRole("vendor"));

const view = (user) => ({
  plan: isPremium(user) ? "premium" : "free",
  expiresAt: isPremium(user) ? (user.subscriptionExpiresAt ?? null) : null,
  cancelAtPeriodEnd: Boolean(user.subscriptionCancelAtPeriodEnd),
  price: env.premiumPrice / 100,
  currency: env.premiumCurrency,
});

router.get("/", (req, res) => res.json(view(req.user)));

// The vendor always comes from the verified token, so nobody can pay for someone else.
router.post("/checkout", async (req, res) => {
  if (isPremium(req.user)) throw new HttpError(409, "You already have a Premium subscription.");

  const session = await stripe().checkout.sessions.create({
    mode: "subscription",
    customer_email: req.user.email,
    client_reference_id: String(req.user._id),
    metadata: { vendorId: String(req.user._id) },
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: env.premiumCurrency,
          unit_amount: env.premiumPrice,
          recurring: { interval: "month" },
          product_data: { name: "PizzaHub Premium" },
        },
      },
    ],
    success_url: `${env.clientUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${env.clientUrl}/payment/cancel`,
  });
  res.json({ url: session.url });
});

// Confirms with Stripe directly; the success redirect alone never activates Premium.
router.post("/verify", async (req, res) => {
  const sessionId = req.body?.sessionId;
  if (typeof sessionId !== "string" || !sessionId.startsWith("cs_")) {
    throw new HttpError(400, "A valid checkout session is required.");
  }
  const session = await stripe()
    .checkout.sessions.retrieve(sessionId)
    .catch(() => {
      throw new HttpError(404, "Checkout session not found.");
    });
  if (session.metadata?.vendorId !== String(req.user._id)) {
    throw new HttpError(403, "This payment belongs to another account.");
  }
  if (session.status === "open") return res.json({ activated: false });

  res.json({ activated: await applyCheckoutSession(session) });
});

// Premium stays until the paid period ends.
router.post("/cancel", async (req, res) => {
  if (!isPremium(req.user) || !req.user.stripeSubscriptionId) {
    throw new HttpError(409, "There is no active subscription to cancel.");
  }
  const subscription = await stripe().subscriptions.update(req.user.stripeSubscriptionId, {
    cancel_at_period_end: true,
  });
  await syncSubscription(subscription);
  res.json({ ...view(req.user), cancelAtPeriodEnd: true });
});

export default router;
