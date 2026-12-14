import { ObjectId } from "mongodb";

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function toObjectId(value, label = "record") {
  if (typeof value !== "string" || !ObjectId.isValid(value) || value.length !== 24) {
    throw new HttpError(404, `That ${label} does not exist.`);
  }
  return new ObjectId(value);
}

export function requireText(value, label, max = 200) {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) throw new HttpError(400, `${label} is required.`);
  if (text.length > max) {
    throw new HttpError(400, `${label} must be ${max} characters or fewer.`);
  }
  return text;
}

export function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function queryText(value) {
  return typeof value === "string" ? value.trim().slice(0, 100) : "";
}
