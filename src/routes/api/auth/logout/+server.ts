import { deleteSessionCookie, invalidateSession } from '#lib/server/auth/session.js';
import type { RequestHandler } from './$types';

// Sem limite de requisições de propósito: só encerra a sessão de quem pede,
// e um limite aqui poderia impedir alguém de sair da própria conta.
export const POST: RequestHandler = async ({ cookies, locals }) => {
	if (locals.session) await invalidateSession(locals.session.id);
	deleteSessionCookie(cookies);
	// 204: deu certo e não há nada para devolver
	return new Response(null, { status: 204 });
};
