import crypto from 'node:crypto';

export function generatePickupCode(): string {
  const num = crypto.randomInt(1000, 10000);
  return `PH-${num}`;
}
