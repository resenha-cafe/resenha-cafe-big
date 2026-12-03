/**
 * Rotas públicas da revista (sem login).
 */
import * as Response from "./http/response.js";
import { withErrors, HttpError } from "./http/http-error.js";
import { D1EditorialRepository } from "./infrastructure/repositories/d1-editorial.repository.js";

const editorialRepo = (context) =>
  new D1EditorialRepository({ db: context.env.DB, mediaBaseUrl: context.env.MEDIA_BASE_URL });

// a revista muda uma vez por semana: 5 minutos de cache é seguro
const PUBLIC_CACHE = { "Cache-Control": "public, max-age=300" };
const SLUG_RE = /^[a-z0-9-]{1,120}$/;

export const editorialRoutes = [
  {
    method: "GET",
    path: "/api/editions/latest",
    handler: withErrors(async (request, context) => {
      const data = await editorialRepo(context).latestEdition();
      if (!data) throw new HttpError(404, "EDITION_NOT_FOUND", "Nenhuma edição publicada");
      return Response.ok(data, PUBLIC_CACHE);
    }),
  },

  {
    method: "GET",
    path: "/api/questions/:slug",
    handler: withErrors(async (request, context, params) => {
      const slug = String(params.slug || "");
      if (!SLUG_RE.test(slug)) throw new HttpError(400, "INVALID_SLUG", "Slug inválido");
      const question = await editorialRepo(context).findPublishedQuestion(slug);
      if (!question) throw new HttpError(404, "QUESTION_NOT_FOUND", "Pergunta não encontrada");
      return Response.ok({ question }, PUBLIC_CACHE);
    }),
  },
];
