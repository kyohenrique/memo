import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import type { LayoutServerLoad } from './$types';

// Roda no servidor antes de qualquer página da área logada (mesmo com ssr = false,
// o navegador pede estes dados ao servidor). Sem sessão: vai para o login.
// Isso protege as telas; os dados continuam protegidos em cada rota da API.
export const load: LayoutServerLoad = ({ locals }) => {
	if (!locals.user) redirect(303, resolve('/(auth)/login'));
	return { user: locals.user };
};
