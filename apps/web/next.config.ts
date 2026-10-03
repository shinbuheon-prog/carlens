import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@carlens/schemas', '@carlens/consensus'],
  // Project agent rules live in the repo-root CLAUDE.md; stop `next dev` from writing its own.
  agentRules: false,
  // no floating dev badge over the before/after screenshots
  devIndicators: false,
  // agents read prompts/*.md at run time; ship them with the server functions
  outputFileTracingIncludes: { '/api/v1/admin/**': ['../../prompts/**/*.md'] },
  // monorepo root, so app code can import the shared config/*.ts (values from docs/00)
  turbopack: { root: path.resolve(import.meta.dirname, '../..') },
};

export default nextConfig;
