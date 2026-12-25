"use client";

import { getDownloadURL, getStorage, ref, uploadBytes } from "firebase/storage";
import { initFirebase } from "@/lib/firebase";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const FREE_LIBRARY_QUOTA_BYTES = 10 * 1024 * 1024;
export const PRO_LIBRARY_QUOTA_BYTES = 50 * 1024 * 1024;

const EXT_TO_MIME: Record<string, string> = {
  txt: "text/plain",
  md: "text/markdown",
  markdown: "text/markdown",
  csv: "text/csv",
  json: "application/json",
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

export function resolveSafeMimeType(file: File): string {
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  if (ext && EXT_TO_MIME[ext]) {
    if (!file.type || file.type === "application/vnd.ms-excel" || file.type === "application/octet-stream") {
      return EXT_TO_MIME[ext];
    }
  }
  return file.type || (ext && EXT_TO_MIME[ext]) || "application/octet-stream";
}

export async function prepareAndUploadLibraryFile(
  file: File,
  { maxBytes = MAX_UPLOAD_BYTES }: { maxBytes?: number } = {}
): Promise<{
  mimeType: string;
  sizeBytes: number;
  textContent: string;
  storagePath: string | null;
  downloadUrl: string | null;
}> {
  if (file.size > maxBytes) {
    throw new Error(`File exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB upload limit.`);
  }

  const mimeType = resolveSafeMimeType(file);
  const isText =
    mimeType.startsWith("text/") ||
    mimeType === "application/json" ||
    /\.(txt|md|markdown|csv|json)$/i.test(file.name);

  const textContent = isText
    ? (await file.text()).slice(0, 340000)
    : `Uploaded file: ${file.name} (${mimeType}, ${Math.max(1, Math.round(file.size / 1024))} KB)`;

  let storagePath: string | null = null;
  let downloadUrl: string | null = null;

  const { app, auth } = await initFirebase();
  const uid = auth?.currentUser?.uid;
  if (app && uid && app.options?.storageBucket) {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80) || "file";
    const fileId = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}_${safeName}`;
    const candidatePath = `users/${uid}/library/${fileId}`;
    try {
      const storage = getStorage(app);
      const storageRef = ref(storage, candidatePath);
      await uploadBytes(storageRef, file, { contentType: mimeType });
      downloadUrl = await getDownloadURL(storageRef);
      storagePath = candidatePath;
    } catch (err: any) {
      // Surface Firebase Storage rule/permission rejections explicitly on binary files;
      // allow text/markdown fallback only if Storage bucket rejects due to unconfigured CORS in local preview.
      if (!isText) {
        throw new Error(err?.message || "Failed to upload binary file to Firebase Storage.");
      }
      console.warn("[library-upload] Storage upload skipped for text note:", err?.message || err);
    }
  }

  return {
    mimeType,
    sizeBytes: file.size,
    textContent,
    storagePath,
    downloadUrl,
  };
}
