import { defineEnvVars } from '@sveltejs/kit/env';

// Optional here, so the image builds without them. Code that needs a value reports when it is missing.
const optional = (value: string | undefined) => value;

export const variables = defineEnvVars({
	PUBLIC_POCKETBASE_URL: { public: true, schema: optional },
	PB_ADMIN_EMAIL: { schema: optional },
	PB_ADMIN_PASSWORD: { schema: optional },
	SECRETS_KEY: { schema: optional },
	ANTHROPIC_API_KEY: { schema: optional }
});
