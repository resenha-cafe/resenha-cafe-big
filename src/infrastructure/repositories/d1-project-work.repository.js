import { HttpError } from "../../http/http-error.js";
import { baseCiteKey, uniqueCiteKey } from "../../domain/cite-key.js";

const SELECT_LINKED = `
  SELECT pw.work_id, pw.cite_key, pw.in_references, pw.added_at,
         w.csl_json, w.type, w.title, w.first_author, w.year, w.doi, w.verified
    FROM project_works pw JOIN works w ON w.id = pw.work_id`;

function toDto(row) {
  return {
    workId: row.work_id,
    citeKey: row.cite_key,
    inReferences: row.in_references === 1,
    addedAt: row.added_at,
    csl: JSON.parse(row.csl_json),
    type: row.type,
    title: row.title,
    firstAuthor: row.first_author,
    year: row.year,
    doi: row.doi,
    verified: row.verified === 1,
  };
}

export class D1ProjectWorkRepository {
  constructor({ db }) {
    if (!db) throw new Error("D1ProjectWorkRepository requires a D1 binding");
    this.db = db;
  }

  async #assertProjectOwned(projectId, ownerId) {
    const row = await this.db
      .prepare(`SELECT 1 AS ok FROM projects WHERE id = ?1 AND owner_id = ?2 AND deleted_at IS NULL`)
      .bind(projectId, ownerId)
      .first();
    if (!row) throw new HttpError(404, "PROJECT_NOT_FOUND", "Projeto não encontrado");
  }

  async #find(projectId, workId) {
    const row = await this.db
      .prepare(`${SELECT_LINKED} WHERE pw.project_id = ?1 AND pw.work_id = ?2`)
      .bind(projectId, workId)
      .first();
    return row ? toDto(row) : null;
  }

  async list(projectId, ownerId) {
    await this.#assertProjectOwned(projectId, ownerId);
    const { results } = await this.db
      .prepare(`${SELECT_LINKED} WHERE pw.project_id = ?1 ORDER BY w.first_author, w.year`)
      .bind(projectId)
      .all();
    return results.map(toDto);
  }

  async add({ projectId, workId, ownerId, inReferences }) {
    await this.#assertProjectOwned(projectId, ownerId);

    const work = await this.db
      .prepare(`SELECT title, first_author, year FROM works WHERE id = ?1 AND owner_id = ?2`)
      .bind(workId, ownerId)
      .first();
    if (!work) throw new HttpError(404, "WORK_NOT_FOUND", "Obra não encontrada");

    const existing = await this.#find(projectId, workId);
    if (existing) return { projectWork: existing, created: false };

    const base = baseCiteKey({
      firstAuthor: work.first_author,
      year: work.year,
      title: work.title,
    });

    // até 3 tentativas: duas adições simultâneas podem disputar a mesma chave
    for (let attempt = 0; attempt < 3; attempt++) {
      const { results } = await this.db
        .prepare(`SELECT cite_key FROM project_works WHERE project_id = ?1 AND cite_key LIKE ?2`)
        .bind(projectId, `${base}%`)
        .all();
      const citeKey = uniqueCiteKey(base, new Set(results.map((r) => r.cite_key)));

      try {
        const result = await this.db
          .prepare(
            `INSERT INTO project_works (project_id, work_id, cite_key, in_references, added_at)
             SELECT ?1, ?2, ?3, ?4, ?5
              WHERE EXISTS (SELECT 1 FROM projects WHERE id = ?1 AND owner_id = ?6 AND deleted_at IS NULL)
                AND EXISTS (SELECT 1 FROM works    WHERE id = ?2 AND owner_id = ?6)`
          )
          .bind(projectId, workId, citeKey, inReferences ? 1 : 0, Date.now(), ownerId)
          .run();

        if (result.meta.changes === 0) {
          throw new HttpError(404, "PROJECT_OR_WORK_NOT_FOUND", "Projeto ou obra não encontrado");
        }
        return { projectWork: await this.#find(projectId, workId), created: true };
      } catch (error) {
        if (error instanceof HttpError) throw error;
        const msg = String(error?.message ?? error);
        if (msg.includes("UNIQUE constraint failed") && msg.includes("cite_key")) continue;
        if (msg.includes("UNIQUE constraint failed")) {
          const winner = await this.#find(projectId, workId);
          if (winner) return { projectWork: winner, created: false };
        }
        throw error;
      }
    }

    throw new HttpError(409, "CITE_KEY_CONFLICT", "Não foi possível gerar a chave de citação, tente de novo");
  }

  async remove({ projectId, workId, ownerId }) {
    try {
      const result = await this.db
        .prepare(
          `DELETE FROM project_works
            WHERE project_id = ?1 AND work_id = ?2
              AND EXISTS (SELECT 1 FROM projects WHERE id = ?1 AND owner_id = ?3 AND deleted_at IS NULL)`
        )
        .bind(projectId, workId, ownerId)
        .run();
      if (result.meta.changes === 0) {
        throw new HttpError(404, "PROJECT_WORK_NOT_FOUND", "Obra não está neste projeto");
      }
    } catch (error) {
      if (error instanceof HttpError) throw error;
      if (String(error?.message ?? error).includes("FOREIGN KEY constraint failed")) {
        throw new HttpError(
          409, "WORK_CITED_IN_TEXT",
          "Obra citada no texto (ou usada como obra original de um apud): remova as citações antes"
        );
      }
      throw error;
    }
  }
}

export default D1ProjectWorkRepository;