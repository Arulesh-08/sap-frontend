// Single source of truth for the backend API URL.
// Defaults directly to the live Render cloud backend.
const BASE_URL =
  import.meta.env.VITE_API_URL || "https://sap-backend-1.onrender.com/api";

/**
 * Safely parse a fetch Response body as JSON.
 * Prevents raw JSON SyntaxErrors when proxies/hosts return HTML or plain text
 * (e.g. during cold starts, 502/503 outages, or rate limits).
 */
export async function parseJsonResponse(res, fallbackMessage = "Request failed") {
  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    try {
      return await res.json();
    } catch {
      return { message: fallbackMessage };
    }
  }
  const text = await res.text().catch(() => "");
  try {
    return JSON.parse(text);
  } catch {
    return { message: text && text.length < 300 ? text : fallbackMessage };
  }
}

export default BASE_URL;
