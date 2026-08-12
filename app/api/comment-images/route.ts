import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { getLocalStoragePaths } from "../../../lib/local-storage";

export const runtime = "nodejs";

const allowedImageTypes = new Map([
  ["image/png", "png"],
  ["image/jpeg", "jpg"],
  ["image/webp", "webp"],
  ["image/gif", "gif"],
]);

const maxImageBytes = 8 * 1024 * 1024;
const keyPrefix = "comment-images/";

function validKey(value: unknown): value is string {
  return typeof value === "string" && /^comment-images\/[0-9a-f-]{36}\.(png|jpg|webp|gif)$/i.test(value);
}

function imagePath(key: string) {
  return path.join(getLocalStoragePaths().commentImagesRoot, path.basename(key));
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const image = formData.get("image");
    if (!(image instanceof File)) return Response.json({ error: "Image file is required" }, { status: 400 });
    const extension = allowedImageTypes.get(image.type);
    if (!extension) return Response.json({ error: "Only PNG, JPEG, WebP, and GIF images are supported" }, { status: 415 });
    if (!image.size || image.size > maxImageBytes) return Response.json({ error: "Each image must be 8 MB or smaller" }, { status: 413 });

    const id = crypto.randomUUID();
    const key = `${keyPrefix}${id}.${extension}`;
    await mkdir(getLocalStoragePaths().commentImagesRoot, { recursive: true });
    await writeFile(imagePath(key), Buffer.from(await image.arrayBuffer()), { flag: "wx" });
    return Response.json({ image: { id, key, name: image.name.slice(0, 180), contentType: image.type, size: image.size } }, { status: 201 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Image upload failed" }, { status: 503 });
  }
}

export async function GET(request: Request) {
  try {
    const key = new URL(request.url).searchParams.get("key");
    if (!validKey(key)) return Response.json({ error: "Invalid image key" }, { status: 400 });
    let body: Buffer;
    try {
      body = await readFile(imagePath(key));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return Response.json({ error: "Image not found" }, { status: 404 });
      throw error;
    }
    const extension = path.extname(key).slice(1).toLowerCase();
    const contentType = extension === "jpg" ? "image/jpeg" : `image/${extension}`;
    const headers = new Headers();
    headers.set("content-type", contentType);
    headers.set("content-length", String(body.byteLength));
    headers.set("etag", `"${path.basename(key, path.extname(key))}"`);
    headers.set("cache-control", "private, max-age=31536000, immutable");
    headers.set("content-security-policy", "default-src 'none'; sandbox");
    headers.set("x-content-type-options", "nosniff");
    return new Response(new Uint8Array(body), { headers });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Image retrieval failed" }, { status: 503 });
  }
}

export async function DELETE(request: Request) {
  try {
    const payload = await request.json() as { key?: string };
    if (!validKey(payload.key)) return Response.json({ error: "Invalid image key" }, { status: 400 });
    try {
      await unlink(imagePath(payload.key));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Image deletion failed" }, { status: 503 });
  }
}
