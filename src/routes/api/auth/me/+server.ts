import { requireUser } from '#lib/server/api.js';
import type { RequestHandler } from './$types';

/** Quem está logado */
export const GET: RequestHandler = async ({ locals }) => {
	const user = await requireUser(locals);
	if (user instanceof Response) return user;

	return Response.json({ user });
};
