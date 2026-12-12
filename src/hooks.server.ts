import { sequence, type Handle } from '@sveltejs/kit/hooks';
import { getTextDirection } from '#lib/paraglide/runtime.js';
import { paraglideMiddleware } from '#lib/paraglide/server.js';
import {
	SESSION_COOKIE_NAME,
	deleteSessionCookie,
	setSessionCookie,
	validateSessionToken
} from '#lib/server/auth/session.js';

// Roda antes de toda página e rota da API: descobre quem está logado pelo cookie
// e deixa a pessoa em `event.locals.user` (ou `null`).
const handleAuth: Handle = async ({ event, resolve }) => {
	const token = event.cookies.get(SESSION_COOKIE_NAME);
	if (!token) {
		event.locals.user = null;
		event.locals.session = null;
		return resolve(event);
	}

	const result = await validateSessionToken(token);
	if (result) {
		// Sessão renovada: o cookie também ganha a validade nova
		if (result.renewed) setSessionCookie(event.cookies, token, result.session.expiresAt);
	} else {
		// Token vencido ou que não existe: apaga o cookie
		deleteSessionCookie(event.cookies);
	}

	event.locals.user = result?.user ?? null;
	event.locals.session = result?.session ?? null;
	return resolve(event);
};

const handleParaglide: Handle = ({ event, resolve }) =>
	paraglideMiddleware(event.request, ({ request, locale }) => {
		return resolve(
			{ ...event, request },
			{
				transformPageChunk: ({ html }) =>
					html
						.replace('%paraglide.lang%', locale)
						.replace('%paraglide.dir%', getTextDirection(locale))
			}
		);
	});

// Cabeçalhos de segurança em toda resposta do servidor (páginas e API). O HTTPS obrigatório
// (Strict-Transport-Security) a Vercel já manda sozinha.
const handleSecurityHeaders: Handle = async ({ event, resolve }) => {
	const response = await resolve(event);
	const headers = response.headers;

	// Nenhum outro site pode mostrar o Memo dentro de uma moldura (<iframe>). Sem isso, um site
	// poderia pôr o Memo invisível por cima de um botão dele e "roubar" cliques (clickjacking).
	// O X-Frame-Options faz o mesmo, para navegadores antigos.
	headers.set('content-security-policy', "frame-ancestors 'none'");
	headers.set('x-frame-options', 'DENY');
	// O navegador usa só o tipo declarado no content-type, sem tentar adivinhar pelo conteúdo
	headers.set('x-content-type-options', 'nosniff');
	// Ao seguir um link para outro site, ele fica sabendo só o domínio, nunca o endereço da nota
	headers.set('referrer-policy', 'strict-origin-when-cross-origin');

	// Respostas com dados da pessoa (a API e os dados das páginas, como o e-mail): nada fica
	// guardado em cache, nem no navegador (num computador compartilhado) nem no caminho.
	// Sem isso, a Vercel manda "public, max-age=0, must-revalidate".
	if (event.url.pathname.startsWith('/api/') || event.isDataRequest) {
		headers.set('cache-control', 'private, no-store');
	}
	return response;
};

export const handle: Handle = sequence(handleSecurityHeaders, handleAuth, handleParaglide);
