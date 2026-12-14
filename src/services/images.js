import multer from "multer";
import { env } from "../config/env.js";
import { HttpError } from "../utils/http.js";

const allowed = ["image/jpeg", "image/png", "image/webp"];

// Vercel limits request bodies to 4.5 MB, so keep uploads under that in total.
export const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 4 },
  fileFilter: (req, file, done) => {
    if (allowed.includes(file.mimetype)) return done(null, true);
    done(new HttpError(400, "Only JPG, PNG or WebP images are allowed."));
  },
}).array("images", 4);

export async function uploadToImgbb(file) {
  if (!env.imgbbKey) throw new HttpError(503, "Image hosting is not configured.");

  const body = new FormData();
  body.set("image", file.buffer.toString("base64"));

  const response = await fetch(`https://api.imgbb.com/1/upload?key=${env.imgbbKey}`, {
    method: "POST",
    body,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    throw new HttpError(502, "Image upload failed. Please try again.");
  }
  return result.data.url;
}
