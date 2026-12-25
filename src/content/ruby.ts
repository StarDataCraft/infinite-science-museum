/** Furigana markup: {漢字|かんじ}. */
const RE = /\{([^|{}]+)\|([^|{}]+)\}/g;
export type Piece = string | { base: string; kana: string };

export function parseRuby(s: string): Piece[] {
  const out: Piece[] = [];
  let i = 0;
  for (const m of s.matchAll(RE)) {
    if (m.index > i) out.push(s.slice(i, m.index));
    out.push({ base: m[1], kana: m[2] });
    i = m.index + m[0].length;
  }
  if (i < s.length) out.push(s.slice(i));
  return out;
}
/** Text as printed, without readings. */
export const plainText = (s: string) => s.replace(RE, '$1');
/** Text as read aloud, so speech never has to guess a reading. */
export const reading = (s: string) => s.replace(RE, '$2');
