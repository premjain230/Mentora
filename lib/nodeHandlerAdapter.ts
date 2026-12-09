import { NextRequest, NextResponse } from "next/server";

export async function runNodeHandler(
  handler: any,
  req: NextRequest,
  queryParams: Record<string, string> = {}
): Promise<NextResponse> {
  let body: any = null;
  const contentType = req.headers.get("content-type") || "";
  if (req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS") {
    try {
      const rawText = await req.text();
      if (contentType.includes("application/json")) {
        if (!rawText.trim()) {
          body = {};
        } else {
          try {
            const parsed = JSON.parse(rawText);
            // Keep invalid/primitive JSON or oversized payloads as string when needed,
            // and let readJsonBody handle validation consistently.
            body = parsed !== null && typeof parsed === "object" ? parsed : rawText;
          } catch {
            // Preserve invalid JSON string so readJsonBody rejects with 400 Invalid JSON body.
            body = rawText;
          }
        }
      } else {
        body = rawText;
      }
    } catch {
      body = "";
    }
  }

  return new Promise<NextResponse>(async (resolve) => {
    const responseHeaders = new Headers();
    let isResolved = false;
    let headersSent = false;
    let streamWriter: WritableStreamDefaultWriter<Uint8Array> | null = null;

    const mockRes: any = {
      statusCode: 200,
      get headersSent() {
        return headersSent || isResolved;
      },
      setHeader(name: string, value: string | number) {
        responseHeaders.set(name, String(value));
        return this;
      },
      getHeader(name: string) {
        return responseHeaders.get(name);
      },
      status(code: number) {
        this.statusCode = code;
        return this;
      },
      write(chunk: any) {
        if (!streamWriter) {
          headersSent = true;
          isResolved = true;
          const { readable, writable } = new TransformStream();
          streamWriter = writable.getWriter();
          resolve(new NextResponse(readable, { status: this.statusCode, headers: responseHeaders }));
        }
        const encoded = typeof chunk === "string" ? new TextEncoder().encode(chunk) : chunk;
        streamWriter.write(encoded).catch(() => {});
        return true;
      },
      json(data: any) {
        if (isResolved) return;
        headersSent = true;
        isResolved = true;
        responseHeaders.set("Content-Type", "application/json");
        resolve(NextResponse.json(data, { status: this.statusCode, headers: responseHeaders }));
      },
      send(data: any) {
        if (isResolved) return;
        headersSent = true;
        isResolved = true;
        if (
          data !== null &&
          typeof data === "object" &&
          !(data instanceof Uint8Array) &&
          !Buffer.isBuffer(data) &&
          typeof data.getReader !== "function"
        ) {
          responseHeaders.set("Content-Type", "application/json");
          resolve(NextResponse.json(data, { status: this.statusCode, headers: responseHeaders }));
          return;
        }
        resolve(new NextResponse(data, { status: this.statusCode, headers: responseHeaders }));
      },
      end(data?: any) {
        if (streamWriter) {
          if (data) {
            const encoded = typeof data === "string" ? new TextEncoder().encode(data) : data;
            streamWriter.write(encoded).catch(() => {});
          }
          streamWriter.close().catch(() => {});
          return;
        }
        if (isResolved) return;
        headersSent = true;
        isResolved = true;
        resolve(new NextResponse(data ?? null, { status: this.statusCode, headers: responseHeaders }));
      },
    };

    const url = new URL(req.url);
    const query: Record<string, any> = { ...queryParams };
    url.searchParams.forEach((val, key) => {
      query[key] = val;
    });

    const forwardedFor = req.headers.get("x-forwarded-for");
    const remoteIp =
      (forwardedFor ? forwardedFor.split(",")[0]?.trim() : "") ||
      req.headers.get("x-real-ip")?.trim() ||
      req.ip ||
      "127.0.0.1";

    const mockReq: any = {
      method: req.method,
      url: req.url,
      headers: Object.fromEntries(req.headers.entries()),
      query,
      body,
      socket: { remoteAddress: remoteIp },
      on(event: string, callback: any) {
        if (event === "data" && body) {
          callback(typeof body === "string" ? body : JSON.stringify(body));
        }
        if (event === "end") {
          callback();
        }
        return this;
      },
    };

    try {
      const fn = handler.default || handler;
      await fn(mockReq, mockRes);
      if (streamWriter) {
        streamWriter.close().catch(() => {});
      }
      if (!isResolved) {
        isResolved = true;
        resolve(new NextResponse(null, { status: mockRes.statusCode || 204, headers: responseHeaders }));
      }
    } catch (err: any) {
      console.error("Route execution error:", err);
      if (streamWriter) {
        streamWriter.close().catch(() => {});
      }
      if (!isResolved) {
        isResolved = true;
        resolve(
          NextResponse.json(
            { error: "Internal server error" },
            { status: 500 }
          )
        );
      }
    }
  });
}
