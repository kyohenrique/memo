// Navegador e sistema a partir do cabeçalho User-Agent, só para mostrar na lista de aparelhos.
// O User-Agent é um texto que o próprio navegador manda (e qualquer um pode inventar): serve para
// a pessoa reconhecer os aparelhos dela, nunca para decidir o que alguém pode fazer.
// A ordem das listas importa: o Edge, o Opera e o Samsung Internet também dizem "Chrome", o
// Chrome também diz "Safari", o iPhone também diz "Mac OS X" e o Android também diz "Linux".

const BROWSERS: [RegExp, string][] = [
	[/\bEdg(?:e|A|iOS)?\//, 'Edge'],
	[/\bOPR\/|\bOpera\b/, 'Opera'],
	[/\bSamsungBrowser\//, 'Samsung Internet'],
	[/\bFirefox\/|\bFxiOS\//, 'Firefox'],
	[/\bChrome\/|\bCriOS\//, 'Chrome'],
	[/\bVersion\/[\d.]+.*\bSafari\//, 'Safari']
];

const SYSTEMS: [RegExp, string][] = [
	[/\b(?:iPhone|iPad|iPod)\b/, 'iOS'],
	[/\bAndroid\b/, 'Android'],
	[/\bCrOS\b/, 'ChromeOS'],
	[/\bWindows\b/, 'Windows'],
	[/\bMacintosh\b|\bMac OS X\b/, 'macOS'],
	[/\bLinux\b/, 'Linux']
];

/** O cabeçalho é cortado neste tamanho antes de ir para o banco */
export const USER_AGENT_MAX_LENGTH = 512;

export type ParsedUserAgent = {
	/** "Chrome", "Firefox"... ou `null` se não deu para reconhecer */
	browser: string | null;
	/** "Windows", "Android"... ou `null` se não deu para reconhecer */
	os: string | null;
	/** Celular ou tablet (muda só o ícone da lista) */
	mobile: boolean;
};

function findName(list: [RegExp, string][], userAgent: string): string | null {
	return list.find(([pattern]) => pattern.test(userAgent))?.[1] ?? null;
}

export function parseUserAgent(userAgent: string | null): ParsedUserAgent {
	const value = userAgent ?? '';
	const os = findName(SYSTEMS, value);
	return {
		browser: findName(BROWSERS, value),
		os,
		mobile: os === 'iOS' || os === 'Android' || /\bMobi/.test(value)
	};
}

/** O User-Agent do pedido, pronto para gravar: cortado, ou `null` se veio vazio */
export function readUserAgent(request: Request): string | null {
	const value = request.headers.get('user-agent')?.trim();
	return value ? value.slice(0, USER_AGENT_MAX_LENGTH) : null;
}
