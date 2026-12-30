const hexToBytes = (value: string) => {
  if (!value || value.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(value)) return null;
  return Uint8Array.from(value.match(/.{2}/g) || [], byte => parseInt(byte, 16));
};

export const createPasswordHash = async (password: string) => {
  const iterations = 120000;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const saltHex = Array.from(salt, byte => byte.toString(16).padStart(2, '0')).join('');
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const hash = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: new TextEncoder().encode(saltHex), iterations, hash: 'SHA-256' },
    key,
    512
  ));
  const hashHex = Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('');
  return `pbkdf2-sha256$${iterations}$${saltHex}$${hashHex}`;
};

export const verifyPasswordHash = async (password: string, encodedHash: string) => {
  try {
    const [algorithm, iterationsText, saltHex, expectedHex] = encodedHash.split('$');
    const iterations = Number(iterationsText);
    const expected = hexToBytes(expectedHex);
    if (algorithm !== 'pbkdf2-sha256' || !Number.isInteger(iterations) || iterations <= 0 || iterations > 1000000 || !saltHex || !expected) return false;

    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const actual = new Uint8Array(await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: new TextEncoder().encode(saltHex), iterations, hash: 'SHA-256' },
      key,
      expected.length * 8
    ));
    if (actual.length !== expected.length) return false;

    let difference = 0;
    for (let index = 0; index < actual.length; index++) difference |= actual[index] ^ expected[index];
    return difference === 0;
  } catch {
    return false;
  }
};