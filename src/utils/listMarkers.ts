import type { ListStyle } from '../types/exam';

const RU_ALPHABET = [
  'а', 'б', 'в', 'г', 'д', 'е', 'ж', 'з', 'и', 'к',
  'л', 'м', 'н', 'о', 'п', 'р', 'с', 'т', 'у', 'ф',
  'х', 'ц', 'ч', 'ш', 'щ', 'э', 'ю', 'я',
];

const EN_ALPHABET = 'abcdefghijklmnopqrstuvwxyz'.split('');

const ROMAN_NUMERALS: Array<[number, string]> = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];

export function toRomanNumeral(num: number): string {
  const n = Math.floor(num);
  if (!Number.isFinite(n) || n <= 0 || n >= 4000) {
    return String(Math.max(1, n || 1));
  }
  let rem = n;
  let result = '';
  for (const [value, symbol] of ROMAN_NUMERALS) {
    while (rem >= value) {
      result += symbol;
      rem -= value;
    }
  }
  return result;
}

function toAlphaMarker(indexOneBased: number, alphabet: string[]): string {
  const base = alphabet.length;
  let n = Math.max(1, Math.floor(indexOneBased));
  let out = '';
  while (n > 0) {
    n -= 1;
    out = alphabet[n % base] + out;
    n = Math.floor(n / base);
  }
  return out;
}

export function isOrderedListStyle(style?: ListStyle): boolean {
  return (
    style === 'decimal' ||
    style === 'decimal-paren' ||
    style === 'roman' ||
    style === 'alpha-ru' ||
    style === 'alpha-en'
  );
}

export function formatListMarker(style: ListStyle, index: number, start = 1): string {
  const safeStart = Number.isFinite(start) && start >= 1 ? Math.floor(start) : 1;
  const num = safeStart + Math.max(0, Math.floor(index));

  switch (style) {
    case 'disc':
      return '•';
    case 'dash':
      return '-';
    case 'decimal':
      return `${num}.`;
    case 'decimal-paren':
      return `${num})`;
    case 'roman':
      return `${toRomanNumeral(num)}.`;
    case 'alpha-ru':
      return `${toAlphaMarker(num, RU_ALPHABET)})`;
    case 'alpha-en':
      return `${toAlphaMarker(num, EN_ALPHABET)})`;
    case 'check':
      return '✓';
    default:
      return '•';
  }
}
