import { getFakeNotes } from '#lib/fake-notes.js';
import type { LayoutLoad } from './$types';

// A área logada é renderizada só no navegador (SPA): ela é privada (não precisa de SEO)
// e depende do navegador (fuso horário nas datas, localStorage do rascunho e do tema).
export const ssr = false;

// `data` vem do +layout.server.ts (a pessoa logada). As notas ainda são falsas até a etapa 6.
export const load: LayoutLoad = ({ data, url }) => {
	return {
		...data,
		notes: getFakeNotes(url)
	};
};
