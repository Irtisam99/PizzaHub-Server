import Stripe from "stripe";
import { collections } from "../config/db.js";
import { env } from "../config/env.js";
import { HttpError, toObjectId } from "../utils/http.js";
import { downgradeVendor } from "./plan.js";

let stripeClient;

export function stripe() {
  if (!env.stripeKey) throw new HttpError(503, "Payments are not configured.");
  stripeClient ??= new Stripe(env.stripeKey);
  return stripeClient;
}

const idOf = (value) => (typeof value === "string" ? value : value?.id);

// Newer API versions report the billing period on the subscription item.
export function periodEnd(subscription) {
  const seconds =
    subscription.items?.data?.[0]?.current_period_end ?? subscription.current_period_end;
  return new Date(seconds * 1000);
}

async function recordTransaction(sessionId, data) {
  await collections.transactions.updateOne(
    { stripeSessionId: sessionId },
    { $set: data, $setOnInsert: { stripeSessionId: sessionId, createdAt: new Date() } },
    { upsert: true },
  );
}

/** Applies a Checkout Session fetched from Stripe. Safe to call more than once. */
export async function applyCheckoutSession(session) {
  const vendorId = toObjectId(session.metadata?.vendorId, "vendor");
  const paid = session.status === "complete" && session.payment_status === "paid";
  const subscriptionId = idOf(session.subscription) ?? null;

  await recordTransaction(session.id, {
    vendorId,
    plan: "premium",
    amount: (session.amount_total ?? env.premiumPrice) / 100,
    currency: session.currency ?? env.premiumCurrency,
    stripeSubscriptionId: subscriptionId,
    status: paid ? "paid" : session.status === "expired" ? "expired" : "failed",
  });

  if (!paid || !subscriptionId) return false;

  const subscription = await stripe().subscriptions.retrieve(subscriptionId);
  if (!["active", "trialing"].includes(subscription.status)) return false;

  await collections.users.updateOne(
    { _id: vendorId },
    {
      $set: {
        subscriptionPlan: "premium",
        subscriptionExpiresAt: periodEnd(subscription),
        stripeSubscriptionId: subscriptionId,
        subscriptionCancelAtPeriodEnd: Boolean(subscription.cancel_at_period_end),
      },
    },
  );
  return true;
}

export async function syncSubscription(subscription) {
  const user = await collections.users.findOne({ stripeSubscriptionId: subscription.id });
  if (!user) return;

  if (["canceled", "unpaid", "incomplete_expired"].includes(subscription.status)) {
    await downgradeVendor(user._id);
    return;
  }
  if (["active", "trialing"].includes(subscription.status)) {
    await collections.users.updateOne(
      { _id: user._id },
      {
        $set: {
          subscriptionPlan: "premium",
          subscriptionExpiresAt: periodEnd(subscription),
          subscriptionCancelAtPeriodEnd: Boolean(subscription.cancel_at_period_end),
        },
      },
    );
  }
}

/** Records renewals and failed renewals. The first payment comes from Checkout. */
export async function recordInvoice(invoice, status) {
  if (invoice.billing_reason !== "subscription_cycle") return;
  const subscriptionId = idOf(
    invoice.parent?.subscription_details?.subscription ?? invoice.subscription,
  );
  const user = await collections.users.findOne({ stripeSubscriptionId: subscriptionId });
  if (!user) return;

  await recordTransaction(invoice.id, {
    vendorId: user._id,
    plan: "premium",
    amount: (status === "paid" ? invoice.amount_paid : invoice.amount_due) / 100,
    currency: invoice.currency,
    stripeSubscriptionId: subscriptionId,
    status,
  });
}
