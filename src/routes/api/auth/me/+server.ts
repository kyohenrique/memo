import { apiError, rateLimitedResponse } from '#lib/server/api.js';
import { RATE_LIMITS, consumeRateLimit } from '#lib/server/rate-limit.js';
import type { RequestHandler } from './$types';

/** Quem está logado */
export const GET: RequestHandler = async ({ locals }) => {
	if (!locals.user) return apiError(401, 'UNAUTHORIZED');

	const limit = await consumeRateLimit(`api:${locals.user.id}`, RATE_LIMITS.api);
	if (!limit.allowed) return rateLimitedResponse(limit.retryAfterSeconds);

	return Response.json({ user: locals.user });
};
