import { HttpError } from "../../http/http-error.js";

const EMPTY_DOC = JSON.stringify({ type: "doc", content: [] });

function toDto(row) {
  return {
    id: row.id,
    title: row.title,
    docType: row.doc_type,
    content: JSON.parse(row.content_json),
    settings: JSON.parse(row.settings_json),
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Traduz erros de constraint do D1 para respostas legíveis. */
function mapDbError(error) {
  const msg = String(error?.message ?? error);
  if (msg.includes("excerpt_id nao pertence")) {
    return new HttpError(422, "CITATION_EXCERPT_MISMATCH", "Um trecho citado não pertence à obra da citação");
  }
  if (msg.includes("FOREIGN KEY constraint failed")) {
    return new HttpError(
      422, "CITATION_REFERENCE_INVALID",
      "Há citação de obra que não está no projeto (ou trecho inexistente)"
    );
  }
  if (msg.includes("CHECK constraint failed")) {
    return new HttpError(422, "CITATION_INVALID", "Há citação que viola as regras de citação");
  }
  return error;
}

export class D1ProjectRepository {
  constructor({ db }) {
    if (!db) throw new Error("D1ProjectRepository requires a D1 binding");
    this.db = db;
  }

  async create({ ownerId, title, docType }) {
    const id = crypto.randomUUID();
    const now = Date.now();
    await this.db
      .prepare(
        `INSERT INTO projects (id, owner_id, title, doc_type, content_json, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)`
      )
      .bind(id, ownerId, title, docType, EMPTY_DOC, now)
      .run();
    return this.findById(id, ownerId);
  }

  async list(ownerId, limit = 100) {
    const { results } = await this.db
      .prepare(
        `SELECT id, title, doc_type, version, updated_at
           FROM projects
          WHERE owner_id = ?1 AND deleted_at IS NULL
          ORDER BY updated_at DESC
          LIMIT ?2`
      )
      .bind(ownerId, limit)
      .all();
    return results.map(r => ({
      id: r.id, title: r.title, docType: r.doc_type, version: r.version, updatedAt: r.updated_at,
    }));
  }

  async findById(id, ownerId) {
    const row = await this.db
      .prepare(`SELECT * FROM projects WHERE id = ?1 AND owner_id = ?2 AND deleted_at IS NULL`)
      .bind(id, ownerId)
      .first();
    return row ? toDto(row) : null;
  }

  /**
   * Salvamento em lote: UPDATE otimista + snapshot + reconstrução do índice de citações,
   * tudo numa única db.batch (transação). Cada passo confere save_id, então se o UPDATE
   * não casar (versão velha), os demais viram no-op.
   * O índice de citações entra num único INSERT ... json_each: o lote tem sempre
   * no máximo 4 statements, não importa quantas citações o TCC tenha.
   */
  async save({ projectId, ownerId, expectedVersion, contentJson, title, settings, snapshot, label, citations }) {
    const db = this.db;
    const now = Date.now();
    const saveId = crypto.randomUUID();

    const statements = [
      db.prepare(
        `UPDATE projects
            SET content_json  = ?1,
                version       = version + 1,
                save_id       = ?2,
                updated_at    = ?3,
                title         = coalesce(?4, title),
                settings_json = coalesce(?5, settings_json)
          WHERE id = ?6 AND owner_id = ?7 AND version = ?8 AND deleted_at IS NULL`
      ).bind(
        contentJson, saveId, now,
        title ?? null,
        settings ? JSON.stringify(settings) : null,
        projectId, ownerId, expectedVersion
      ),
    ];

    if (snapshot) {
      statements.push(
        db.prepare(
          `INSERT INTO project_versions (id, project_id, version, content_json, label, created_at)
           SELECT ?1, id, version, content_json, ?2, ?3
             FROM projects WHERE id = ?4 AND save_id = ?5`
        ).bind(crypto.randomUUID(), label ?? null, now, projectId, saveId)
      );
    }

    statements.push(
      db.prepare(
        `DELETE FROM citations
          WHERE project_id = ?1
            AND EXISTS (SELECT 1 FROM projects WHERE id = ?1 AND save_id = ?2)`
      ).bind(projectId, saveId)
    );

    if (citations.length > 0) {
      statements.push(
        db.prepare(
          `INSERT INTO citations
             (id, project_id, work_id, node_id, kind, locator, locator_label, apud_work_id, excerpt_id)
           SELECT json_extract(value, '$.id'),
                  ?1,
                  json_extract(value, '$.workId'),
                  json_extract(value, '$.nodeId'),
                  json_extract(value, '$.kind'),
                  json_extract(value, '$.locator'),
                  json_extract(value, '$.locatorLabel'),
                  json_extract(value, '$.apudWorkId'),
                  json_extract(value, '$.excerptId')
             FROM json_each(?2)
            WHERE EXISTS (SELECT 1 FROM projects WHERE id = ?1 AND save_id = ?3)`
        ).bind(projectId, JSON.stringify(citations), saveId)
      );
    }

    let results;
    try {
      results = await db.batch(statements);
    } catch (error) {
      throw mapDbError(error); // batch é atômico: nada foi gravado
    }

    if (results[0].meta.changes === 0) {
      const current = await db
        .prepare(`SELECT version FROM projects WHERE id = ?1 AND owner_id = ?2 AND deleted_at IS NULL`)
        .bind(projectId, ownerId)
        .first();

      if (!current) throw new HttpError(404, "PROJECT_NOT_FOUND", "Projeto não encontrado");
      throw new HttpError(
        409, "VERSION_CONFLICT",
        "O projeto foi alterado em outro dispositivo",
        { currentVersion: current.version }
      );
    }

    return { version: expectedVersion + 1, updatedAt: now, citationCount: citations.length };
  }
}

export default D1ProjectRepository;