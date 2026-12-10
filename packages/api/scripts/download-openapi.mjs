// Saves the OpenAPI documents of the running services into openapi/, ready for `pnpm api:generate`.
// Start the backend first (Aspire AppHost, or `dotnet run` per service in Development).
// Override the service addresses with IDENTITY_URL, FLEET_URL, TRIP_URL, BOOKING_URL, PAYMENT_URL, TRACKING_URL and
// NOTIFICATION_URL.
import { writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const services = {
  identity: process.env.IDENTITY_URL ?? 'http://localhost:5101',
  fleet: process.env.FLEET_URL ?? 'http://localhost:5102',
  trip: process.env.TRIP_URL ?? 'http://localhost:5103',
  booking: process.env.BOOKING_URL ?? 'http://localhost:5104',
  payment: process.env.PAYMENT_URL ?? 'http://localhost:5105',
  tracking: process.env.TRACKING_URL ?? 'http://localhost:5106',
  notification: process.env.NOTIFICATION_URL ?? 'http://localhost:5107',
};

let failed = false;
for (const [name, baseUrl] of Object.entries(services)) {
  const url = `${baseUrl}/swagger/v1/swagger.json`;
  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const document = await response.json();
    await writeFile(join(root, 'openapi', `${name}.json`), `${JSON.stringify(document, null, 2)}\n`);
    console.log(`openapi/${name}.json <- ${url}`);
  } catch (error) {
    failed = true;
    console.error(
      `${name}: could not read ${url} (${error.message}). Is the service running in Development?`,
    );
  }
}

process.exitCode = failed ? 1 : 0;
