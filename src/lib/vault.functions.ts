import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { checkMedia, sha256Hex, MB, type MediaType } from "./limits";

const mediaType = z.enum(["voice", "picture", "video", "pdf"]);

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

function newCapsuleId() {
  const year = new Date().getUTCFullYear();
  const rand = Array.from(crypto.getRandomValues(new Uint8Array(4)))
    .map((b) => b.toString(36).padStart(2, "0"))
    .join("")
    .slice(0, 6)
    .toUpperCase();
  return `ZP-${year}-${rand}`;
}

const codeHash = (capsuleId: string, code: string) => sha256Hex(`${capsuleId}:${code.trim()}`);

/** Step 1: validate, lock the UTC start time on the server, return a presigned upload URL. */
export const startUpload = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        mediaType,
        fileName: z.string().min(1).max(200),
        mimeType: z.string().min(1).max(100),
        fileSize: z.number().int().positive(),
        sha256: z.string().regex(/^[a-f0-9]{64}$/),
        caption: z.string().trim().min(1).max(2000),
        visibility: z.enum(["public", "private", "scheduled"]),
        accessCode: z.string().trim().min(4).max(64).optional(),
        revealAt: z.string().datetime().optional(),
        recipientHandle: z.string().trim().max(40).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const check = checkMedia(data.mediaType, data.fileSize, data.mimeType);
    if (!check.ok) return { ok: false as const, error: check.error };
    if (data.visibility === "private" && !data.accessCode) {
      return { ok: false as const, error: "Private capsules need an access code (4+ characters)." };
    }
    if (data.visibility === "scheduled" && (!data.revealAt || new Date(data.revealAt).getTime() <= Date.now())) {
      return { ok: false as const, error: "Choose a reveal time in the future." };
    }

    const db = await admin();
    const id = newCapsuleId();
    const ext = (data.fileName.split(".").pop() ?? "bin").replace(/[^a-zA-Z0-9]/g, "").slice(0, 8) || "bin";
    const objectKey = `capsules/${context.userId}/${id}.${ext}`;
    const recipient = data.recipientHandle
      ? data.recipientHandle.replace(/^@/, "").toLowerCase() || null
      : null;

    const { data: row, error } = await db
      .from("capsules")
      .insert({
        id,
        owner_id: context.userId,
        media_type: data.mediaType,
        visibility: data.visibility,
        access_code_hash: data.visibility === "private" && data.accessCode ? await codeHash(id, data.accessCode) : null,
        reveal_at: data.visibility === "scheduled" ? (data.revealAt ?? null) : null,
        recipient_handle: recipient,
        caption: data.caption,
        file_name: data.fileName,
        mime_type: data.mimeType,
        file_size: data.fileSize,
        sha256: data.sha256,
        object_key: objectKey,
        status: "pending_upload",
      })
      .select("id, upload_started_at")
      .single();
    if (error || !row) {
      console.error("startUpload insert", error);
      return { ok: false as const, error: "Could not start the upload." };
    }

    const { presignPut } = await import("./r2.server");
    const uploadUrl = await presignPut(objectKey, data.mimeType, data.fileSize);
    return { ok: true as const, id: row.id, uploadStartedAt: row.upload_started_at, uploadUrl };
  });

/** Step 2: verify the stored object, run the Gemini safety scan, and seal or block. */
export const finalizeUpload = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().min(1).max(40) }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: cap } = await db
      .from("capsules")
      .select("*")
      .eq("id", data.id)
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (!cap || cap.status !== "pending_upload") return { ok: false as const, error: "Upload not found." };

    const r2 = await import("./r2.server");
    const head = await r2.headObject(cap.object_key);
    if (!head) return { ok: false as const, error: "The file did not reach storage. Please try again." };
    const sizeCheck = checkMedia(cap.media_type as MediaType, head.size, cap.mime_type);
    if (!sizeCheck.ok || head.size !== cap.file_size) {
      await r2.deleteObject(cap.object_key);
      await db.from("capsules").delete().eq("id", cap.id);
      return { ok: false as const, error: sizeCheck.ok ? "The uploaded file did not match." : sizeCheck.error };
    }

    let image: { mime: string; bytes: ArrayBuffer } | null = null;
    const bytes = await r2.getObjectBytes(cap.object_key);
    const serverHash = await sha256Hex(bytes);
    if (serverHash !== cap.sha256) {
      await r2.deleteObject(cap.object_key);
      await db.from("capsules").delete().eq("id", cap.id);
      return { ok: false as const, error: "The file's fingerprint did not match. Please try again." };
    }
    if (cap.media_type === "picture") image = { mime: cap.mime_type, bytes };
    // Gemini reads PDFs directly; very large documents are scanned by caption only.
    if (cap.media_type === "pdf" && bytes.byteLength <= 15 * MB) image = { mime: "application/pdf", bytes };

    const { runSafetyScan } = await import("./safety.server");
    let scan;
    try {
      scan = await runSafetyScan(cap.caption, image);
    } catch (e) {
      await r2.deleteObject(cap.object_key);
      await db.from("capsules").delete().eq("id", cap.id);
      return { ok: false as const, error: e instanceof Error ? e.message : "Safety check failed." };
    }

    if (scan.status === "illegal") {
      await r2.deleteObject(cap.object_key);
      await db
        .from("capsules")
        .update({ status: "blocked", safety_status: "illegal", safety_reason: scan.reason })
        .eq("id", cap.id);
      return { ok: true as const, outcome: "blocked" as const, reason: scan.reason };
    }
    if (scan.status === "nsfw") {
      await db
        .from("capsules")
        .update({ status: "pending_nsfw", safety_status: "nsfw", safety_reason: scan.reason })
        .eq("id", cap.id);
      return { ok: true as const, outcome: "nsfw" as const, reason: scan.reason };
    }
    const { data: sealed } = await db
      .from("capsules")
      .update({ status: "sealed", safety_status: "safe", safety_reason: scan.reason, upload_completed_at: new Date().toISOString() })
      .eq("id", cap.id)
      .select("upload_completed_at")
      .single();
    return { ok: true as const, outcome: "sealed" as const, reason: scan.reason, completedAt: sealed?.upload_completed_at ?? null };
  });

/** Uploader decides on an NSFW-flagged capsule. */
export const resolveNsfw = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().min(1).max(40), proceed: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: cap } = await db
      .from("capsules")
      .select("id, object_key, status")
      .eq("id", data.id)
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (!cap || cap.status !== "pending_nsfw") return { ok: false as const };
    if (!data.proceed) {
      const r2 = await import("./r2.server");
      await r2.deleteObject(cap.object_key);
      await db.from("capsules").delete().eq("id", cap.id);
      return { ok: true as const };
    }
    await db.from("capsules").update({ status: "sealed", upload_completed_at: new Date().toISOString() }).eq("id", cap.id);
    return { ok: true as const };
  });

export type FeedItem = {
  id: string;
  isMine: boolean;
  isIncoming: boolean;
  sender: { handle: string; displayName: string; avatarUrl: string | null };
  mediaType: string;
  visibility: string;
  revealAt: string | null;
  recipientHandle: string | null;
  caption: string;
  fileSize: number;
  mimeType: string;
  sha256: string;
  safetyStatus: string | null;
  safetyReason: string | null;
  uploadStartedAt: string;
  uploadCompletedAt: string | null;
  deletedAt: string | null;
  privateLocked: boolean;
  timeLocked: boolean;
};

export const getFeed = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ codes: z.array(z.string().max(64)).max(20) }).parse(d))
  .handler(async ({ data, context }): Promise<{ items: FeedItem[]; myHandle: string }> => {
    const db = await admin();
    const [{ data: me }, { data: blocks }, { data: declines }] = await Promise.all([
      db.from("profiles").select("handle").eq("id", context.userId).single(),
      db.from("blocked_senders").select("blocked_handle").eq("user_id", context.userId),
      db.from("capsule_declines").select("capsule_id").eq("user_id", context.userId),
    ]);
    const myHandle = me?.handle ?? "";
    const blocked = new Set((blocks ?? []).map((b) => b.blocked_handle));
    const declined = new Set((declines ?? []).map((d) => d.capsule_id));

    const { data: rows, error } = await db
      .from("capsules")
      .select("*, profiles!capsules_owner_id_fkey(handle, display_name, avatar_url)")
      .eq("status", "sealed")
      .order("upload_started_at", { ascending: false })
      .limit(200);
    if (error) {
      console.error("getFeed", error);
      return { items: [], myHandle };
    }

    const now = Date.now();
    const items: FeedItem[] = [];
    for (const r of rows ?? []) {
      const p = r.profiles as { handle: string; display_name: string; avatar_url: string | null } | null;
      const handle = p?.handle ?? "unknown";
      const isMine = r.owner_id === context.userId;
      if (!isMine && (blocked.has(handle) || declined.has(r.id))) continue;
      // Directed scheduled capsules are only visible to their sender and recipient.
      if (!isMine && r.recipient_handle && r.recipient_handle !== myHandle) continue;
      let privateLocked = false;
      if (r.visibility === "private" && !isMine) {
        privateLocked = true;
        for (const c of data.codes) {
          if ((await codeHash(r.id, c)) === r.access_code_hash) { privateLocked = false; break; }
        }
      }
      const timeLocked = r.visibility === "scheduled" && !!r.reveal_at && new Date(r.reveal_at).getTime() > now;
      items.push({
        id: r.id,
        isMine,
        isIncoming: !isMine && r.recipient_handle === myHandle,
        sender: { handle, displayName: p?.display_name ?? handle, avatarUrl: p?.avatar_url ?? null },
        mediaType: r.media_type,
        visibility: r.visibility,
        revealAt: r.reveal_at,
        recipientHandle: r.recipient_handle,
        caption: r.caption,
        fileSize: r.file_size,
        mimeType: r.mime_type,
        sha256: r.sha256,
        safetyStatus: r.safety_status,
        safetyReason: r.safety_reason,
        uploadStartedAt: r.upload_started_at,
        uploadCompletedAt: r.upload_completed_at,
        deletedAt: r.deleted_at,
        privateLocked,
        timeLocked,
      });
    }
    return { items, myHandle };
  });

/** Short-lived download link, only after private-code and reveal-time checks pass on the server. */
export const getMediaUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().min(1).max(40), code: z.string().max(64).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: r } = await db.from("capsules").select("*").eq("id", data.id).maybeSingle();
    if (!r || r.status !== "sealed" || r.deleted_at) return { ok: false as const, error: "Media not available." };
    const isMine = r.owner_id === context.userId;
    if (!isMine) {
      if (r.recipient_handle) {
        const { data: me } = await db.from("profiles").select("handle").eq("id", context.userId).single();
        if (me?.handle !== r.recipient_handle) return { ok: false as const, error: "Media not available." };
      }
      if (r.visibility === "private" && (!data.code || (await codeHash(r.id, data.code)) !== r.access_code_hash)) {
        return { ok: false as const, error: "This capsule is locked." };
      }
      if (r.visibility === "scheduled" && r.reveal_at && new Date(r.reveal_at).getTime() > Date.now()) {
        return { ok: false as const, error: "This time-capsule hasn't opened yet." };
      }
    }
    const { presignGet } = await import("./r2.server");
    return { ok: true as const, url: await presignGet(r.object_key) };
  });

/** Removes the media file and leaves an audit tombstone (UTC start time + hash kept). */
export const deleteCapsule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().min(1).max(40) }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: r } = await db
      .from("capsules")
      .select("id, object_key, deleted_at")
      .eq("id", data.id)
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (!r || r.deleted_at) return { ok: false as const };
    const r2 = await import("./r2.server");
    await r2.deleteObject(r.object_key);
    await db.from("capsules").update({ deleted_at: new Date().toISOString() }).eq("id", r.id);
    return { ok: true as const };
  });
