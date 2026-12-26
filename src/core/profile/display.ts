/** Short label for the profile plate: two CJK characters, otherwise one Latin letter. */
export function avatarLabel(nickname?: string): string | undefined {
  const trimmed = nickname?.trim();
  if (!trimmed) return undefined;
  const chars = Array.from(trimmed);
  if (/[㐀-鿿]/.test(chars[0] ?? '')) return chars.slice(0, 2).join('');
  return chars[0].toUpperCase();
}
