# MC Budget

A personal budget management system built with SvelteKit, PocketBase, TailwindCSS v4, DaisyUI v5, and Zod v4.

## Features

- **Wallet Management**: Create wallets with custom budget allocations
- **Budget Templates**: Choose from proven budget methods (50/30/20, Zero-Based, Envelope System)
- **Transaction Tracking**: Log income and expenses by category
- **Immutable Budgets**: Budget allocations are set at wallet creation and cannot be modified
- **Installable App**: Add it to a phone or computer and open it like any other app
- **Dark/Light Mode**: Theme toggle with localStorage persistence
- **User Authentication**: Secure login/registration via PocketBase
- **Type-Safe API**: Remote functions with Zod schema validation

## Experimental Features

This project uses cutting-edge SvelteKit experimental features:

- **Remote Functions** (`kit.experimental.remoteFunctions`) - Type-safe client-server communication
- **Async Components** (`compilerOptions.experimental.async`) - Top-level await in components

## Tech Stack

- **Frontend**: SvelteKit 3, Svelte 5 (runes)
- **Styling**: TailwindCSS v4, DaisyUI v5
- **Validation**: Zod v4
- **Backend**: PocketBase
- **Runtime**: Bun

## Self-Hosting with Docker

Ready-made images are published with each release, for Intel/AMD and ARM machines such as a Raspberry Pi. You need [Docker](https://docs.docker.com/get-docker/) with Compose; there is nothing to build.

1. Make a folder and download the Compose file into it:

   ```bash
   mkdir mc-budget && cd mc-budget
   curl -O https://raw.githubusercontent.com/MCole-K9/mc-budget/main/docker-compose.yml
   ```

2. In the same folder, create a file named `.env` with your own values. Keep it private.

   ```env
   PB_ADMIN_EMAIL=you@example.com
   PB_ADMIN_PASSWORD=a-long-password-without-a-dollar-sign
   SECRETS_KEY=paste the output of: openssl rand -base64 32
   ```

3. Start it:

   ```bash
   docker compose up -d
   ```

4. Create the first account at [http://localhost:3000](http://localhost:3000). New accounts need approval, so approve this one yourself: open the database admin at [http://localhost:8090/\_/](http://localhost:8090/_/), sign in with the email and password from `.env`, open your record in `users`, turn on `admin` and `approved`, and save. You can approve everyone else from Settings in the app.

**Using it from other devices:** sign-in works on `localhost` or over HTTPS, so put the app behind an HTTPS reverse proxy and set `ORIGIN` in `.env` to its address, for example `ORIGIN=https://budget.example.com`. Port 8090 is the database admin; don't open it to the internet.

**Installing it as an app:** open the app at its HTTPS address first.

- iPhone or iPad: in Safari, tap Share, then **Add to Home Screen**.
- Android: in Chrome, open the menu, tap **Add to Home screen**, then **Install**.
- Computer: in Chrome or Edge, use the install icon in the address bar.

The installed app needs a connection: it keeps no offline copy of your wallets, transactions or receipts. It picks up a new release by itself. To use your own icon, replace the files in `static/icons/` and build from source.

**Receipt pictures:** the app loads them from PocketBase and shows them only to their owner, so your browser doesn't need to reach PocketBase.

**Updating:** `docker compose pull && docker compose up -d`. Your data stays in the `pb_data` volume; `docker compose down -v` deletes it.

**Staying on one version:** set `MC_BUDGET_VERSION` in `.env`. Both images use it.

| Tag      | What you get                                |
| -------- | ------------------------------------------- |
| `latest` | The newest release (default)                |
| `1`      | The newest 1.x release                      |
| `1.9`    | The newest 1.9.x release                    |
| `1.9.0`  | Exactly that release                        |
| `edge`   | A manual test build, which may be unstable  |

To build from source instead, clone the repository and run `docker compose up -d --build`.

## Prerequisites

- [Bun](https://bun.sh/) (v1.2+)
- [Node.js](https://nodejs.org/) (v22.17+)
- [PocketBase](https://pocketbase.io/) (v0.44+)

## Getting Started

### 1. Install Dependencies

```bash
bun install
```

### 2. Configure Environment

Copy the example environment file:

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Edit `.env` if your PocketBase instance runs on a different URL:

```env
PUBLIC_POCKETBASE_URL=http://127.0.0.1:8090
```

Set `SECRETS_KEY` to encrypt the AI API keys that admins and users save in Settings. It must be 32 random bytes, base64-encoded:

```bash
openssl rand -base64 32
```

Without `SECRETS_KEY`, saving an AI key fails. Keys saved before this setting existed stay readable and are encrypted the next time they are read. If you lose or change `SECRETS_KEY`, enter the saved keys again.

### 3. Set Up PocketBase

1. Copy the migrations and hooks folders to your PocketBase directory:
   ```bash
   cp -r pb_migrations pb_hooks /path/to/pocketbase/
   ```

   On Windows PowerShell:
   ```powershell
   Copy-Item -Recurse pb_migrations, pb_hooks C:\path\to\pocketbase\
   ```

2. Run PocketBase (migrations apply automatically):
   ```bash
   ./pocketbase serve
   ```

   On Windows:
   ```powershell
   .\pocketbase.exe serve
   ```

3. Open the admin UI at `http://127.0.0.1:8090/_/` and create an admin account

   The migrations create:
   - `presets` - Budget templates (public read)
   - `wallets` - User wallets (user-scoped)
   - `transactions` - Financial transactions (wallet-scoped)
   - Default budget presets (50/30/20, Zero-Based, Envelope)

### 4. Run Development Server

```bash
bun run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

## Project Structure

```
src/lib/
├── *.remote.ts       # Remote functions (query, command, form, prerender)
├── schemas/          # Zod v4 validation schemas
│   └── budget.ts     # All type schemas
├── server/           # Server-only modules
│   └── db.ts         # PocketBase client
├── components/       # Svelte 5 components
├── stores/           # Reactive stores (.svelte.ts)
├── types/            # Type re-exports
└── validation/       # Validation helpers
```

## Remote Functions

This project uses SvelteKit's experimental remote functions for type-safe client-server communication:

```typescript
// src/lib/wallets.remote.ts
import { z } from 'zod';
import { query, command } from '$app/server';

// Query with Zod schema validation
export const getWallet = query(z.string(), async (id) => {
  return await db.collection('wallets').getOne(id);
});

// Command for mutations
export const createWallet = command(CreateWalletSchema, async (input) => {
  return await db.collection('wallets').create(input);
});
```

## Budget Presets

### 50/30/20 Rule
- **Needs**: 50% - Essential expenses (housing, utilities, food)
- **Wants**: 30% - Non-essential spending (entertainment, dining out)
- **Savings**: 20% - Savings and debt repayment

### Zero-Based Budget
Allocate every dollar across 8 categories:
- Housing (25%), Transportation (15%), Food (15%)
- Utilities (10%), Insurance (10%), Savings (10%)
- Personal (10%), Entertainment (5%)

### Envelope System
Simple three-category approach:
- **Essentials**: 60%
- **Financial Goals**: 20%
- **Lifestyle**: 20%

## Scripts

```bash
bun run dev        # Start development server
bun run build      # Build for production
bun run preview    # Preview production build
bun run check      # Type-check the codebase
bun run lint       # Run linter
bun run format     # Format code with Prettier
bun run test       # Run all tests
bun run test:unit  # Run unit tests
bun run test:e2e   # Run E2E tests
```

## Key Design Decisions

1. **Immutable Budgets**: Once a wallet is created, its budget categories cannot be changed.

2. **Remote Functions**: Server-side logic runs via remote functions, providing type safety and automatic validation.

3. **Zod v4 Schemas**: All input validation uses Zod schemas, ensuring consistent validation on client and server.

4. **Async Components**: Components use top-level await for cleaner data loading patterns.

5. **100% Validation**: Category percentages must total exactly 100%.

## License

[PolyForm NonCommercial 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0) — free for non-commercial use.
