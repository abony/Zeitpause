// Server-enforced media size limits. Shared so the UI can warn early.
export const MB = 1024 * 1024;

export type MediaType = "voice" | "picture" | "video" | "pdf";
export const MEDIA_TYPES: readonly MediaType[] = ["voice", "picture", "video", "pdf"];

/** Hard cap on the total bytes sent in one upload session, across all selected files. */
export const SESSION_CAP_BYTES = 100 * MB;
/** PDFs above this size get a free-tier warning but stay uploadable. */
export const PDF_WARN_BYTES = 5 * MB;

export const MAX_BYTES: Record<MediaType, number> = {
  picture: 2 * MB,
  video: 20 * MB,
  voice: 10 * MB,
  pdf: SESSION_CAP_BYTES,
};

export const MEDIA_LABEL: Record<MediaType, string> = {
  picture: "Photos",
  video: "Videos",
  voice: "Voice notes",
  pdf: "PDFs",
};

const MIME_OK: Record<MediaType, (m: string) => boolean> = {
  picture: (m) => m.startsWith("image/"),
  video: (m) => m.startsWith("video/"),
  voice: (m) => m.startsWith("audio/"),
  pdf: (m) => m === "application/pdf",
};

/** Total-size guard for one upload session. Runs before any bytes are sent. */
export function checkSession(totalBytes: number): { ok: true } | { ok: false; error: string } {
  if (totalBytes > SESSION_CAP_BYTES) {
    return {
      ok: false,
      error: `You selected ${formatSessionMegabytes(totalBytes)}. A single upload session is limited to 100 MB in total, so nothing was sent. Remove or shrink files to get under 100 MB.`,
    };
  }
  return { ok: true };
}

export function formatSessionMegabytes(bytes: number): string {
  return `${(bytes / MB).toFixed(6).replace(/0+$/, "").replace(/\.$/, "")} MB`;
}

export function pdfNeedsWarning(type: MediaType, size: number): boolean {
  return type === "pdf" && size > PDF_WARN_BYTES;
}

export function checkMedia(
  type: MediaType,
  size: number,
  mime: string,
): { ok: true } | { ok: false; error: string } {
  if (!Number.isFinite(size) || size <= 0) return { ok: false, error: "The file is empty." };
  if (!MIME_OK[type](mime)) {
    const name = type === "voice" ? "audio" : type === "pdf" ? "PDF" : type;
    return { ok: false, error: `That file is not a valid ${name} file.` };
  }
  const session = checkSession(size);
  if (!session.ok) return session;
  const max = MAX_BYTES[type];
  if (size > max) {
    return { ok: false, error: `${MEDIA_LABEL[type]} must be ${max / MB} MB or smaller.` };
  }
  return { ok: true };
}

export function formatBytes(b: number): string {
  if (b < 1024) return `${b} B`;
  if (b < MB) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / MB).toFixed(2)} MB`;
}

export function formatUtc(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toISOString().replace("T", " ").slice(0, 19) + " UTC";
}

export function formatLocal(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, {
    year: "numeric", month: "short", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", timeZoneName: "short",
  });
}

export async function sha256Hex(data: ArrayBuffer | Uint8Array | string): Promise<string> {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return Array.from(new Uint8Array(digest)).map((x) => x.toString(16).padStart(2, "0")).join("");
}
