/**
 * Pílula (gratuita) e Leitura completa de um artigo.
 */
import { CONFIG } from "../core/config.js";

async function request(path, { method = "GET", body, timeoutMs = CONFIG.REQUEST_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${CONFIG.API_BASE_URL}${path}`, {
      method,
      signal: controller.signal,
      headers: { Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.success) {
      const error = new Error(data?.error || `Erro ${response.status}`);
      error.code = data?.code || "HTTP_ERROR";
      error.status = response.status;
      throw error;
    }
    return data;
  } catch (error) {
    if (error.name === "AbortError") {
      throw Object.assign(new Error("A leitura demorou para responder."), { code: "TIMEOUT" });
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export const readingService = {
  /** @returns {Promise<object>} pílula: { asked, found, limit, audience, basis, demo, models } */
  async pill(doi) {
    return (await request(`/api/reading/pill?doi=${encodeURIComponent(doi)}`)).pill;
  },
  /** @returns {Promise<object>} leitura: { found, useInYourWork, citation, basis, demo, models } */
  async full(doi) {
    return (await request("/api/reading/full", { method: "POST", body: { doi }, timeoutMs: 60000 })).reading;
  },
};

export default readingService;
