// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
import type { AuthUser } from '#lib/auth.js';
import type { Session } from '#lib/server/auth/session.js';

declare global {
	namespace App {
		// interface Error {}
		/** Preenchido em hooks.server.ts a cada requisição */
		interface Locals {
			user: AuthUser | null;
			session: Session | null;
		}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
