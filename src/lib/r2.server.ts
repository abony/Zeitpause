import { AwsClient } from "aws4fetch";

function cfg() {
  const accountId = process.env["R2_ACCOUNT_ID"];
  const accessKeyId = process.env["R2_ACCESS_KEY_ID"];
  const secretAccessKey = process.env["R2_SECRET_ACCESS_KEY"];
  const bucket = process.env["R2_BUCKET"];
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
    throw new Error("Media storage is not configured");
  }
  const client = new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region: "auto" });
  const base = `https://${accountId}.r2.cloudflarestorage.com/${bucket}`;
  return { client, base };
}

function objectUrl(base: string, key: string) {
  return `${base}/${key.split("/").map(encodeURIComponent).join("/")}`;
}

/** Presigned PUT; Content-Length and Content-Type are signed, so the upload must match them exactly. */
export async function presignPut(key: string, contentType: string, size: number, expiresSec = 600) {
  const { client, base } = cfg();
  const url = new URL(objectUrl(base, key));
  url.searchParams.set("X-Amz-Expires", String(expiresSec));
  const signed = await client.sign(
    new Request(url, {
      method: "PUT",
      headers: { "Content-Type": contentType, "Content-Length": String(size) },
    }),
    { aws: { signQuery: true, allHeaders: true } },
  );
  return signed.url;
}

export async function presignGet(key: string, expiresSec = 300) {
  const { client, base } = cfg();
  const url = new URL(objectUrl(base, key));
  url.searchParams.set("X-Amz-Expires", String(expiresSec));
  const signed = await client.sign(new Request(url, { method: "GET" }), { aws: { signQuery: true } });
  return signed.url;
}

export async function headObject(key: string): Promise<{ size: number; contentType: string } | null> {
  const { client, base } = cfg();
  const res = await client.fetch(objectUrl(base, key), { method: "HEAD" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Storage check failed (${res.status})`);
  return {
    size: Number(res.headers.get("content-length") ?? "0"),
    contentType: res.headers.get("content-type") ?? "",
  };
}

export async function getObjectBytes(key: string): Promise<ArrayBuffer> {
  const { client, base } = cfg();
  const res = await client.fetch(objectUrl(base, key));
  if (!res.ok) throw new Error(`Storage read failed (${res.status})`);
  return res.arrayBuffer();
}

export async function deleteObject(key: string) {
  const { client, base } = cfg();
  const res = await client.fetch(objectUrl(base, key), { method: "DELETE" });
  if (!res.ok && res.status !== 404) throw new Error(`Storage delete failed (${res.status})`);
}
