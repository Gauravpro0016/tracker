import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import { v2 as cloudinary } from "cloudinary";
import { enforceRateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const SAFE_FOLDER_REGEX = /^focusdesk(\/[a-z0-9_-]{1,40})?$/i;
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20MB
const ALLOWED_UPLOAD_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "video/mp4",
  "video/webm",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/ogg",
  "audio/webm",
  "audio/mp4",
  "application/pdf",
]);

function sanitizeFolder(raw: unknown): string {
  if (typeof raw !== "string") return "focusdesk";
  const trimmed = raw.trim();
  return SAFE_FOLDER_REGEX.test(trimmed) ? trimmed : "focusdesk";
}

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export async function POST(req: NextRequest) {
  try {
    const rate = enforceRateLimit(req, {
      keyPrefix: "upload",
      limit: 20,
      windowMs: 5 * 60 * 1000,
    });
    if (!rate.allowed) return rateLimitResponse(rate);

    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;

    if (!apiSecret || !apiKey || !cloudName) {
      return NextResponse.json(
        { error: "Cloudinary credentials not configured on server" },
        { status: 500 }
      );
    }

    const contentType = req.headers.get("content-type") || "";

    // 1. Direct Multipart Form Upload
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file") as File | null;
      const folder = sanitizeFolder(formData.get("folder"));

      if (!file) {
        return NextResponse.json({ error: "No file provided" }, { status: 400 });
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        return NextResponse.json({ error: "File exceeds 20MB limit" }, { status: 400 });
      }
      const mime = (file.type || "").toLowerCase().split(";")[0].trim();
      // Strict allowlist: excludes image/svg+xml, text/html, empty MIME, and scripts
      if (!mime || !ALLOWED_UPLOAD_MIMES.has(mime)) {
        return NextResponse.json(
          { error: "Unsupported file type. SVG and HTML uploads are not allowed." },
          { status: 400 }
        );
      }

      const bytes = await file.arrayBuffer();
      const buffer = Buffer.from(bytes);

      const result = await new Promise<any>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder,
            resource_type: "auto",
          },
          (error, res) => {
            if (error) reject(error);
            else resolve(res);
          }
        );
        stream.end(buffer);
      });

      return NextResponse.json({
        url: result.secure_url,
        public_id: result.public_id,
        format: result.format,
      });
    }

    // 2. JSON Signature Generation for Client-Side Direct Uploads
    const body = await req.json().catch(() => ({}));
    const folder = sanitizeFolder(body.folder);
    const timestamp = Math.round(new Date().getTime() / 1000);

    const paramsToSign = {
      folder,
      timestamp,
    };

    const signature = cloudinary.utils.api_sign_request(paramsToSign, apiSecret);

    return NextResponse.json({
      timestamp,
      signature,
      apiKey,
      cloudName,
      folder,
    });
  } catch (error: any) {
    console.error("Cloudinary upload error:", error);
    return NextResponse.json(
      { error: "Failed to handle upload" },
      { status: 500 }
    );
  }
}
