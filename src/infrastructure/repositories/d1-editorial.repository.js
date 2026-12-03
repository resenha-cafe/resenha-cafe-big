/**
 * Leitura pública da revista: só conteúdo publicado.
 * Nunca expõe ai_draft_json, reviewed_by nem rascunhos.
 */
export class D1EditorialRepository {
  constructor({ db, mediaBaseUrl = null }) {
    this.db = db;
    this.mediaBaseUrl = mediaBaseUrl ? mediaBaseUrl.replace(/\/+$/, "") : null;
  }

  #image(row) {
    if (!row.image_key) return null;
    return {
      key: row.image_key,
      url: this.mediaBaseUrl ? `${this.mediaBaseUrl}/${row.image_key}` : null,
      alt: row.image_alt,
      credit: row.image_credit,
    };
  }

  #topic(row) {
    return row.topic_slug ? { slug: row.topic_slug, name: row.topic_name } : null;
  }

  #card(row) {
    return {
      slug: row.slug,
      title: row.title,
      dek: row.dek,
      topic: this.#topic(row),
      image: this.#image(row),
      publishedAt: row.published_at,
    };
  }

  /** Última edição publicada: capa + demais perguntas (subposts) em ordem. */
  async latestEdition() {
    const edition = await this.db
      .prepare(
        `SELECT id, number, week, published_at, cover_question_id
           FROM editions
          WHERE status = 'published'
          ORDER BY number DESC
          LIMIT 1`
      )
      .first();
    if (!edition) return null;

    const { results } = await this.db
      .prepare(
        `SELECT q.id, q.slug, q.title, q.dek, q.image_key, q.image_alt, q.image_credit,
                q.published_at, t.slug AS topic_slug, t.name AS topic_name
           FROM questions q
           LEFT JOIN topics t ON t.id = q.topic_id
          WHERE q.edition_id = ?1 AND q.status = 'published'
          ORDER BY q.position IS NULL, q.position, q.published_at`
      )
      .bind(edition.id)
      .all();

    const coverRow = results.find((r) => r.id === edition.cover_question_id);
    return {
      edition: { number: edition.number, week: edition.week, publishedAt: edition.published_at },
      cover: coverRow ? this.#card(coverRow) : null,
      stories: results.filter((r) => r !== coverRow).map((r) => this.#card(r)),
    };
  }

  /** Uma pergunta publicada, com a resenha (Tiptap) e as evidências em ordem. */
  async findPublishedQuestion(slug) {
    const [questionRes, sourcesRes] = await this.db.batch([
      this.db
        .prepare(
          `SELECT q.slug, q.title, q.dek, q.content_json, q.image_key, q.image_alt, q.image_credit,
                  q.published_at, t.slug AS topic_slug, t.name AS topic_name,
                  e.number AS edition_number, e.week AS edition_week
             FROM questions q
             LEFT JOIN topics t ON t.id = q.topic_id
             LEFT JOIN editions e ON e.id = q.edition_id AND e.status = 'published'
            WHERE q.slug = ?1 AND q.status = 'published'`
        )
        .bind(slug),
      this.db
        .prepare(
          `SELECT qs.position, w.id AS work_id, w.csl_json, w.title, w.first_author, w.year, w.doi
             FROM question_sources qs
             JOIN works w ON w.id = qs.work_id
            WHERE qs.question_id = (SELECT id FROM questions WHERE slug = ?1 AND status = 'published')
            ORDER BY qs.position`
        )
        .bind(slug),
    ]);

    const row = questionRes.results[0];
    if (!row) return null;

    return {
      ...this.#card(row),
      edition: row.edition_number ? { number: row.edition_number, week: row.edition_week } : null,
      content: JSON.parse(row.content_json),
      sources: sourcesRes.results.map((s) => ({
        position: s.position,
        workId: s.work_id, // usado pelo botão "usar no meu TCC"
        title: s.title,
        firstAuthor: s.first_author,
        year: s.year,
        doi: s.doi,
        csl: JSON.parse(s.csl_json), // para o frontend montar a referência ABNT
      })),
    };
  }
}
