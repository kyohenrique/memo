// Datas, números e plurais com Intl, no idioma atual (nunca texto montado à mão).

const RELATIVE_UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
	['year', 365 * 24 * 60 * 60],
	['month', 30 * 24 * 60 * 60],
	['week', 7 * 24 * 60 * 60],
	['day', 24 * 60 * 60],
	['hour', 60 * 60],
	['minute', 60]
];

/**
 * "há 5 minutos", "ontem", "agora" / "5 minutes ago", "yesterday", "now".
 * Com `numeric: 'always'`, sempre com número: "há 1 dia" no lugar de "ontem" (para frases como
 * "Ativo há 1 semana", que ficariam estranhas com "Ativo semana passada").
 */
export function formatRelativeTime(
	date: Date,
	locale: string,
	now = new Date(),
	numeric: 'auto' | 'always' = 'auto'
): string {
	const seconds = Math.round((date.getTime() - now.getTime()) / 1000);
	const formatter = new Intl.RelativeTimeFormat(locale, { numeric });

	for (const [unit, unitSeconds] of RELATIVE_UNITS) {
		if (Math.abs(seconds) >= unitSeconds) {
			return formatter.format(Math.round(seconds / unitSeconds), unit);
		}
	}

	return formatter.format(0, 'second');
}

function startOfDay(date: Date): number {
	return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** Data curta da lista: hora (hoje), dia da semana (últimos 7 dias) ou dia e mês. */
export function formatListDate(date: Date, locale: string, now = new Date()): string {
	const daysAgo = Math.round((startOfDay(now) - startOfDay(date)) / (24 * 60 * 60 * 1000));

	if (daysAgo === 0) {
		return new Intl.DateTimeFormat(locale, { timeStyle: 'short' }).format(date);
	}
	if (daysAgo > 0 && daysAgo < 7) {
		return new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(date);
	}
	if (date.getFullYear() === now.getFullYear()) {
		return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(date);
	}
	return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(date);
}

/** Só a data, sem hora: "17 de dez. de 2026" / "Dec 17, 2026" */
export function formatDate(date: Date, locale: string): string {
	return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(date);
}

/** Data completa, para o atributo title (aparece ao passar o mouse). */
export function formatFullDate(date: Date, locale: string): string {
	return new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'short' }).format(date);
}

export function formatNumber(value: number, locale: string): string {
	return new Intl.NumberFormat(locale).format(value);
}

/**
 * Escolhe a forma do plural ("one" ou "other") com Intl.PluralRules.
 * Exceção: zero usa "other" ("0 palavras"). As regras do CLDR para português
 * tratam 0 como "one", o que daria "0 palavra".
 */
export function pluralForm(count: number, locale: string): 'one' | 'other' {
	if (count === 0) return 'other';
	return new Intl.PluralRules(locale).select(count) === 'one' ? 'one' : 'other';
}
