import { validateEnv } from '@/config/env.validation';

const valid = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  JWT_SECRET: 'x'.repeat(32),
  CLIENT_URL: 'http://localhost:5173',
  SMTP_HOST: 'localhost',
  SMTP_PORT: '1025',
  SMTP_FROM: 'no-reply@example.test',
};

describe('validateEnv', () => {
  it('accepts a complete environment and returns it unchanged', () => {
    expect(validateEnv(valid)).toEqual(valid);
  });

  it('names every missing or invalid variable', () => {
    expect(() => validateEnv({ ...valid, JWT_SECRET: 'short', DATABASE_URL: 'mysql://x' })).toThrow(
      /JWT_SECRET[\s\S]*DATABASE_URL|DATABASE_URL[\s\S]*JWT_SECRET/,
    );
    expect(() => validateEnv({})).toThrow(/Invalid environment/);
  });

  it('requires the webhook secret once Stripe is configured', () => {
    expect(() => validateEnv({ ...valid, STRIPE_SECRET_KEY: 'sk_test_x' })).toThrow(/STRIPE_WEBHOOK_SECRET/);
    expect(validateEnv({ ...valid, STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: 'whsec_x' })).toBeDefined();
  });

  it('rejects an unknown NODE_ENV and a non-numeric port', () => {
    expect(() => validateEnv({ ...valid, NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
    expect(() => validateEnv({ ...valid, SMTP_PORT: 'abc' })).toThrow(/SMTP_PORT/);
  });
});
