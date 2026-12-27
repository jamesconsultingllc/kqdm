export const PROFILE_WRITE_HEADER = "X-Contact-Profile-Write";
export const CREATE_CLAIM_HEADER = "X-Contact-Create-Claim";
export const CREATE_CLAIM_URL = "https://kqdm.christine-james.workers.dev/api/contact/claim";
export const CREATE_CLAIM = /^([0-9a-f]{64})\.[0-9a-f-]{36}$/;

export function isContactKey(value: string | undefined): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/i.test(value);
}

type JsonResult = { status: 200; data: unknown } | { status: 400 | 413 | 415 };

export async function readBoundedJson(message: Request | Response, limit = 30_000): Promise<JsonResult> {
  if (message.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return { status: 415 };
  }
  const reader = message.body?.getReader();
  if (!reader) return { status: 400 };

  let size = 0;
  try {
    if (Number(message.headers.get("Content-Length")) > limit) {
      await reader.cancel();
      return { status: 413 };
    }
    const bytes = new Uint8Array(limit);
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.byteLength > limit) {
        await reader.cancel();
        return { status: 413 };
      }
      bytes.set(value, size);
      size += value.byteLength;
    }
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size));
    return { status: 200, data: JSON.parse(text) };
  } catch {
    return { status: 400 };
  } finally {
    reader.releaseLock();
  }
}
