/**
 * Leitura da revista (rotas públicas, sem login).
 */
import { CONFIG, API_ENDPOINTS } from "../core/config.js";

async function getJson(path) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CONFIG.REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${CONFIG.API_BASE_URL}${path}`, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body?.success) {
      const error = new Error(body?.error || `Erro ${response.status}`);
      error.code = body?.code || "HTTP_ERROR";
      error.status = response.status;
      throw error;
    }
    return body;
  } catch (error) {
    if (error.name === "AbortError") throw new Error("A revista demorou para responder.");
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export const editorialService = {
  /** @returns {Promise<{edition, cover, stories}>} */
  latestEdition: () => getJson(API_ENDPOINTS.LATEST_EDITION),
  /** @returns {Promise<{question}>} */
  question: (slug) => getJson(`${API_ENDPOINTS.QUESTION}/${encodeURIComponent(slug)}`),
};
