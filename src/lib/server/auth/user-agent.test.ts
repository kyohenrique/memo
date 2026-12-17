// Navegador e sistema tirados do User-Agent (sem banco). Os textos são de navegadores reais.
import { describe, expect, it } from 'vitest';
import { USER_AGENT_MAX_LENGTH, parseUserAgent, readUserAgent } from './user-agent.js';

const AGENTS: [string, string, string | null, string | null, boolean][] = [
	[
		'Chrome on Windows',
		'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
		'Chrome',
		'Windows',
		false
	],
	[
		'Edge on Windows',
		'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
		'Edge',
		'Windows',
		false
	],
	[
		'Opera on Windows',
		'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 OPR/116.0.0.0',
		'Opera',
		'Windows',
		false
	],
	[
		'Firefox on Linux',
		'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
		'Firefox',
		'Linux',
		false
	],
	[
		'Safari on macOS',
		'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
		'Safari',
		'macOS',
		false
	],
	[
		'Chrome on ChromeOS',
		'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
		'Chrome',
		'ChromeOS',
		false
	],
	[
		'Safari on iPhone',
		'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
		'Safari',
		'iOS',
		true
	],
	[
		'Chrome on iPhone',
		'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
		'Chrome',
		'iOS',
		true
	],
	[
		'Chrome on Android',
		'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
		'Chrome',
		'Android',
		true
	],
	[
		'Samsung Internet on Android',
		'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
		'Samsung Internet',
		'Android',
		true
	],
	['a command-line tool', 'curl/8.5.0', null, null, false]
];

describe('parseUserAgent', () => {
	it.each(AGENTS)('recognizes %s', (_, userAgent, browser, os, mobile) => {
		expect(parseUserAgent(userAgent)).toEqual({ browser, os, mobile });
	});

	it('returns nothing for a missing header', () => {
		expect(parseUserAgent(null)).toEqual({ browser: null, os: null, mobile: false });
	});
});

describe('readUserAgent', () => {
	const request = (userAgent?: string) =>
		new Request('http://localhost/api', {
			headers: userAgent === undefined ? undefined : { 'user-agent': userAgent }
		});

	it('keeps the header, cut to the maximum length', () => {
		expect(readUserAgent(request('Firefox/133.0'))).toBe('Firefox/133.0');
		expect(readUserAgent(request('x'.repeat(2000)))).toHaveLength(USER_AGENT_MAX_LENGTH);
	});

	it('stores nothing for a missing or blank header', () => {
		expect(readUserAgent(request())).toBeNull();
		expect(readUserAgent(request('   '))).toBeNull();
	});
});
