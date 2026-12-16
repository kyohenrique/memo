import { apiError, readJson, requireUser } from '#lib/server/api.js';
import { verifyPassword } from '#lib/server/auth/password.js';
import { deleteSessionCookie } from '#lib/server/auth/session.js';
import { deleteUser, getPasswordHash } from '#lib/server/auth/users.js';
import { deleteAccountSchema, toFieldErrors } from '#lib/server/auth/validation.js';
import type { RequestHandler } from './$types';

// Excluir a conta. A sessão sozinha não basta: a senha é pedida de novo, para que ninguém
// apague a conta de quem deixou o app aberto num computador compartilhado.
export const DELETE: RequestHandler = async ({ request, cookies, locals }) => {
	// Limite próprio, igual ao do login (5 a cada 15 minutos): sem ele, quem usasse uma
	// sessão aberta poderia testar senhas aqui à vontade
	const user = await requireUser(locals, 'confirmPassword');
	if (user instanceof Response) return user;

	const body = await readJson(request);
	if (body === undefined) return apiError(400, 'INVALID_REQUEST');

	const parsed = deleteAccountSchema.safeParse(body);
	if (!parsed.success) {
		return apiError(400, 'INVALID_INPUT', { fields: toFieldErrors(parsed.error) });
	}

	const passwordHash = await getPasswordHash(user.id);
	// A conta acabou de ser excluída em outra aba: esta sessão também já não vale
	if (!passwordHash) return apiError(401, 'UNAUTHORIZED');

	// 403, e não 401: a sessão é válida (sabemos quem é), só a senha de confirmação não confere.
	// No app, 401 quer dizer "sem sessão" e leva para o login.
	if (!(await verifyPassword(passwordHash, parsed.data.password))) {
		return apiError(403, 'WRONG_PASSWORD');
	}

	await deleteUser(user);
	deleteSessionCookie(cookies);
	return new Response(null, { status: 204 });
};
