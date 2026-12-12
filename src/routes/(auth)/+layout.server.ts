import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import type { LayoutServerLoad } from './$types';

// Quem já está logado não precisa ver login nem cadastro: vai direto para as notas
export const load: LayoutServerLoad = ({ locals }) => {
	if (locals.user) redirect(303, resolve('/(app)'));
};
