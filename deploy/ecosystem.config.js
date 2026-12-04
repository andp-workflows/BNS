// pm2 process file for Bhini Naturals OPS (TASK-16 Phase 4).
//   pm2 start deploy/ecosystem.config.js && pm2 save && pm2 startup
// Values are NOT kept here. The API reads apps/api/.env (ConfigModule); the web app's
// NEXT_PUBLIC_API_URL is baked in at build time from apps/web/.env.local.
// Production variables (names only; purposes in docs/RUNBOOK.md §2):
//   API: NODE_ENV=production, PORT, DATABASE_URL, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET,
//        JWT_ACCESS_EXPIRES_IN, JWT_REFRESH_EXPIRES_IN, CORS_ORIGINS, TRUST_PROXY,
//        SWAGGER_ENABLED (optional), BUSINESS_* (optional), BACKUP_DIR, BACKUP_KEEP
//   Web: NEXT_PUBLIC_API_URL (build time)
module.exports = {
  apps: [
    {
      name: "bhini-api",
      cwd: "./apps/api",
      script: "dist/main.js",
      env: { NODE_ENV: "production", PORT: "4000" },
      instances: 1,
      autorestart: true,
      max_memory_restart: "512M",
      time: true,
    },
    {
      name: "bhini-web",
      cwd: "./apps/web",
      script: "node_modules/next/dist/bin/next",
      args: "start -p 5000 -H 127.0.0.1",
      env: { NODE_ENV: "production" },
      instances: 1,
      autorestart: true,
      max_memory_restart: "512M",
      time: true,
    },
  ],
};
