import { fakeUser, getFakeNotes } from '#lib/fake-notes.js';
import type { LayoutLoad } from './$types';

// A área logada é renderizada só no navegador (SPA): ela é privada (não precisa de SEO)
// e depende do navegador (fuso horário nas datas, localStorage do rascunho e do tema).
export const ssr = false;

export const load: LayoutLoad = ({ url }) => {
	return {
		user: fakeUser,
		notes: getFakeNotes(url)
	};
};
