// pm2 process file for the customer website (TASK-17). Separate from ecosystem.config.js on purpose:
// OPS deploys and restarts without the shop, and the shop without OPS.
//   pm2 start deploy/shop.ecosystem.config.js && pm2 save
// Settings come from apps/shop/.env.local (names in apps/shop/.env.production.example; RUNBOOK §14).
// One instance only: the cache, the rate limits and the double-tap guard live in memory.
module.exports = {
  apps: [
    {
      name: "bhini-shop",
      cwd: "./apps/shop",
      script: "node_modules/next/dist/bin/next",
      args: "start -p 5100 -H 127.0.0.1",
      env: { NODE_ENV: "production" },
      instances: 1,
      autorestart: true,
      max_memory_restart: "512M",
      time: true,
    },
  ],
};
