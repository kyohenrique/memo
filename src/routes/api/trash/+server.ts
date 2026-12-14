import { requireUser } from '#lib/server/api.js';
import { emptyTrash } from '#lib/server/notes/queries.js';
import type { RequestHandler } from './$types';

/**
 * Esvazia a lixeira: apaga de vez todas as notas que estão nela e diz quantas foram.
 * Lixeira já vazia não é erro: responde `{ deleted: 0 }`.
 */
export const DELETE: RequestHandler = async ({ locals }) => {
	const user = await requireUser(locals);
	if (user instanceof Response) return user;

	const deleted = await emptyTrash(user.id);
	return Response.json({ deleted });
};
