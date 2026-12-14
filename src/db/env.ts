import { config } from "dotenv";

/**
 * Load environment variables for scripts and tests that run outside Next.js.
 * Next.js loads .env files itself; this mirrors its order for local tooling.
 * Set ENV_FILE to use another file instead, e.g. `ENV_FILE=.env.neon pnpm db:migrate`
 * to run against the hosted database (all .env* files are git-ignored).
 */
export function loadEnv(): void {
  const file = process.env.ENV_FILE;
  if (file) {
    const result = config({ path: file, quiet: true, override: true });
    if (result.error) {
      throw new Error(`Could not read ENV_FILE ${file}: ${result.error.message}`);
    }
    return;
  }
  config({ path: [".env.local", ".env"], quiet: true });
}

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable ${name}. See .env.example.`);
  }
  return value;
}
