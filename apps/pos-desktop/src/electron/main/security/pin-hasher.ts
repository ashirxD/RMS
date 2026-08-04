import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

/**
 * Hashing for staff PINs.
 *
 * Sprint 2 is not the authentication sprint, but it seeds a user — and a
 * commercial product must not write a credential in plaintext even once, even
 * as sample data, because that row survives into production installations.
 *
 * scrypt from `node:crypto`: memory-hard, no dependency, and synchronous, which
 * matches the rest of the data stack.
 */
export interface PinHasher {
  hash(pin: string): { hash: string; salt: string };
  verify(pin: string, hash: string, salt: string): boolean;
}

const SALT_BYTES = 16;
const KEY_BYTES = 64;
/** Cost parameters. N must be a power of two; these are the Node defaults' scale. */
const SCRYPT_OPTIONS = { N: 16_384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 } as const;

export function createPinHasher(): PinHasher {
  function derive(pin: string, salt: string): Buffer {
    return scryptSync(pin.normalize('NFKC'), salt, KEY_BYTES, SCRYPT_OPTIONS);
  }

  return {
    hash(pin: string): { hash: string; salt: string } {
      const salt = randomBytes(SALT_BYTES).toString('hex');
      return { hash: derive(pin, salt).toString('hex'), salt };
    },

    verify(pin: string, hash: string, salt: string): boolean {
      const expected = Buffer.from(hash, 'hex');
      const actual = derive(pin, salt);
      // Constant-time: a length-varying or short-circuiting compare leaks the
      // prefix of a valid hash to an attacker who can time the call.
      return expected.length === actual.length && timingSafeEqual(expected, actual);
    },
  };
}
