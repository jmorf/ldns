import adapter from '@sveltejs/adapter-cloudflare';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [sveltekit({
		adapter: adapter(),
		// SvelteKit supplies a fresh nonce for hydration and the theme script in app.html.
		csp: {
			directives: {
				'default-src': ['self'],
				'base-uri': ['self'],
				'object-src': ['none'],
				'frame-ancestors': ['self'],
				'form-action': ['self'],
				'script-src': ['self'],
				'style-src': ['self', 'unsafe-inline'],
				'img-src': ['self', 'data:', 'https:'],
				'font-src': ['self', 'data:'],
				// RDAP queries can go directly to each TLD registry.
				'connect-src': ['self', 'https:'],
				'manifest-src': ['self'],
				'worker-src': ['self', 'blob:'],
				'upgrade-insecure-requests': true
			}
		}
	})],
	build: {
		rolldownOptions: {
			external: ['cloudflare:sockets', 'cloudflare:workers']
		}
	}
});
