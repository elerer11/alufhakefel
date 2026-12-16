import type { Plugin } from 'vite';

export const PRODUCTION_CSP =
  "default-src 'self'; connect-src 'self'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'";

/** Injects the Content-Security-Policy meta tag in production builds only (dev needs HMR). */
export function productionCsp(policy: string = PRODUCTION_CSP): Plugin {
  return {
    name: 'aluf-production-csp',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        return html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`);
      },
    },
  };
}
