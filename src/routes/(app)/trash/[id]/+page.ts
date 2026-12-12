import { error, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { waitForPendingSave } from '#lib/pending-saves.js';
import { fetchNote } from '#lib/notes-api.js';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ params, fetch }) => {
	await waitForPendingSave(params.id);

	const result = await fetchNote(params.id, fetch);
	if (!result.ok) {
		if (result.error.code === 'UNAUTHORIZED') redirect(303, resolve('/(auth)/login'));
		error(result.error.code === 'NOTE_NOT_FOUND' ? 404 : 500);
	}

	// A nota já foi restaurada (em outra aba, por exemplo): abre entre as notas
	if (result.data.deletedAt === null) {
		redirect(307, resolve('/(app)/notes/[id]', { id: params.id }));
	}

	return { note: result.data };
};
