export type LicenseDuration = 'month' | 'year';

export interface LicenseKeyVerification {
  valid: boolean;
  duration?: LicenseDuration;
  error?: string;
  startDate?: Date;
  endDate?: Date;
}

const getTrimmedFingerprint = (fingerprint: string): string =>
  fingerprint.substring(5, fingerprint.length - 10);

const extractDateDigits = (
  rest: string,
  mode: LicenseDuration,
): { startDay: number; endDay: number; month: number; year: number; startDate: Date; endDate: Date } => {
  const digitCount = mode === 'month' ? 8 : 10;
  const digits: string[] = [];
  for (let index = 1; index < rest.length && digits.length < digitCount; index += 2) {
    digits.push(rest[index]);
  }

  if (digits.length < digitCount) {
    throw new Error('INVALID_LICENSE');
  }

  const startDay = Number(`${digits[0]}${digits[1]}`);
  const endDay = Number(`${digits[2]}${digits[3]}`);
  const month = Number(`${digits[4]}${digits[5]}`);
  const yearPart = mode === 'month'
    ? Number(`${digits[6]}${digits[7]}`)
    : Number(`${digits[6]}${digits[7]}${digits[8]}${digits[9]}`);
  const year = mode === 'month' ? 2000 + yearPart : yearPart;
  const startDate = new Date(year, month - 1, startDay);
  const endDate = new Date(year, month, 0);

  if (
    startDate.getFullYear() !== year ||
    startDate.getMonth() !== month - 1 ||
    startDate.getDate() !== startDay ||
    endDate.getFullYear() !== year ||
    endDate.getMonth() !== month - 1 ||
    endDate.getDate() !== endDay
  ) {
    throw new Error('INVALID_LICENSE_DATE');
  }

  return { startDay, endDay, month, year, startDate, endDate };
};

export function verifyLicenseKey(fingerprint: string, licenseKey: string): LicenseKeyVerification {
  if (!fingerprint || fingerprint.length < 16 || !licenseKey) {
    return { valid: false, error: 'INVALID_LICENSE' };
  }

  const trimmedFingerprint = getTrimmedFingerprint(fingerprint);
  const candidates: Array<{ mode: LicenseDuration; restLength: number }> = [
    { mode: 'month', restLength: trimmedFingerprint.length + 8 },
    { mode: 'year', restLength: trimmedFingerprint.length + 10 },
  ];

  for (const { mode, restLength } of candidates) {
    if (licenseKey.length <= restLength) continue;

    const rest = licenseKey.substring(licenseKey.length - restLength);
    const product = licenseKey.substring(0, licenseKey.length - restLength);
    const dateDigitCount = mode === 'month' ? 8 : 10;
    const fingerprintLength = restLength - dateDigitCount;
    let reconstructed = '';
    let restIndex = 0;

    for (let fingerprintIndex = 0; fingerprintIndex < fingerprintLength; fingerprintIndex += 1) {
      reconstructed += rest[restIndex];
      restIndex += 1;
      if (fingerprintIndex < dateDigitCount) restIndex += 1;
    }

    if (reconstructed !== trimmedFingerprint) continue;

    try {
      const parsed = extractDateDigits(rest, mode);
      const expectedProduct = parsed.startDay * parsed.endDay * parsed.month *
        (mode === 'month' ? parsed.year % 100 : parsed.year);

      if (String(expectedProduct) === product) {
        return {
          valid: true,
          duration: mode,
          startDate: parsed.startDate,
          endDate: parsed.endDate,
        };
      }
    } catch {
      continue;
    }
  }

  return { valid: false, error: 'INVALID_LICENSE' };
}
