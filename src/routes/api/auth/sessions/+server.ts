import { apiError, requireUser } from '#lib/server/api.js';
import { listDeviceSessions } from '#lib/server/auth/session.js';
import type { RequestHandler } from './$types';

// Lista de aparelhos: as sessões abertas da pessoa (navegador, sistema, entrada e último uso)
export const GET: RequestHandler = async ({ locals }) => {
	const user = await requireUser(locals);
	if (user instanceof Response) return user;
	// O hooks.server.ts preenche os dois juntos: com usuário, sempre há sessão
	if (!locals.session) return apiError(401, 'UNAUTHORIZED');

	return Response.json({ sessions: await listDeviceSessions(user.id, locals.session.id) });
};
