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

export const handle: Handle = sequence(handleAuth, handleParaglide);
