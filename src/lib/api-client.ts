// Chamadas à API a partir do navegador.
import type { ApiErrorBody, ApiErrorCode, FieldErrors } from './api.js';

/** Além dos códigos da API, dois que só o navegador conhece */
export type ClientErrorCode = ApiErrorCode | 'NETWORK_ERROR' | 'SERVER_ERROR';

export type ClientError = {
	code: ClientErrorCode;
	fields?: FieldErrors;
};

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ClientError };

function isApiErrorBody(value: unknown): value is ApiErrorBody {
	return (
		typeof value === 'object' &&
		value !== null &&
		typeof (value as { error?: unknown }).error === 'string'
	);
}

/**
 * Faz a requisição e devolve os dados ou o erro, sem lançar exceção.
 * `fetchFn`: dentro de uma função `load`, passar o `fetch` que o SvelteKit entrega.
 */
export async function apiRequest<T = undefined>(
	url: string,
	method: 'GET' | 'POST' | 'PUT' | 'DELETE',
	body?: unknown,
	fetchFn: typeof fetch = fetch
): Promise<ApiResult<T>> {
	let response: Response;
	try {
		response = await fetchFn(url, {
			method,
			headers: body === undefined ? undefined : { 'content-type': 'application/json' },
			body: body === undefined ? undefined : JSON.stringify(body)
		});
	} catch {
		// Sem internet, servidor fora do ar...
		return { ok: false, error: { code: 'NETWORK_ERROR' } };
	}

	// Respostas sem corpo (204) viram `undefined`
	const data: unknown = await response.json().catch(() => undefined);
	if (response.ok) return { ok: true, data: data as T };
	if (isApiErrorBody(data)) return { ok: false, error: { code: data.error, fields: data.fields } };
	return { ok: false, error: { code: 'SERVER_ERROR' } };
}
