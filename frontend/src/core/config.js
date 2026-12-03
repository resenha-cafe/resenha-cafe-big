/**
 * Configurações centrais do frontend.
 *
 * Mantém constantes de acesso à API e valores padrão.
 * Nenhum componente deve chamar a URL diretamente.
 */

const PROD_API = "https://resenha-cafe-search.wy30032000.workers.dev";
const API_STORAGE_KEY = "resenha:apiBase";

/**
 * Escolhe a URL da API:
 * - ?api=<url> na página fixa uma URL (salva no navegador); ?api=prod volta ao padrão;
 * - localhost -> http://localhost:8787 (wrangler dev);
 * - Codespaces (<nome>-<porta>.app.github.dev) -> mesma URL na porta 8787;
 * - qualquer outro lugar -> produção.
 */
function resolveApiBase() {
  if (typeof window === "undefined") return PROD_API;
  if (typeof process !== "undefined" && process.env?.VITEST) return PROD_API; // testes

  try {
    const fromQuery = new URLSearchParams(window.location.search).get("api");
    if (fromQuery === "prod") {
      localStorage.removeItem(API_STORAGE_KEY);
      return PROD_API;
    }
    if (fromQuery) localStorage.setItem(API_STORAGE_KEY, fromQuery);
    const saved = localStorage.getItem(API_STORAGE_KEY);
    if (saved) return saved.replace(/\/+$/, "");
  } catch {
    // localStorage indisponível (modo privado etc.): segue a detecção abaixo
  }

  const { hostname, protocol } = window.location;
  if (hostname === "localhost" || hostname === "127.0.0.1") return "http://localhost:8787";
  const codespace = hostname.match(/^(.*)-\d+\.app\.github\.dev$/);
  if (codespace) return `${protocol}//${codespace[1]}-8787.app.github.dev`;
  return PROD_API;
}

export const CONFIG = Object.freeze({
  /**
   * URL base do Worker (busca, revista e API do TCC).
   * @type {string}
   */
  API_BASE_URL: resolveApiBase(),

  /**
   * Timeout padrão para requisições HTTP (ms).
   * @type {number}
   */
  REQUEST_TIMEOUT_MS: 20000,

  /**
   * Limite padrão de resultados por busca.
   * @type {number}
   */
  DEFAULT_SEARCH_LIMIT: 20,

  /**
   * Limite máximo permitido pela interface.
   * @type {number}
   */
  MAX_SEARCH_LIMIT: 100,

  /**
   * Ano mínimo aceito nos filtros.
   * Decisão editorial do Resenha & Café.
   * @type {number}
   */
  MIN_YEAR: 1600,
});

/**
 * Endpoints do Worker que o frontend público consome.
 *
 * Saúde, métricas e cache são endpoints operacionais
 * e não fazem parte do contrato público da interface.
 */
export const API_ENDPOINTS = Object.freeze({
  SEARCH: "/search",
  ARTICLE: "/article",
  MULTI_AI_REVIEW: "/review",
  LATEST_EDITION: "/api/editions/latest",
  QUESTION: "/api/questions",
});
