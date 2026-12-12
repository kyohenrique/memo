# Memo

A minimalist web notepad: open it and write, without distractions.

> **Status:** work in progress.

## Features

- Email and password accounts: sign up, log in, log out and delete your account
- Plain-text notes: the first non-empty line is the title
- Saves with a button, with Ctrl+S / Cmd+S, or automatically a few seconds after you stop typing
- Unsaved text is kept as a local draft and can be recovered after closing the tab
- Detects conflicts between devices and never overwrites a note silently
- Search, plus a trash with restore (notes in the trash are deleted for good after 30 days)
- Light and dark themes, in English and Portuguese
- Works on phones

## Tech stack

- [SvelteKit](https://svelte.dev/docs/kit) (Svelte 5) with TypeScript, for both the frontend and the API
- [Neon](https://neon.com) Postgres, with [Drizzle ORM](https://orm.drizzle.team) and drizzle-kit migrations
- Session authentication written from scratch: only the SHA-256 hash of each session token is stored, and passwords are hashed with argon2
- [Paraglide](https://inlang.com/m/gerre34r/library-inlang-paraglideJs) for translations
- Hosted on [Vercel](https://vercel.com)

## Getting started

You need Node.js 22.17 or newer and npm.

```sh
npm install
cp .env.example .env   # then fill in the values
npm run dev
```

The app runs at http://localhost:5173.

## Scripts

| Command               | What it does                                  |
| --------------------- | --------------------------------------------- |
| `npm run dev`         | Start the development server                  |
| `npm run build`       | Build for production                          |
| `npm run preview`     | Serve the production build locally            |
| `npm run check`       | Type-check the project                        |
| `npm run lint`        | Check formatting (Prettier) and lint (ESLint) |
| `npm run format`      | Format all files with Prettier                |
| `npm run test`        | Run the tests once (Vitest)                   |
| `npm run db:generate` | Generate a SQL migration from the schema      |
| `npm run db:migrate`  | Apply pending migrations to the database      |
| `npm run db:studio`   | Open Drizzle Studio to browse the database    |

## License

[MIT](LICENSE)
