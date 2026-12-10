/**
 * ============================================================
 * Resenha & Café
 * Search Worker V4
 * ------------------------------------------------------------
 * Routes — Definição de Rotas (objetos, não classes)
 * ============================================================
 */

import { RequestValidator, ValidationError } from "./http/request-validator.js";
import * as Response from "./http/response.js";
import { withErrors, HttpError } from "./http/http-error.js";
import { authenticate } from "./http/auth.js";
import { D1ProjectRepository } from "./infrastructure/repositories/d1-project.repository.js";
import { SaveProjectUseCase } from "./application/use-cases/save-project.use-case.js";
import { D1WorkRepository } from "./infrastructure/repositories/d1-work.repository.js";
import { ImportWorkUseCase } from "./application/use-cases/import-work.use-case.js";
import { D1ProjectWorkRepository } from "./infrastructure/repositories/d1-project-work.repository.js";
import { editorialRoutes } from "./editorial-routes.js";
import { readingRoutes } from "./reading-routes.js";

const projectRepo = (context) => new D1ProjectRepository({ db: context.env.DB });
const workRepo = (context) => new D1WorkRepository({ db: context.env.DB });
const projectWorkRepo = (context) => new D1ProjectWorkRepository({ db: context.env.DB });

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, "INVALID_JSON", "Corpo da requisição não é um JSON válido");
  }
}
// ============================================================
// ROTAS
// ============================================================

export const routes = [
  {
    method: "GET",
    path: "/search",
    async handler(request, context) {
      const url = new URL(request.url);
      const params = url.searchParams;

      const data = RequestValidator.validateSearch(params);
      const { query, limit, yearStart, yearEnd, language, openAccess } = data;

      const useCase = context.get("searchArticles");
      const result = await useCase.execute({
        query,
        limit,
        yearStart,
        yearEnd,
        language,
        openAccess,
      });

      return Response.ok({
        query,
        results: result.results.map(article =>
          typeof article?.toPlainObject === "function"
            ? article.toPlainObject()
            : article
        ),
        total: result.total || result.results?.length || 0,
        metrics: result.metrics,
        duration: result.duration,
      });
    },
  },

  {
  method: "GET",
  path: "/env-check",
  async handler(request, context) {
    return Response.ok({
      hasOpenAlexKey: Boolean(context.env?.OPENALEX_API_KEY),
      hasSemanticKey: Boolean(context.env?.SEMANTIC_SCHOLAR_API_KEY),
      hasCoreKey: Boolean(context.env?.CORE_API_KEY),
      hasCrossrefEmail: Boolean(context.env?.CROSSREF_EMAIL),
    });
  },
},

  {
    method: "GET",
    path: "/article",
    async handler(request, context) {
      const url = new URL(request.url);
      const doi = url.searchParams.get("doi");

      const validatedDoi = RequestValidator.validateDoi(doi);
      const useCase = context.get("getArticle");
      const result = await useCase.execute(validatedDoi, { useCache: false });
      const article = result?.article ?? null;

      if (!article) {
        return Response.notFound(`Article with DOI "" not found`);
      }


      return Response.ok({
        article:
          typeof article?.toPlainObject === "function"
            ? article.toPlainObject()
            : article,
      });
    },
  },

  {
    method: "GET",
    path: "/review",
    async handler(request, context) {
      const url = new URL(request.url);
      const doi = url.searchParams.get("doi");

      try {
        const validatedDoi = RequestValidator.validateDoi(doi);
        const useCase = context.get("reviewArticle");
        
        const result = await useCase.execute(validatedDoi);
        return Response.ok({ review: result });

      } catch (error) {
        // Se o artigo não foi encontrado, retorna 404
        if (error.code === "ARTICLE_NOT_FOUND") {
          return Response.notFound(error.message);
        }
        // Se a IA falhar ou der erro interno, retorna 500
        return Response.internalError(error.message);
      }
    },
  },

  {
    method: "GET",
    path: "/health",
    async handler(request, context) {
      return Response.ok({
        status: "healthy",
        version: context.config.version,
        timestamp: new Date().toISOString(),
        requestId: context.requestId,
      });
    },
  },

  {
    method: "GET",
    path: "/metrics",
    async handler(request, context) {
      const metrics = context.get("metrics");
      return Response.ok({
        metrics: metrics.getMetrics(),
        requestId: context.requestId,
      });
    },
  },

  {
    method: "GET",
    path: "/cache",
    async handler(request, context) {
      const url = new URL(request.url);
      const action = url.searchParams.get("action");
      const cache = context.get("cache");

      if (action === "clear" && context.isDevelopment()) {
        await cache.clear();
        return Response.ok({ message: "Cache cleared", requestId: context.requestId });
      }

      return Response.ok({
        enabled: context.config.cache?.enabled ?? true,
        stats: await cache.getStats?.() || {},
        requestId: context.requestId,
      });
    },
  },

    {
    method: "GET",
    path: "/api/projects",
    handler: withErrors(async (request, context) => {
      const user = await authenticate(request, context.env);
      const projects = await projectRepo(context).list(user.id);
      return Response.ok({ projects });
    }),
  },

  {
    method: "POST",
    path: "/api/projects",
    handler: withErrors(async (request, context) => {
      const user = await authenticate(request, context.env);
      const data = RequestValidator.validateProjectCreate(await readJson(request));
      const project = await projectRepo(context).create({ ownerId: user.id, ...data });
      return Response.created({ project });
    }),
  },

  {
    method: "GET",
    path: "/api/projects/:id",
    handler: withErrors(async (request, context, params) => {
      const user = await authenticate(request, context.env);
      const id = RequestValidator.validateId(params.id);
      const project = await projectRepo(context).findById(id, user.id);
      if (!project) throw new HttpError(404, "PROJECT_NOT_FOUND", "Projeto não encontrado");
      return Response.ok({ project });
    }),
  },

  {
    method: "PUT",
    path: "/api/projects/:id",
    handler: withErrors(async (request, context, params) => {
      const user = await authenticate(request, context.env);
      const id = RequestValidator.validateId(params.id);
      const body = await readJson(request);

      const useCase = new SaveProjectUseCase({ projectRepository: projectRepo(context) });
      const result = await useCase.execute({ ownerId: user.id, projectId: id, body });
      return Response.ok(result);
    }),
  },

  {
    method: "GET",
    path: "/api/works",
    handler: withErrors(async (request, context) => {
      const user = await authenticate(request, context.env);
      const works = await workRepo(context).list(user.id);
      return Response.ok({ works });
    }),
  },

  {
    method: "POST",
    path: "/api/works",
    handler: withErrors(async (request, context) => {
      const user = await authenticate(request, context.env);
      const data = RequestValidator.validateWorkCreate(await readJson(request));
      const repo = workRepo(context);

      if (data.csl) {
        const work = await repo.create({ ownerId: user.id, csl: data.csl });
        return Response.created({ work, created: true });
      }

      const useCase = new ImportWorkUseCase({
        workRepository: repo,
        getArticle: context.get("getArticle"),
      });
      const { work, created } = await useCase.execute({ ownerId: user.id, doi: data.doi });
      return created ? Response.created({ work, created }) : Response.ok({ work, created });
    }),
  },

  {
    method: "GET",
    path: "/api/works/:id",
    handler: withErrors(async (request, context, params) => {
      const user = await authenticate(request, context.env);
      const id = RequestValidator.validateId(params.id);
      const work = await workRepo(context).findById(id, user.id);
      if (!work) throw new HttpError(404, "WORK_NOT_FOUND", "Obra não encontrada");
      return Response.ok({ work });
    }),
  },

  {
    method: "PUT",
    path: "/api/works/:id",
    handler: withErrors(async (request, context, params) => {
      const user = await authenticate(request, context.env);
      const id = RequestValidator.validateId(params.id);
      const data = RequestValidator.validateWorkUpdate(await readJson(request));
      const work = await workRepo(context).update({ id, ownerId: user.id, ...data });
      return Response.ok({ work });
    }),
  },

  {
    method: "DELETE",
    path: "/api/works/:id",
    handler: withErrors(async (request, context, params) => {
      const user = await authenticate(request, context.env);
      const id = RequestValidator.validateId(params.id);
      await workRepo(context).remove(id, user.id);
      return Response.ok({ deleted: true });
    }),
  },
  {
    method: "GET",
    path: "/api/projects/:id/works",
    handler: withErrors(async (request, context, params) => {
      const user = await authenticate(request, context.env);
      const projectId = RequestValidator.validateId(params.id);
      const works = await projectWorkRepo(context).list(projectId, user.id);
      return Response.ok({ works });
    }),
  },

  {
    method: "POST",
    path: "/api/projects/:id/works",
    handler: withErrors(async (request, context, params) => {
      const user = await authenticate(request, context.env);
      const projectId = RequestValidator.validateId(params.id);
      const { workId, inReferences } = RequestValidator.validateProjectWorkAdd(await readJson(request));

      const { projectWork, created } = await projectWorkRepo(context).add({
        projectId, workId, ownerId: user.id, inReferences,
      });
      return created
        ? Response.created({ work: projectWork, created })
        : Response.ok({ work: projectWork, created });
    }),
  },

  {
    method: "DELETE",
    path: "/api/projects/:id/works/:workId",
    handler: withErrors(async (request, context, params) => {
      const user = await authenticate(request, context.env);
      const projectId = RequestValidator.validateId(params.id);
      const workId = RequestValidator.validateId(params.workId);
      await projectWorkRepo(context).remove({ projectId, workId, ownerId: user.id });
      return Response.ok({ deleted: true });
    }),
  },

  {
    method: "OPTIONS",
    path: "*",
    async handler() {
      return Response.preflight();
    },
  },
];

// ============================================================
// ROUTER
// ============================================================

function matchPath(pattern, pathname) {
  if (pattern === "*") return {};
  if (!pattern.includes(":")) return pattern === pathname ? {} : null;

  const p = pattern.split("/");
  const a = pathname.split("/");
  if (p.length !== a.length) return null;

  const params = {};
  try {
    for (let i = 0; i < p.length; i++) {
      if (p[i].startsWith(":")) {
        if (!a[i]) return null;
        params[p[i].slice(1)] = decodeURIComponent(a[i]);
      } else if (p[i] !== a[i]) {
        return null;
      }
    }
  } catch {
    return null;
  }
  return params;
}

export async function routeRequest(request, context) {
  const url = new URL(request.url);
  const method = request.method;
  const pathname = url.pathname;

  for (const route of routes) {
    const params = matchPath(route.path, pathname);
    const matchesMethod = route.method === "*" || route.method === method;

    if (params && matchesMethod) {
      return await route.handler(request, context, params);
    }
  }

  return Response.notFound(`Route "${pathname}" not found`);
}

// rotas públicas da revista
routes.push(...editorialRoutes);
routes.push(...readingRoutes);

export default {
  routeRequest,
  routes,
};
