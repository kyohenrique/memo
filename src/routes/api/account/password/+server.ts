import { apiError, readJson, requireUser } from '#lib/server/api.js';
import { hashPassword, verifyPassword } from '#lib/server/auth/password.js';
import { generateSessionToken, newSession, setSessionCookie } from '#lib/server/auth/session.js';
import { readUserAgent } from '#lib/server/auth/user-agent.js';
import { changePassword, getPasswordHash } from '#lib/server/auth/users.js';
import { changePasswordSchema, toFieldErrors } from '#lib/server/auth/validation.js';
import type { RequestHandler } from './$types';

// Trocar a senha. Pede a senha atual: a sessão sozinha não basta (alguém que achasse o app
// aberto num computador compartilhado poderia tomar a conta).
export const PUT: RequestHandler = async ({ request, cookies, locals }) => {
	// O mesmo limite de "excluir a conta" (5 a cada 15 minutos, somando as duas rotas): sem
	// ele, quem usasse uma sessão aberta poderia testar senhas aqui à vontade
	const user = await requireUser(locals, 'confirmPassword');
	if (user instanceof Response) return user;

	const body = await readJson(request);
	if (body === undefined) return apiError(400, 'INVALID_REQUEST');

	const parsed = changePasswordSchema.safeParse(body);
	if (!parsed.success) {
		return apiError(400, 'INVALID_INPUT', { fields: toFieldErrors(parsed.error) });
	}
	const { currentPassword, newPassword } = parsed.data;

	const passwordHash = await getPasswordHash(user.id);
	// A conta acabou de ser excluída em outra aba: esta sessão também já não vale
	if (!passwordHash) return apiError(401, 'UNAUTHORIZED');

	// 403, e não 401: a sessão é válida, só a senha de confirmação não confere
	if (!(await verifyPassword(passwordHash, currentPassword))) {
		return apiError(403, 'WRONG_PASSWORD');
	}

	// Todas as sessões acabam, inclusive a deste navegador, que recebe um token novo: se a
	// senha antiga vazou, quem entrou com ela (ou copiou um cookie) perde o acesso
	const token = generateSessionToken();
	const session = await newSession(token, user.id, readUserAgent(request));
	await changePassword(user.id, await hashPassword(newPassword), session);
	setSessionCookie(cookies, token, session.expiresAt);
	return new Response(null, { status: 204 });
};
