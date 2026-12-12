import { apiError, readJson, requireUser } from '#lib/server/api.js';
import { createNote, getStorageUsage, listNotes } from '#lib/server/notes/queries.js';
import { createQuotaError } from '#lib/server/notes/quota.js';
import {
	createNoteSchema,
	listQuerySchema,
	toNoteFieldErrors
} from '#lib/server/notes/validation.js';
import type { RequestHandler } from './$types';

/** Lista ou busca as notas ativas (`trash=0`, o padrão) ou as da lixeira (`trash=1`) */
export const GET: RequestHandler = async ({ locals, url }) => {
	const user = await requireUser(locals);
	if (user instanceof Response) return user;

	const parsed = listQuerySchema.safeParse({
		q: url.searchParams.get('q') ?? undefined,
		trash: url.searchParams.get('trash') ?? undefined
	});
	if (!parsed.success) return apiError(400, 'INVALID_INPUT');

	const result = await listNotes(user.id, {
		trash: parsed.data.trash === '1',
		query: parsed.data.q
	});
	return Response.json(result);
};

/** Cria uma nota (vazia, se o corpo for `{}`) */
export const POST: RequestHandler = async ({ locals, request }) => {
	const user = await requireUser(locals);
	if (user instanceof Response) return user;

	const body = await readJson(request);
	if (body === undefined) return apiError(400, 'INVALID_REQUEST');

	const parsed = createNoteSchema.safeParse(body);
	if (!parsed.success) {
		return apiError(400, 'INVALID_INPUT', { fields: toNoteFieldErrors(parsed.error) });
	}

	// Limite de notas e de espaço por pessoa: 403, como "não pode", e não 400 (o pedido está certo)
	const quotaError = createQuotaError(await getStorageUsage(user.id), parsed.data.content);
	if (quotaError) return apiError(403, quotaError);

	const note = await createNote(user.id, parsed.data.content);
	return Response.json({ note }, { status: 201 });
};
