import { error, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { waitForPendingSave } from '#lib/pending-saves.js';
import { fetchNote } from '#lib/notes-api.js';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ params, fetch }) => {
	// Se esta nota acabou de ser deixada e ainda está salvando, espera: senão viria a versão antiga
	await waitForPendingSave(params.id);

	const result = await fetchNote(params.id, fetch);
	if (!result.ok) {
		if (result.error.code === 'UNAUTHORIZED') redirect(303, resolve('/(auth)/login'));
		error(result.error.code === 'NOTE_NOT_FOUND' ? 404 : 500);
	}

	// Link antigo para uma nota que foi para a lixeira: abre na lixeira
	if (result.data.deletedAt !== null) {
		redirect(307, resolve('/(app)/trash/[id]', { id: params.id }));
	}

	return { note: result.data };
};
