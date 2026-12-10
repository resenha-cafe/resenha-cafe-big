/**
 * Rotas da Leitura Multi-IA: pílula (gratuita) e leitura completa.
 * Hoje abertas. Quando existir assinatura, "full" passa a exigir login e plano
 * (authenticate + checagem de plano, respondendo 401/402).
 */
import * as Response from "./http/response.js";
import { withErrors, HttpError } from "./http/http-error.js";
import { RequestValidator } from "./http/request-validator.js";

const PUBLIC_CACHE = { "Cache-Control": "public, max-age=300" };
const STATUS_BY_CODE = { INVALID_DOI: 400, ARTICLE_NOT_FOUND: 404, NO_ABSTRACT: 422 };

/** Converte os códigos do caso de uso em respostas HTTP; o resto sobe como erro 500. */
async function guarded(fn) {
  try {
    return await fn();
  } catch (error) {
    const status = STATUS_BY_CODE[error?.code];
    if (status) throw new HttpError(status, error.code, error.message);
    throw error;
  }
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, "INVALID_JSON", "Corpo da requisição não é um JSON válido");
  }
}

export const readingRoutes = [
  {
    method: "GET",
    path: "/api/reading/pill",
    handler: withErrors(async (request, context) => {
      const doi = RequestValidator.validateDoi(new URL(request.url).searchParams.get("doi"));
      const pill = await guarded(() => context.get("articleReading").pill(doi));
      return Response.ok({ pill }, PUBLIC_CACHE);
    }),
  },
  {
    method: "POST",
    path: "/api/reading/full",
    handler: withErrors(async (request, context) => {
      const body = await readJson(request);
      const doi = RequestValidator.validateDoi(body?.doi);
      const reading = await guarded(() => context.get("articleReading").reading(doi));
      return Response.ok({ reading });
    }),
  },
];
