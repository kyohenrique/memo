import { describe, expect, it } from 'vitest';
import { MAX_NOTES_PER_USER, MAX_STORAGE_BYTES } from '#lib/notes.js';
import { createQuotaError, saveQuotaError, utf8Length } from './quota.js';

describe('utf8Length', () => {
	it('counts bytes like the database (octet_length)', () => {
		expect(utf8Length('')).toBe(0);
		expect(utf8Length('a')).toBe(1);
		expect(utf8Length('é')).toBe(2);
		expect(utf8Length('€')).toBe(3);
		expect(utf8Length('😀')).toBe(4);
	});
});

describe('createQuotaError', () => {
	const empty = { notes: 0, otherBytes: 0, noteBytes: 0 };

	it('allows notes up to the limits', () => {
		expect(createQuotaError(empty, 'a')).toBeNull();
		expect(createQuotaError({ ...empty, notes: MAX_NOTES_PER_USER - 1 }, '')).toBeNull();
		expect(createQuotaError({ ...empty, otherBytes: MAX_STORAGE_BYTES - 2 }, 'é')).toBeNull();
	});

	it('refuses past the limits', () => {
		expect(createQuotaError({ ...empty, notes: MAX_NOTES_PER_USER }, '')).toBe(
			'NOTE_LIMIT_REACHED'
		);
		expect(createQuotaError({ ...empty, otherBytes: MAX_STORAGE_BYTES - 1 }, 'é')).toBe(
			'STORAGE_LIMIT_REACHED'
		);
	});
});

describe('saveQuotaError', () => {
	it('refuses to grow past the limit', () => {
		const usage = { notes: 2, otherBytes: MAX_STORAGE_BYTES - 3, noteBytes: 3 };
		expect(saveQuotaError(usage, 'abc')).toBeNull();
		expect(saveQuotaError(usage, 'abcd')).toBe('STORAGE_LIMIT_REACHED');
	});

	it('always lets the text shrink, even above the limit', () => {
		const usage = { notes: 2, otherBytes: MAX_STORAGE_BYTES + 100, noteBytes: 10 };
		expect(saveQuotaError(usage, 'abcde')).toBeNull();
		expect(saveQuotaError(usage, 'a'.repeat(10))).toBeNull();
		expect(saveQuotaError(usage, 'a'.repeat(11))).toBe('STORAGE_LIMIT_REACHED');
	});
});
