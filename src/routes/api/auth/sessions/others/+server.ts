import { apiError, requireUser } from '#lib/server/api.js';
import { invalidateOtherSessions } from '#lib/server/auth/session.js';
import type { RequestHandler } from './$types';

// "Sair dos outros aparelhos": encerra todas as sessões da pessoa, menos a deste navegador.
// Não pede a senha: não apaga nada da conta, e quem estava nos outros aparelhos só precisa
// entrar de novo. Para tirar de vez alguém que sabe a senha, o caminho é trocar a senha.
export const DELETE: RequestHandler = async ({ locals }) => {
	const user = await requireUser(locals);
	if (user instanceof Response) return user;
	// O hooks.server.ts preenche os dois juntos: com usuário, sempre há sessão
	if (!locals.session) return apiError(401, 'UNAUTHORIZED');

	const ended = await invalidateOtherSessions(user.id, locals.session.id);
	return Response.json({ ended });
};
