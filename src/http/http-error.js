import { ValidationError } from "./request-validator.js";
import * as Response from "./response.js";

export class HttpError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

/** Envolve um handler: converte erros conhecidos em resposta, relança o resto. */
export function withErrors(handler) {
  return async (request, context, params) => {
    try {
      return await handler(request, context, params);
    } catch (error) {
      if (error instanceof HttpError) {
        return Response.json(
          { success: false, error: error.message, code: error.code, ...error.extra },
          error.status
        );
      }
      if (error instanceof ValidationError) {
        return Response.validationError(error.message, error.errors);
      }
      throw error;
    }
  };
}