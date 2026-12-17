import { apiError, requireUser } from '#lib/server/api.js';
import { invalidateOtherSession } from '#lib/server/auth/session.js';
import { sessionIdSchema } from '#lib/server/auth/validation.js';
import type { RequestHandler } from './$types';

// Encerra um aparelho da lista. Como "sair dos outros aparelhos", não pede a senha.
// Sessão de outra pessoa, que já acabou, com id inválido ou a deste navegador: sempre o mesmo
// 404 (nunca 403, que revelaria que a sessão existe). Este navegador sai pelo "Sair".
export const DELETE: RequestHandler = async ({ params, locals }) => {
	const user = await requireUser(locals);
	if (user instanceof Response) return user;
	if (!locals.session) return apiError(401, 'UNAUTHORIZED');

	const id = sessionIdSchema.safeParse(params.id);
	if (!id.success) return apiError(404, 'SESSION_NOT_FOUND');

	const ended = await invalidateOtherSession(user.id, id.data, locals.session.id);
	if (!ended) return apiError(404, 'SESSION_NOT_FOUND');
	return new Response(null, { status: 204 });
};
