const LOWERCASE_CONNECTORS = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);

function normalizeWhitespace(value: string | null | undefined) {
  return (value ?? '').trim().replace(/\s+/gu, ' ');
}

function uppercaseFirstLetter(value: string) {
  const letters = Array.from(value);
  const index = letters.findIndex((character) => /\p{L}/u.test(character));
  if (index < 0) return value;
  letters[index] = letters[index].toLocaleUpperCase('pt-BR');
  return letters.join('');
}

function formatNamePart(value: string) {
  if (!value) return value;
  const upper = value.toLocaleUpperCase('pt-BR');
  const lower = value.toLocaleLowerCase('pt-BR');
  const letters = Array.from(value).filter((character) => /\p{L}/u.test(character));
  const firstLetter = letters[0];
  const isMixedCase = value !== upper && value !== lower;
  const intentionalLowercasePrefix = firstLetter === firstLetter?.toLocaleLowerCase('pt-BR')
    && !/[’'-]/u.test(value)
    && letters.length >= 3
    && letters[1] === letters[1]?.toLocaleUpperCase('pt-BR')
    && letters.slice(2).every((letter) => letter === letter.toLocaleLowerCase('pt-BR'));
  const intentionalInitialism = firstLetter === firstLetter?.toLocaleLowerCase('pt-BR')
    && !/[’'-]/u.test(value)
    && letters.length >= 3
    && letters.slice(1).every((letter) => letter === letter.toLocaleUpperCase('pt-BR'));
  if (isMixedCase && (firstLetter === firstLetter?.toLocaleUpperCase('pt-BR') || intentionalLowercasePrefix || intentionalInitialism)) return value;
  if (value === upper && value.length <= 3) return value;
  return lower.replace(/(^|[’'-])(\p{L})/gu, (_match, separator: string, letter: string) => `${separator}${letter.toLocaleUpperCase('pt-BR')}`);
}

function formatWord(value: string) {
  return value.split('-').map(formatNamePart).join('-');
}

export function formatFullName(value: string | null | undefined) {
  const parts = normalizeWhitespace(value).split(' ').filter(Boolean);
  if (!parts.length) return '';
  return parts.map((part, index) => {
    const normalized = part.toLocaleLowerCase('pt-BR');
    if (index > 0 && index < parts.length - 1 && LOWERCASE_CONNECTORS.has(normalized)) return normalized;
    return formatWord(part);
  }).join(' ');
}

function significantNameIndexes(parts: string[]) {
  const indexes: number[] = [];
  parts.forEach((part, index) => {
    if (!LOWERCASE_CONNECTORS.has(part.toLocaleLowerCase('pt-BR'))) indexes.push(index);
  });
  return indexes;
}

function shortNameWithoutPeers(formattedName: string) {
  const parts = formattedName.split(' ').filter(Boolean);
  const significantIndexes = significantNameIndexes(parts);
  if (significantIndexes.length < 2) return formattedName;
  return parts.slice(0, significantIndexes[1] + 1).join(' ');
}

export function formatShortName(value: string | null | undefined, peers?: readonly (string | null | undefined)[]) {
  const formattedName = formatFullName(value);
  if (!formattedName) return '';
  const shortName = shortNameWithoutPeers(formattedName);
  if (!peers?.length) return shortName;
  const normalizedShortName = shortName.toLocaleLowerCase('pt-BR');
  const collidingPeers = peers.filter((peer) => {
    const formattedPeer = formatFullName(peer);
    return formattedPeer && shortNameWithoutPeers(formattedPeer).toLocaleLowerCase('pt-BR') === normalizedShortName;
  });
  return collidingPeers.length > 1 ? formattedName : shortName;
}

export function getInitials(value: string | null | undefined) {
  const parts = formatFullName(value).split(' ').filter(Boolean);
  const significantIndexes = significantNameIndexes(parts);
  const initials = significantIndexes.slice(0, 2).map((index) => {
    const firstLetter = Array.from(parts[index]).find((character) => /\p{L}/u.test(character));
    return firstLetter?.toLocaleUpperCase('pt-BR') ?? '';
  }).join('');
  return initials || '?';
}
