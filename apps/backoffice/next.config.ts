import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  /* Bundles the server and only the node_modules it actually imports into
     .next/standalone, so deploying means copying a few megabytes instead of the
     whole dependency tree. Needed for self-hosting; harmless anywhere else. */
  output: 'standalone',
};

export default nextConfig;
