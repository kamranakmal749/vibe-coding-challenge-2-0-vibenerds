import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  compress: true,
  images: {
    formats: ['image/avif', 'image/webp'],
  },
  outputFileTracingRoot: path.join(__dirname, '../'),
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: '/app',
          destination: '/app.html',
        },
      ],
    };
  },
};

export default nextConfig;
