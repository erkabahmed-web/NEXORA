const PASSWORD_HASH_ITERATIONS = 310000;
const MIN_SUPPORTED_ITERATIONS = 100000;
const MAX_SUPPORTED_ITERATIONS = 500000;

function toHex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

function fromHex(value) {
  if (typeof value !== 'string' || value.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(value)) return null;
  return Uint8Array.from(value.match(/.{2}/g), byte => parseInt(byte, 16));
}

function getCrypto() {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.subtle || !cryptoApi?.getRandomValues) {
    throw new Error('Secure password hashing is unavailable in this browser.');
  }
  return cryptoApi;
}

export async function createPasswordCredential(password) {
  if (typeof password !== 'string' || password.length < 8) {
    throw new RangeError('Password must contain at least 8 characters.');
  }

  const cryptoApi = getCrypto();
  const salt = cryptoApi.getRandomValues(new Uint8Array(16));
  const key = await cryptoApi.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const hash = await cryptoApi.subtle.deriveBits({
    name: 'PBKDF2',
    salt,
    iterations: PASSWORD_HASH_ITERATIONS,
    hash: 'SHA-256'
  }, key, 256);

  return {
    passwordHash: toHex(new Uint8Array(hash)),
    passwordSalt: toHex(salt),
    passwordIterations: PASSWORD_HASH_ITERATIONS
  };
}

export async function verifyPassword(password, user) {
  if (typeof password !== 'string' || !user) return false;
  if (!user.passwordHash || !user.passwordSalt) {
    return typeof user.password === 'string' && user.password === password;
  }

  const iterations = Number(user.passwordIterations);
  const expectedHash = fromHex(user.passwordHash);
  const salt = fromHex(user.passwordSalt);
  if (!Number.isInteger(iterations) || iterations < MIN_SUPPORTED_ITERATIONS ||
    iterations > MAX_SUPPORTED_ITERATIONS || !expectedHash || expectedHash.length !== 32 ||
    !salt || salt.length !== 16) return false;

  const cryptoApi = getCrypto();
  const key = await cryptoApi.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const actualHash = new Uint8Array(await cryptoApi.subtle.deriveBits({
    name: 'PBKDF2',
    salt,
    iterations,
    hash: 'SHA-256'
  }, key, 256));

  let difference = 0;
  for (let index = 0; index < expectedHash.length; index += 1) {
    difference |= expectedHash[index] ^ actualHash[index];
  }
  return difference === 0;
}
