import { HttpError } from "./http-error.js";

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
}

/** Lê "Authorization: Bearer <token>" e procura o hash do token em sessions. */
export async function authenticate(request, env) {
  const match = (request.headers.get("Authorization") || "").match(/^Bearer\s+(.+)$/i);
  if (!match) throw new HttpError(401, "UNAUTHORIZED", "Autenticação necessária");

  const tokenHash = await sha256Hex(match[1].trim());
  const row = await env.DB
    .prepare(
      `SELECT u.id, u.email
         FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ?1 AND s.expires_at > ?2`
    )
    .bind(tokenHash, Date.now())
    .first();

  if (!row) throw new HttpError(401, "UNAUTHORIZED", "Sessão inválida ou expirada");
  return { id: row.id, email: row.email };
}