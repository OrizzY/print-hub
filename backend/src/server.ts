import os from 'node:os';
import { app } from './app';
import { env } from './config/env';
import { seedIfEmpty } from './utils/seedDemo';

function getLanIpv4Addresses(): string[] {
  const interfaces = os.networkInterfaces();
  const ips: string[] = [];

  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family === 'IPv4' && !info.internal) {
        ips.push(info.address);
      }
    }
  }

  return ips;
}

async function start(): Promise<void> {
  // SQLite di hosting gratis bersifat ephemeral: seed akun demo bila DB kosong.
  try {
    await seedIfEmpty();
  } catch (err) {
    console.error('Auto-seed dilewati (DB belum siap?):', err);
  }

  app.listen(env.port, env.host, () => {
    console.log(`PrintHub API berjalan di:`);
    console.log(`  - Local  : http://localhost:${env.port}`);
    for (const ip of getLanIpv4Addresses()) {
      console.log(`  - Network: http://${ip}:${env.port}`);
    }
  });
}

void start();
