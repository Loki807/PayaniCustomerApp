/**
 * Sri Lankan mobile numbers: accepts 0771234567, 771234567, +94 77 123 4567 or 0094..., and returns +94771234567.
 * Numbers that already carry another country code (diaspora payers) are kept as given, if they look valid.
 */
export function normalizePhone(input: string): string | null {
  const compact = input.replace(/[\s\-()]/g, '');
  if (compact === '') {
    return null;
  }

  let international: string;
  if (compact.startsWith('+')) {
    international = compact;
  } else if (compact.startsWith('00')) {
    international = `+${compact.slice(2)}`;
  } else if (/^0\d{9}$/.test(compact)) {
    international = `+94${compact.slice(1)}`;
  } else if (/^7\d{8}$/.test(compact)) {
    international = `+94${compact}`;
  } else {
    return null;
  }

  if (international.startsWith('+94')) {
    return /^\+947\d{8}$/.test(international) ? international : null;
  }

  return /^\+[1-9]\d{7,14}$/.test(international) ? international : null;
}

/** +94771234567 shown as 077 123 4567; other countries are shown as stored. */
export function displayPhone(e164: string): string {
  const match = /^\+94(\d{2})(\d{3})(\d{4})$/.exec(e164);
  return match ? `0${match[1]} ${match[2]} ${match[3]}` : e164;
}
