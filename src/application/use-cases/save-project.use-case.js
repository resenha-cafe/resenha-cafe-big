import { RequestValidator, ValidationError } from "../../http/request-validator.js";
import { HttpError } from "../../http/http-error.js";
import { extractCitations } from "../../domain/citation-extractor.js";

// Linha do D1 tem limite de 2 MB; deixo folga para os outros campos.
const MAX_CONTENT_BYTES = 1_500_000;

export class SaveProjectUseCase {
  constructor({ projectRepository } = {}) {
    if (!projectRepository) throw new Error("SaveProjectUseCase requires projectRepository");
    this.projectRepository = projectRepository;
  }

  async execute({ ownerId, projectId, body }) {
    const data = RequestValidator.validateProjectSave(body);

    const contentJson = JSON.stringify(data.content);
    if (new TextEncoder().encode(contentJson).byteLength > MAX_CONTENT_BYTES) {
      throw new HttpError(413, "CONTENT_TOO_LARGE", "Documento grande demais para salvar");
    }

    const { citations, errors } = extractCitations(data.content);
    if (errors.length > 0) {
      throw new ValidationError("Invalid citations", errors.slice(0, 20));
    }

    return this.projectRepository.save({
      projectId,
      ownerId,
      expectedVersion: data.version,
      contentJson,
      title: data.title,
      settings: data.settings,
      snapshot: data.snapshot,
      label: data.label,
      citations,
    });
  }
}

export default SaveProjectUseCase;