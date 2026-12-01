import { HttpError } from "../../http/http-error.js";

function toDto(row) {
  return {
    id: row.id,
    csl: JSON.parse(row.csl_json),
    type: row.type,
    title: row.title,
    firstAuthor: row.first_author,
    year: row.year,
    doi: row.doi,
    verified: row.verified === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapDbError(error) {
  const msg = String(error?.message ?? error);
  if (msg.includes("UNIQUE constraint failed")) {
    return new HttpError(409, "WORK_DUPLICATE_DOI", "Você já tem uma obra com este DOI");
  }
  if (msg.includes("FOREIGN KEY constraint failed")) {
    return new HttpError(409, "WORK_IN_USE", "Obra citada em um projeto ou usada em uma resenha");
  }
  if (msg.includes("CHECK constraint failed")) {
    return new HttpError(422, "WORK_INVALID", "Metadados inválidos (type e title são obrigatórios)");
  }
  return error;
}

export class D1WorkRepository {
  constructor({ db }) {
    if (!db) throw new Error("D1WorkRepository requires a D1 binding");
    this.db = db;
  }

  async create({ ownerId, csl }) {
    const id = crypto.randomUUID();
    const now = Date.now();
    try {
      await this.db
        .prepare(
          `INSERT INTO works (id, owner_id, csl_json, created_at, updated_at)
           VALUES (?1, ?2, ?3, ?4, ?4)`
        )
        .bind(id, ownerId, JSON.stringify(csl), now)
        .run();
    } catch (error) {
      throw mapDbError(error);
    }
    return this.findById(id, ownerId);
  }

  async findById(id, ownerId) {
    const row = await this.db
      .prepare(`SELECT * FROM works WHERE id = ?1 AND owner_id = ?2`)
      .bind(id, ownerId)
      .first();
    return row ? toDto(row) : null;
  }

  async findByDoi(ownerId, doi) {
    const row = await this.db
      .prepare(`SELECT * FROM works WHERE owner_id = ?1 AND doi = lower(?2)`)
      .bind(ownerId, doi)
      .first();
    return row ? toDto(row) : null;
  }

  async list(ownerId, limit = 200) {
    const { results } = await this.db
      .prepare(
        `SELECT * FROM works WHERE owner_id = ?1
          ORDER BY first_author, year LIMIT ?2`
      )
      .bind(ownerId, limit)
      .all();
    return results.map(toDto);
  }

  /** csl e verified são opcionais: o que vier null permanece como está. */
  async update({ id, ownerId, csl, verified }) {
    try {
      const result = await this.db
        .prepare(
          `UPDATE works
              SET csl_json   = coalesce(?1, csl_json),
                  verified   = coalesce(?2, verified),
                  updated_at = ?3
            WHERE id = ?4 AND owner_id = ?5`
        )
        .bind(
          csl ? JSON.stringify(csl) : null,
          verified === undefined ? null : verified ? 1 : 0,
          Date.now(), id, ownerId
        )
        .run();
      if (result.meta.changes === 0) {
        throw new HttpError(404, "WORK_NOT_FOUND", "Obra não encontrada");
      }
    } catch (error) {
      throw error instanceof HttpError ? error : mapDbError(error);
    }
    return this.findById(id, ownerId);
  }

  async remove(id, ownerId) {
    try {
      const result = await this.db
        .prepare(`DELETE FROM works WHERE id = ?1 AND owner_id = ?2`)
        .bind(id, ownerId)
        .run();
      if (result.meta.changes === 0) {
        throw new HttpError(404, "WORK_NOT_FOUND", "Obra não encontrada");
      }
    } catch (error) {
      throw error instanceof HttpError ? error : mapDbError(error);
    }
  }
}

export default D1WorkRepository;