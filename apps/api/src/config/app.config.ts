export default () => ({
  app: {
    name: 'Bhini Naturals API',
    version: '1.0.0',
    port: parseInt(process.env.PORT ?? '4000', 10),
    environment: process.env.NODE_ENV ?? 'development',
  },
});
