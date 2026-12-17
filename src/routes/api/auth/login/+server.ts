import { apiError, rateLimitedResponse, readJson } from '#lib/server/api.js';
import { verifyPasswordOrDummy } from '#lib/server/auth/password.js';
import { deleteExpiredSessions, startSession } from '#lib/server/auth/session.js';
import { readUserAgent } from '#lib/server/auth/user-agent.js';
import { getUserByEmail } from '#lib/server/auth/users.js';
import { loginSchema, toFieldErrors } from '#lib/server/auth/validation.js';
import {
	RATE_LIMITS,
	consumeRateLimit,
	deleteExpiredRateLimits,
	resetRateLimit
} from '#lib/server/rate-limit.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, cookies, locals, getClientAddress }) => {
	const body = await readJson(request);
	if (body === undefined) return apiError(400, 'INVALID_REQUEST');

	const parsed = loginSchema.safeParse(body);
	if (!parsed.success) {
		return apiError(400, 'INVALID_INPUT', { fields: toFieldErrors(parsed.error) });
	}
	const { email, password } = parsed.data;

	// No máximo 5 tentativas a cada 15 minutos para o mesmo e-mail a partir do mesmo IP
	const limitKey = `login:${email}:${getClientAddress()}`;
	const limit = await consumeRateLimit(limitKey, RATE_LIMITS.login);
	if (!limit.allowed) return rateLimitedResponse(limit.retryAfterSeconds);

	const user = await getUserByEmail(email);
	// O argon2 roda mesmo se o e-mail não existe: as duas respostas levam o mesmo tempo
	const passwordOk = await verifyPasswordOrDummy(user?.passwordHash ?? null, password);

	// Mesma resposta para "e-mail não cadastrado" e "senha errada"
	if (!user || !passwordOk) return apiError(401, 'INVALID_CREDENTIALS');

	// Deu certo: as tentativas erradas anteriores não contam mais, e aproveita para
	// limpar sessões vencidas e contadores antigos (limpeza preguiçosa, sem tarefa agendada)
	await Promise.all([
		resetRateLimit(limitKey),
		deleteExpiredSessions(user.id),
		deleteExpiredRateLimits()
	]);

	await startSession(cookies, user.id, locals.session, readUserAgent(request));
	return Response.json({ user: { id: user.id, email: user.email } });
};
