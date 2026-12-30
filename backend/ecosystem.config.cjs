module.exports = {
  apps: [
    {
      name: "fast2care-api",
      cwd: "/var/www/fast2care/backend",
      script: "dist/server.js",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      max_memory_restart: "300M",
      env: {
        NODE_ENV: "production",
        PORT: 5006,
      },
    },
  ],
};
