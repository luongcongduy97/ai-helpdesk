import { config } from "dotenv";

/**
 * Load environment variables for scripts and tests that run outside Next.js.
 * Next.js loads .env files itself; this mirrors its order for local tooling.
 */
export function loadEnv(): void {
  config({ path: [".env.local", ".env"], quiet: true });
}

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable ${name}. See .env.example.`);
  }
  return value;
}
