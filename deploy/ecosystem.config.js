// LEAP marketplace -- the two running programs, kept alive by pm2 (restart on crash and on reboot).
//   pm2 start deploy/ecosystem.config.js && pm2 save
// One API process: the sign-in limits and the two-step counters live in its memory (several processes need Redis first).
module.exports = {
  apps: [
    {
      name: 'leap-api',
      cwd: '/srv/leap/app/services/api',
      script: '/srv/leap/app/deploy/start-api.sh',
      interpreter: 'bash',
      instances: 1,
      max_memory_restart: '1500M',
      out_file: '/var/log/leap/api.out.log',
      error_file: '/var/log/leap/api.err.log',
      time: true,
      kill_timeout: 10000,
    },
    {
      name: 'leap-storefront',
      cwd: '/srv/leap/app/apps/web-storefront',
      script: 'node_modules/next/dist/bin/next',
      args: 'start -p 3000 -H 127.0.0.1',
      env: { NODE_ENV: 'production', NEXT_PUBLIC_API_BASE_URL: 'https://api.leapautoparts.com' },      // patch-image-sizes: next.config.ts reads it at start too
      instances: 1,
      max_memory_restart: '1200M',
      out_file: '/var/log/leap/storefront.out.log',
      error_file: '/var/log/leap/storefront.err.log',
      time: true,
    },
  ],
};
