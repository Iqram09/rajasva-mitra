import bcrypt from "bcryptjs";

const COST = 12;

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, COST);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

let dummyHash: Promise<string> | undefined;

/**
 * Compares against a throwaway hash so that a login for an unknown e-mail takes
 * about as long as one for a known e-mail (prevents account enumeration by timing).
 */
export async function burnPasswordCheck(plain: string): Promise<false> {
  dummyHash ??= bcrypt.hash("rajasva-mitra-timing-equaliser", COST);
  await bcrypt.compare(plain, await dummyHash);
  return false;
}
