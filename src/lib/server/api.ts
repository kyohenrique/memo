// Ajudantes para as rotas da API (+server.ts).
import type { ApiErrorBody, ApiErrorCode, FieldErrors } from '#lib/api.js';
import type { AuthUser } from '#lib/auth.js';
import { RATE_LIMITS, consumeRateLimit } from '#lib/server/rate-limit.js';

/** Resposta de erro: só o código (e, se houver, os campos com problema). O navegador traduz. */
export function apiError(
	status: number,
	code: ApiErrorCode,
	options: { fields?: FieldErrors; headers?: HeadersInit } = {}
): Response {
	const body: ApiErrorBody = options.fields
		? { error: code, fields: options.fields }
		: { error: code };
	return Response.json(body, { status, headers: options.headers });
}

/** 429: o cabeçalho Retry-After diz em quantos segundos dá para tentar de novo */
export function rateLimitedResponse(retryAfterSeconds: number): Response {
	return apiError(429, 'RATE_LIMITED', { headers: { 'retry-after': String(retryAfterSeconds) } });
}

/** Limites que valem por usuário, e o prefixo da chave de cada um na tabela rate_limits */
const USER_LIMITS = {
	api: { rule: RATE_LIMITS.api, prefix: 'api' },
	saveNote: { rule: RATE_LIMITS.saveNote, prefix: 'save' },
	confirmPassword: { rule: RATE_LIMITS.confirmPassword, prefix: 'confirm-password' }
};

/**
 * Começo de toda rota que exige login: confere a sessão (o hooks.server.ts já a validou)
 * e conta a requisição no limite da pessoa. Devolve o usuário ou a resposta de erro pronta.
 *
 * Uso: `const user = await requireUser(locals); if (user instanceof Response) return user;`
 */
export async function requireUser(
	locals: App.Locals,
	limit: keyof typeof USER_LIMITS = 'api'
): Promise<AuthUser | Response> {
	if (!locals.user) return apiError(401, 'UNAUTHORIZED');

	const { rule, prefix } = USER_LIMITS[limit];
	const result = await consumeRateLimit(`${prefix}:${locals.user.id}`, rule);
	if (!result.allowed) return rateLimitedResponse(result.retryAfterSeconds);

	return locals.user;
}

/** Lê o corpo como JSON. Devolve `undefined` se não for JSON. */
export async function readJson(request: Request): Promise<unknown> {
	if (!request.headers.get('content-type')?.startsWith('application/json')) return undefined;
	try {
		return (await request.json()) as unknown;
	} catch {
		return undefined;
	}
}
