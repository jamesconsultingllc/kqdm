// JSON responses for /api/* routes. public/_headers only covers static assets, so API
// responses set their own security headers here.
const SECURITY_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  "Referrer-Policy": "no-referrer",
} as const;

export function jsonResponse(request: Request, body: string, status: number, headers: Record<string, string> = {}): Response {
  return new Response(request.method === "HEAD" ? null : body, {
    status,
    headers: { ...SECURITY_HEADERS, ...headers },
  });
}

export function errorResponse(request: Request, status: number, message: string, headers: Record<string, string> = {}): Response {
  return jsonResponse(request, JSON.stringify({ error: message }), status, { "Cache-Control": "no-store", ...headers });
}
