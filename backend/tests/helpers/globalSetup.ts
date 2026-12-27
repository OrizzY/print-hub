import { execSync } from 'node:child_process';
import path from 'node:path';

export default function globalSetup(): void {
  const backendDir = path.resolve(__dirname, '../..');
  execSync('npx prisma db push --skip-generate --accept-data-loss', {
    cwd: backendDir,
    env: {
      ...process.env,
      DATABASE_URL: 'file:./test.db',
    },
    stdio: 'pipe',
  });
}
