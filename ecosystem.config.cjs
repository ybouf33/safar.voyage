module.exports = {
  apps: [
    {
      name: 'safar-api',
      script: 'npm',
      args: 'run start --workspace @safar/api',
      cwd: __dirname,
      instances: 1,
      autorestart: true,
      max_memory_restart: '512M',
      env: { NODE_ENV: 'production' },
    },
    {
      name: 'safar-web',
      script: 'npm',
      args: 'run start --workspace @safar/web',
      cwd: __dirname,
      instances: 1,
      autorestart: true,
      max_memory_restart: '512M',
      env: { NODE_ENV: 'production' },
    },
  ],
}
