// A área logada é renderizada só no navegador (SPA): ela é privada (não precisa de SEO)
// e depende do navegador (fuso horário nas datas, localStorage do rascunho e do tema).
// A pessoa logada vem do +layout.server.ts; as notas vêm da API (lib/notes-api.ts).
export const ssr = false;
