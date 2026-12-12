import { apiError, readJson, requireUser } from '#lib/server/api.js';
import { getNote, getStorageUsage, saveNote, trashNote } from '#lib/server/notes/queries.js';
import { saveQuotaError } from '#lib/server/notes/quota.js';
import { noteIdSchema, toNoteFieldErrors, updateNoteSchema } from '#lib/server/notes/validation.js';
import type { RequestHandler } from './$types';

// Nota de outra pessoa, id inventado ou nota apagada: a resposta é sempre a mesma.
// Responder 403 ("existe, mas não é sua") contaria a quem tenta adivinhar que o id existe.
const notFound = () => apiError(404, 'NOTE_NOT_FOUND');

/** Lê uma nota (ativa ou na lixeira) */
export const GET: RequestHandler = async ({ locals, params }) => {
	const user = await requireUser(locals);
	if (user instanceof Response) return user;

	const id = noteIdSchema.safeParse(params.id);
	if (!id.success) return notFound();

	const note = await getNote(user.id, id.data);
	return note ? Response.json({ note }) : notFound();
};

/** Salva o texto. O corpo traz a versão carregada (`updatedAt`); se a nota mudou desde então, 409. */
export const PUT: RequestHandler = async ({ locals, params, request }) => {
	const user = await requireUser(locals, 'saveNote');
	if (user instanceof Response) return user;

	const id = noteIdSchema.safeParse(params.id);
	if (!id.success) return notFound();

	const body = await readJson(request);
	if (body === undefined) return apiError(400, 'INVALID_REQUEST');

	const parsed = updateNoteSchema.safeParse(body);
	if (!parsed.success) {
		return apiError(400, 'INVALID_INPUT', { fields: toNoteFieldErrors(parsed.error) });
	}

	// Limite de espaço por pessoa (diminuir o texto sempre pode)
	const quotaError = saveQuotaError(await getStorageUsage(user.id, id.data), parsed.data.content);
	if (quotaError) return apiError(403, quotaError);

	const result = await saveNote(user.id, id.data, parsed.data.content, parsed.data.updatedAt);
	switch (result.status) {
		case 'saved':
			return Response.json({ note: result.note });
		case 'conflict':
			return apiError(409, 'NOTE_CONFLICT');
		case 'not_found':
			return notFound();
	}
};

/** Move para a lixeira (200 com a nota) ou, se a nota está em branco, apaga de vez (204) */
export const DELETE: RequestHandler = async ({ locals, params }) => {
	const user = await requireUser(locals);
	if (user instanceof Response) return user;

	const id = noteIdSchema.safeParse(params.id);
	if (!id.success) return notFound();

	const result = await trashNote(user.id, id.data);
	switch (result.status) {
		case 'trashed':
			return Response.json({ note: result.note });
		case 'purged':
			return new Response(null, { status: 204 });
		case 'not_found':
			return notFound();
	}
};
