import { apiError, requireUser } from '#lib/server/api.js';
import { purgeNote } from '#lib/server/notes/queries.js';
import { noteIdSchema } from '#lib/server/notes/validation.js';
import type { RequestHandler } from './$types';

/**
 * Apaga de vez uma nota da lixeira (204). Não tem volta: a linha sai do banco.
 * Nota ativa, de outra pessoa ou que não existe: 404, como nas outras rotas de nota.
 */
export const DELETE: RequestHandler = async ({ locals, params }) => {
	const user = await requireUser(locals);
	if (user instanceof Response) return user;

	const id = noteIdSchema.safeParse(params.id);
	if (!id.success) return apiError(404, 'NOTE_NOT_FOUND');

	const purged = await purgeNote(user.id, id.data);
	return purged ? new Response(null, { status: 204 }) : apiError(404, 'NOTE_NOT_FOUND');
};
