import { apiError, rateLimitedResponse, readJson } from '#lib/server/api.js';
import { hashPassword } from '#lib/server/auth/password.js';
import { startSession } from '#lib/server/auth/session.js';
import { readUserAgent } from '#lib/server/auth/user-agent.js';
import { createUser } from '#lib/server/auth/users.js';
import { signupSchema, toFieldErrors } from '#lib/server/auth/validation.js';
import { RATE_LIMITS, consumeRateLimit } from '#lib/server/rate-limit.js';
import type { RequestHandler } from './$types';

/** Cria a conta e já entra nela */
export const POST: RequestHandler = async ({ request, cookies, locals, getClientAddress }) => {
	const body = await readJson(request);
	if (body === undefined) return apiError(400, 'INVALID_REQUEST');

	const parsed = signupSchema.safeParse(body);
	if (!parsed.success) {
		return apiError(400, 'INVALID_INPUT', { fields: toFieldErrors(parsed.error) });
	}

	// No máximo 5 cadastros por hora por IP. Vem antes do hash, que é a parte cara.
	const limit = await consumeRateLimit(`signup:${getClientAddress()}`, RATE_LIMITS.signup);
	if (!limit.allowed) return rateLimitedResponse(limit.retryAfterSeconds);

	const { email, password } = parsed.data;
	const user = await createUser(email, await hashPassword(password));
	if (!user) return apiError(409, 'EMAIL_TAKEN');

	await startSession(cookies, user.id, locals.session, readUserAgent(request));
	return Response.json({ user }, { status: 201 });
};
