// Ambit3-family CustomModes names use UTF-8. Older Sommet builds could write Latin-9.
const LATIN9: Record<number, number> = {
  0xa4: 0x20ac, 0xa6: 0x0160, 0xa8: 0x0161, 0xb4: 0x017d,
  0xb8: 0x017e, 0xbc: 0x0152, 0xbd: 0x0153, 0xbe: 0x0178,
};

export interface SportModeName {
  Name: string;
  // Retain legacy bytes so a structural edit can re-encode an untouched name exactly.
  LegacyNameBytes?: number[];
}

export function decodeSportModeName(bytes: Uint8Array, offset: number, width: number): SportModeName {
  const field = bytes.subarray(offset, offset + width);
  let end = field.length;
  while (end > 0 && field[end - 1] === 0) end--;
  const name = field.subarray(0, end);
  try {
    return { Name: decodeURIComponent(escape(String.fromCharCode(...name))) };
  } catch {
    return {
      Name: Array.from(name, byte => String.fromCharCode(LATIN9[byte] ?? byte)).join(''),
      LegacyNameBytes: Array.from(name),
    };
  }
}

export function encodeSportModeName(name: string, maxBytes = Infinity): number[] {
  // Replace an isolated UTF-16 surrogate before encoding, as a UTF-8 encoder would.
  const binary = unescape(encodeURIComponent(name.replace(/[\ud800-\udfff]/gu, '\ufffd')));
  let end = Math.min(binary.length, maxBytes);
  // If the byte limit splits a character, step back to its leading byte.
  while (end > 0 && end < binary.length && (binary.charCodeAt(end) & 0xc0) === 0x80) end--;
  return Array.from(binary.slice(0, end), ch => ch.charCodeAt(0));
}
