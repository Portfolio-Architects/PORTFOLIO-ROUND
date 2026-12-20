/**
 * Reads a Fetch Response body as UTF-8 text while enforcing a strict byte ceiling.
 * Prevents unbounded upstream responses from exhausting Cloudflare Worker isolate memory.
 * Returns `null` if the response exceeds `maxBytes` or cannot be read.
 */
export async function readResponseTextBounded(
  res: Response,
  maxBytes: number,
): Promise<string | null> {
  if (!res) return null;
  if (!Number.isFinite(maxBytes) || maxBytes <= 0) {
    await res.body?.cancel().catch(() => {});
    return null;
  }

  const contentLengthHeader = res.headers?.get?.('content-length');
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      await res.body?.cancel().catch(() => {});
      return null;
    }
  }

  if (res.body && typeof res.body.getReader === 'function') {
    let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
    try {
      reader = res.body.getReader();
      const decoder = new TextDecoder();
      let totalBytes = 0;
      let output = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > maxBytes) {
            await reader.cancel().catch(() => {});
            return null;
          }
          output += decoder.decode(value, { stream: true });
        }
      }
      output += decoder.decode();
      return output;
    } catch {
      await reader?.cancel().catch(() => {});
      return null;
    } finally {
      reader?.releaseLock();
    }
  }

  try {
    const text = await res.text();
    if (new TextEncoder().encode(text).byteLength > maxBytes) {
      return null;
    }
    return text;
  } catch {
    return null;
  }
}

/**
 * Reads and parses a JSON Response body while enforcing a strict UTF-8 byte ceiling.
 * Returns `null` if the payload exceeds `maxBytes` or is invalid JSON.
 */
export async function readResponseJsonBounded(
  res: Response,
  maxBytes: number,
): Promise<unknown | null> {
  const text = await readResponseTextBounded(res, maxBytes);
  if (text === null) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

export type BoundedRequestJsonResult =
  | { ok: true; data: unknown }
  | { ok: false; reason: 'too_large' | 'invalid_json' };

/**
 * Reads and parses a Fetch Request JSON body while enforcing a strict UTF-8 byte ceiling.
 * Prevents oversized POST/PATCH payloads from exhausting Cloudflare Worker isolate memory.
 */
export async function readRequestJsonBounded(
  request: Request,
  maxBytes: number,
): Promise<BoundedRequestJsonResult> {
  if (!request) return { ok: false, reason: 'invalid_json' };
  if (!Number.isFinite(maxBytes) || maxBytes <= 0) {
    await request.body?.cancel().catch(() => {});
    return { ok: false, reason: 'too_large' };
  }

  const contentLengthHeader = request.headers?.get?.('content-length');
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      await request.body?.cancel().catch(() => {});
      return { ok: false, reason: 'too_large' };
    }
  }

  let text: string;
  if (request.body && typeof request.body.getReader === 'function') {
    let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
    try {
      reader = request.body.getReader();
      const decoder = new TextDecoder();
      let totalBytes = 0;
      let output = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > maxBytes) {
            await reader.cancel().catch(() => {});
            return { ok: false, reason: 'too_large' };
          }
          output += decoder.decode(value, { stream: true });
        }
      }
      output += decoder.decode();
      text = output;
    } catch {
      await reader?.cancel().catch(() => {});
      return { ok: false, reason: 'invalid_json' };
    } finally {
      reader?.releaseLock();
    }
  } else {
    try {
      text = await request.text();
    } catch {
      return { ok: false, reason: 'invalid_json' };
    }
    if (new TextEncoder().encode(text).byteLength > maxBytes) {
      return { ok: false, reason: 'too_large' };
    }
  }

  try {
    return { ok: true, data: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, reason: 'invalid_json' };
  }
}
