// O site chama /api/... e a Vercel repassa para a API. Assim o cookie de login fica no mesmo dominio do site.
export default {
  reactStrictMode: true,
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${process.env.API_URL ?? "http://localhost:4000"}/:path*` }];
  },
};
