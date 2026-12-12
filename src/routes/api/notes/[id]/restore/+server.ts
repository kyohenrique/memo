import { apiError, requireUser } from '#lib/server/api.js';
import { restoreNote } from '#lib/server/notes/queries.js';
import { noteIdSchema } from '#lib/server/notes/validation.js';
import type { RequestHandler } from './$types';

/** Tira a nota da lixeira */
export const POST: RequestHandler = async ({ locals, params }) => {
	const user = await requireUser(locals);
	if (user instanceof Response) return user;

	const id = noteIdSchema.safeParse(params.id);
	if (!id.success) return apiError(404, 'NOTE_NOT_FOUND');

	const note = await restoreNote(user.id, id.data);
	return note ? Response.json({ note }) : apiError(404, 'NOTE_NOT_FOUND');
};
