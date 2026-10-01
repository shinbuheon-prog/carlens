import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@carlens/schemas'],
  // Project agent rules live in the repo-root CLAUDE.md; stop `next dev` from writing its own.
  agentRules: false,
};

export default nextConfig;
