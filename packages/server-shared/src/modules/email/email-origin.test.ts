import { afterEach, describe, expect, it } from 'vitest';
import { env } from '../../lib/env.js';
import { emailBaseUrl } from './branding.js';

const original = { mode: env.NODE_ENV, links: env.VITE_LINKS_PRODESK_ORIGIN, server: env.SERVER_ORIGIN };
afterEach(() => {
  env.NODE_ENV = original.mode;
  env.VITE_LINKS_PRODESK_ORIGIN = original.links;
  env.SERVER_ORIGIN = original.server;
});

describe('emailBaseUrl in a hosted environment', () => {
  function hosted() {
    env.NODE_ENV = 'staging';
    env.SERVER_ORIGIN = 'https://api.prodesk.com';
    env.VITE_LINKS_PRODESK_ORIGIN = 'www.addey.example';
  }

  it('keeps the site the request came from when it is ours', () => {
    hosted();
    expect(emailBaseUrl('https://dashboard.prodesk.com')).toBe('https://dashboard.prodesk.com');
    expect(emailBaseUrl('https://www.addey.example')).toBe('https://www.addey.example');
  });

  it('never puts a forged site in an email', () => {
    hosted();
    for (const forged of [
      'https://evil.example',
      'https://prodesk.com.evil.example',
      'https://evilprodesk.com',
      'https://www.addey.example.evil.example',
      'https://www.addey.example@evil.example',
      'not a url',
    ]) {
      expect(emailBaseUrl(forged)).toBe('https://api.prodesk.com');
    }
  });
});
