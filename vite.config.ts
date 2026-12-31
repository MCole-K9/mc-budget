import adapter from '@sveltejs/adapter-node';
import devtoolsJson from 'vite-plugin-devtools-json';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { sveltekit } from '@sveltejs/kit/vite';

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				experimental: {
					// Enable async components with top-level await
					async: true
				}
			},
			adapter: adapter(),
			experimental: {
				// Enable remote functions for type-safe client-server communication
				remoteFunctions: true
			}
		}),
		devtoolsJson()
	]
});
