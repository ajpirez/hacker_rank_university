/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  env: {
    // Misma origen que la página. Así un túnel del puerto 3000 también
    // alcanza la API: el navegador no llama a localhost:3001 del visitante.
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || '/backend',
  },
  async rewrites() {
    return [
      {
        source: '/backend/:path*',
        destination: 'http://127.0.0.1:3001/:path*',
      },
    ];
  },
};

export default nextConfig;
