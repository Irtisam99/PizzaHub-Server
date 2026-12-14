import { createRemoteJWKSet, jwtVerify } from "jose";
import { collections } from "../config/db.js";
import { env } from "../config/env.js";
import { downgradeVendor } from "../services/plan.js";
import { HttpError, toObjectId } from "../utils/http.js";

const jwks = createRemoteJWKSet(new URL(`${env.clientUrl}/api/auth/jwks`));

/** Verifies the Bearer JWT issued by Better Auth and loads the user from the database. */
export async function verifyToken(req, res, next) {
  const [scheme, token] = (req.headers.authorization || "").split(" ");
  if (scheme !== "Bearer" || !token) {
    throw new HttpError(401, "Please sign in to continue.");
  }

  let payload;
  try {
    ({ payload } = await jwtVerify(token, jwks, {
      issuer: env.authUrl,
      audience: env.authUrl,
    }));
  } catch {
    throw new HttpError(401, "Your session is invalid or has expired.");
  }

  // Role and block state always come from the database, never from the client.
  const user = await collections.users.findOne({ _id: toObjectId(payload.sub, "user") });
  if (!user) throw new HttpError(401, "This account no longer exists.");
  if (user.isBlocked) throw new HttpError(403, "Your account has been blocked.");

  const expired =
    user.subscriptionPlan === "premium" &&
    user.subscriptionExpiresAt &&
    new Date(user.subscriptionExpiresAt) <= new Date();
  if (expired) {
    await downgradeVendor(user._id);
    user.subscriptionPlan = "free";
  }

  req.user = user;
  next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      throw new HttpError(403, "You do not have permission to do that.");
    }
    next();
  };
}
