// Ajudantes para as rotas da API (+server.ts).
import type { ApiErrorBody, ApiErrorCode, FieldErrors } from '#lib/api.js';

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

/** Lê o corpo como JSON. Devolve `undefined` se não for JSON. */
export async function readJson(request: Request): Promise<unknown> {
	if (!request.headers.get('content-type')?.startsWith('application/json')) return undefined;
	try {
		return (await request.json()) as unknown;
	} catch {
		return undefined;
	}
}
