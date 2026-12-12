import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ params, parent }) => {
	const { notes } = await parent();
	const note = notes.find((item) => item.id === params.id && item.deletedAt !== null);

	if (!note) error(404);

	return { note };
};
