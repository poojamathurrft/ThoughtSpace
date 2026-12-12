import { seed } from './seed';
export default async function () { process.env.DATABASE_URL = process.env.E2E_DATABASE_URL ?? 'postgresql://postgres@localhost:5433/rft_e2e'; await seed(); }
