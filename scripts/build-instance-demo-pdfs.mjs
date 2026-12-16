import { writeBundledInstanceDemoReports } from '../apps/backend/dist/lib/frontendInstanceMedia.js';

await writeBundledInstanceDemoReports(process.argv[2]);
