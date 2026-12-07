import { streamChatCompletion, GatewayError } from "@lovable.dev/ai-gateway";

export type SafetyResult = { status: "safe" | "nsfw" | "illegal"; reason: string };

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

const PROMPT = `You are a content-safety classifier for a media vault.
Classify the user's caption (and the attached image or PDF document, if any) into exactly one category:
- "illegal": severe illegal content (e.g. child sexual abuse material, terrorism promotion, credible threats).
- "nsfw": adult sexual content, nudity, graphic violence or gore.
- "safe": everything else.
Reply with ONLY a JSON object: {"status": "safe" | "nsfw" | "illegal", "reason": "<one short sentence>"}`;

/** Runs a Gemini safety check server-side. Throws when the check cannot complete. */
export async function runSafetyScan(
  caption: string,
  image: { mime: string; bytes: ArrayBuffer } | null,
): Promise<SafetyResult> {
  const content: Array<
    { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }
  > = [{ type: "text", text: `Caption: ${JSON.stringify(caption)}` }];
  if (image) {
    content.push({
      type: "image_url",
      image_url: { url: `data:${image.mime};base64,${toBase64(image.bytes)}` },
    });
  }

  let text = "";
  try {
    const stream = await streamChatCompletion({
      model: "google/gemini-3.8-flash",
      messages: [
        { role: "system", content: PROMPT },
        { role: "user", content },
      ],
      response_format: { type: "json_object" },
    });
    for await (const event of stream) {
      const delta = event.choices?.[0]?.delta?.content;
      if (typeof delta === "string") text += delta;
    }
  } catch (err) {
    if (err instanceof GatewayError) console.error("Safety scan gateway error", err.code, err.ids);
    throw new Error("The AI safety check is unavailable right now. Please try again shortly.");
  }

  const match = text.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      const parsed = JSON.parse(match[0]) as { status?: unknown; reason?: unknown };
      if (parsed.status === "safe" || parsed.status === "nsfw" || parsed.status === "illegal") {
        return {
          status: parsed.status,
          reason: typeof parsed.reason === "string" ? parsed.reason.slice(0, 300) : "AI safety scan result.",
        };
      }
    } catch {
      // fall through
    }
  }
  throw new Error("The AI safety check returned an unreadable result. Please try again.");
}
