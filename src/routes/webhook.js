import express, { Router } from "express";
import { env } from "../config/env.js";
import {
  applyCheckoutSession,
  recordInvoice,
  stripe,
  syncSubscription,
} from "../services/subscription.js";
import { HttpError } from "../utils/http.js";

const router = Router();

// Signature verification needs the raw request body.
router.post("/", express.raw({ type: "application/json" }), async (req, res) => {
  if (!env.stripeWebhookSecret) throw new HttpError(503, "Webhook secret is not configured.");

  let event;
  try {
    event = stripe().webhooks.constructEvent(
      req.body,
      req.headers["stripe-signature"],
      env.stripeWebhookSecret,
    );
  } catch {
    throw new HttpError(400, "Invalid webhook signature.");
  }

  const object = event.data.object;
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
    case "checkout.session.async_payment_failed":
    case "checkout.session.expired":
      if (object.metadata?.vendorId) await applyCheckoutSession(object);
      break;
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      await syncSubscription(object);
      break;
    case "invoice.paid":
      await recordInvoice(object, "paid");
      break;
    case "invoice.payment_failed":
      await recordInvoice(object, "failed");
      break;
  }
  res.json({ received: true });
});

export default router;
