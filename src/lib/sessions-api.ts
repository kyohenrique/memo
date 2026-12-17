// Chamadas à API da lista de aparelhos a partir do navegador.
// As datas chegam como texto (ISO 8601) e viram Date aqui.
import { resolve } from '$app/paths';
import { apiRequest, type ApiResult } from './api-client.js';
import type { DeviceSession } from './auth.js';

type DeviceSessionJson = Omit<DeviceSession, 'createdAt' | 'lastUsedAt'> & {
	createdAt: string;
	lastUsedAt: string;
};

export async function fetchDeviceSessions(): Promise<ApiResult<DeviceSession[]>> {
	const result = await apiRequest<{ sessions: DeviceSessionJson[] }>(
		resolve('/api/auth/sessions'),
		'GET'
	);
	if (!result.ok) return result;
	return {
		ok: true,
		data: result.data.sessions.map((session) => ({
			...session,
			createdAt: new Date(session.createdAt),
			lastUsedAt: new Date(session.lastUsedAt)
		}))
	};
}

/** Encerra um aparelho da lista (nunca este navegador) */
export function endDeviceSession(id: string): Promise<ApiResult<undefined>> {
	return apiRequest(resolve('/api/auth/sessions/[id]', { id }), 'DELETE');
}

/** Encerra todos os outros aparelhos; devolve quantos foram */
export function endOtherSessions(): Promise<ApiResult<{ ended: number }>> {
	return apiRequest(resolve('/api/auth/sessions/others'), 'DELETE');
}
