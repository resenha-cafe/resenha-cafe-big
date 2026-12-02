/**
 * ============================================================
 * Resenha & Café
 * Search Worker V4
 * ------------------------------------------------------------
 * HTTP — Request Validator (com ValidationError)
 * ============================================================
 */

export class ValidationError extends Error {
  constructor(message, errors = []) {
    super(message);
    this.name = "ValidationError";
    this.errors = errors;
    this.status = 400;
  }
}

const CSL_TYPES = new Set([
  "article", "article-journal", "article-magazine", "article-newspaper",
  "book", "chapter", "thesis", "report", "paper-conference",
  "webpage", "legislation", "document", "dataset", "software",
]);

export class RequestValidator {
    static validateId(id) {
    if (typeof id !== "string" || !/^[A-Za-z0-9_-]{8,64}$/.test(id)) {
      throw new ValidationError("Invalid id");
    }
    return id;
  }

  static validateProjectCreate(body) {
    const errors = [];
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    if (!title || title.length > 200) errors.push("title must have 1-200 characters");

    const docType = body?.docType ?? "tcc";
    if (typeof docType !== "string" || !/^[a-z_]{2,30}$/.test(docType)) {
      errors.push("docType is invalid");
    }

    if (errors.length > 0) throw new ValidationError("Invalid project", errors);
    return { title, docType };
  }

  static validateProjectSave(body) {
    const errors = [];
    const data = {};

    if (!Number.isInteger(body?.version) || body.version < 1) {
      errors.push("version must be a positive integer");
    } else {
      data.version = body.version;
    }

    const content = body?.content;
    if (!content || typeof content !== "object" || Array.isArray(content) || content.type !== "doc") {
      errors.push('content must be a Tiptap document (type "doc")');
    } else {
      data.content = content;
    }

    if (body?.title !== undefined) {
      const title = typeof body.title === "string" ? body.title.trim() : "";
      if (!title || title.length > 200) errors.push("title must have 1-200 characters");
      else data.title = title;
    }

    if (body?.settings !== undefined) {
      if (!body.settings || typeof body.settings !== "object" || Array.isArray(body.settings)) {
        errors.push("settings must be an object");
      } else {
        data.settings = body.settings;
      }
    }

    if (body?.label !== undefined) {
      const label = typeof body.label === "string" ? body.label.trim() : "";
      if (!label || label.length > 100) errors.push("label must have 1-100 characters");
      else data.label = label;
    }

    // versão rotulada sempre gera snapshot
    data.snapshot = body?.snapshot === true || data.label !== undefined;

    if (errors.length > 0) throw new ValidationError("Invalid project save", errors);
    return data;
  }
  
      static validateCsl(csl) {
    if (!csl || typeof csl !== "object" || Array.isArray(csl)) {
      throw new ValidationError("Invalid csl", ["csl must be an object"]);
    }

    const errors = [];
    const out = { ...csl };

    if (typeof out.type !== "string" || !CSL_TYPES.has(out.type)) {
      errors.push("csl.type is invalid");
    }
    if (typeof out.title !== "string" || !out.title.trim() || out.title.length > 1000) {
      errors.push("csl.title is required (max 1000 characters)");
    } else {
      out.title = out.title.trim();
    }

    if (out.author !== undefined) {
      const valid =
        Array.isArray(out.author) &&
        out.author.length <= 100 &&
        out.author.every(
          (a) => a && typeof a === "object" &&
            (typeof a.literal === "string" || typeof a.family === "string")
        );
      if (!valid) errors.push("csl.author must be a list of { family, given } or { literal }");
    }

    if (out.issued !== undefined) {
      const parts = out.issued?.["date-parts"]?.[0];
      if (!Array.isArray(parts) || !Number.isInteger(parts[0]) || parts[0] < 1000 || parts[0] > 9999) {
        errors.push('csl.issued must be { "date-parts": [[year, month?, day?]] }');
      }
    }

    if (out.DOI !== undefined) {
      if (typeof out.DOI !== "string") {
        errors.push("csl.DOI must be a string");
      } else {
        const doi = out.DOI.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, "");
        if (doi) out.DOI = doi;
        else delete out.DOI; // DOI vazio não pode entrar no índice único
      }
    }

    if (JSON.stringify(out).length > 20000) errors.push("csl is too large");

    if (errors.length > 0) throw new ValidationError("Invalid csl", errors);
    return out;
  }

  static validateWorkCreate(body) {
    const hasDoi = body?.doi !== undefined;
    const hasCsl = body?.csl !== undefined;
    if (hasDoi === hasCsl) {
      throw new ValidationError("Invalid work", ["send exactly one of: doi, csl"]);
    }
    return hasDoi
      ? { doi: RequestValidator.validateDoi(body.doi) }
      : { csl: RequestValidator.validateCsl(body.csl) };
  }

  static validateWorkUpdate(body) {
    const data = {};
    if (body?.csl !== undefined) data.csl = RequestValidator.validateCsl(body.csl);
    if (body?.verified !== undefined) {
      if (typeof body.verified !== "boolean") {
        throw new ValidationError("Invalid work", ["verified must be a boolean"]);
      }
      data.verified = body.verified;
    }
    if (Object.keys(data).length === 0) {
      throw new ValidationError("Invalid work", ["send csl and/or verified"]);
    }
    return data;
  }


  static validateSearch(params) {
    const errors = [];
    const data = {};

    // Query (trim antes de validar)
    const rawQuery = params.get("q") || params.get("query") || "";
    const query = rawQuery.trim();
    if (!query || query.length < 2) {
      errors.push("Query must be at least 2 characters");
    }
    data.query = query;

    // Limit
    const limitRaw = params.get("limit");
    let limit;
    if (limitRaw === null || limitRaw === "") {
      limit = 20;
    } else {
      limit = parseInt(limitRaw, 10);
      if (isNaN(limit) || limit < 1) {
        errors.push("Limit must be a positive number");
        limit = undefined;
      } else if (limit > 100) {
        errors.push("Limit must not exceed 100");
        limit = undefined;
      }
    }
    if (limit !== undefined) {
      data.limit = limit;
    }

    // Years
    const currentYear = new Date().getFullYear();
    const yearStart = parseOptionalYear(params.get("yearStart"), currentYear, errors, "yearStart");
    if (yearStart !== undefined) data.yearStart = yearStart;

    const yearEnd = parseOptionalYear(params.get("yearEnd"), currentYear, errors, "yearEnd");
    if (yearEnd !== undefined) data.yearEnd = yearEnd;

    if (yearStart !== undefined && yearEnd !== undefined && yearStart > yearEnd) {
      errors.push("yearStart must be before yearEnd");
    }

    // Language (lowercase)
    const rawLanguage = params.get("language");
    if (rawLanguage) {
      const language = rawLanguage.trim().toLowerCase();
      const validLanguages = ["pt", "en", "es", "fr", "de", "it"];
      if (!validLanguages.includes(language)) {
        errors.push(`language must be one of: ${validLanguages.join(", ")}`);
      } else {
        data.language = language;
      }
    }

    // Open Access
    data.openAccess = params.get("openAccess") === "true";

    if (errors.length > 0) {
      throw new ValidationError("Invalid search request", errors);
    }

    return data;
  }

  static validateDoi(doi) {
    if (!doi) {
      throw new ValidationError("DOI is required");
    }

    const doiRegex = /^10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+$/;
    const cleaned = doi.trim();

    if (!doiRegex.test(cleaned)) {
      throw new ValidationError("Invalid DOI format");
    }

    return cleaned;
  }

  static validateProjectWorkAdd(body) {
    const workId = RequestValidator.validateId(body?.workId);
    if (body?.inReferences !== undefined && typeof body.inReferences !== "boolean") {
      throw new ValidationError("Invalid project work", ["inReferences must be a boolean"]);
    }
    return { workId, inReferences: body?.inReferences ?? true };
  }
}

function parseOptionalYear(rawValue, currentYear, errors, fieldName) {
  if (rawValue === null || rawValue === "") {
    return undefined;
  }

  const year = parseInt(rawValue, 10);
  if (isNaN(year) || year === 0) {
    return undefined; // ausente
  }

  if (year < 1600 || year > currentYear) {
    errors.push(`${fieldName} must be a valid year (1600-${currentYear})`);
    return undefined;
  }

  return year;
}

export default RequestValidator;
