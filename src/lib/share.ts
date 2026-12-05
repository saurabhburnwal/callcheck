/**
 * Reads text shared into the installed app through the Web Share Target API
 * (manifest `share_target`, GET with `title`, `text` and `url` params).
 *
 * Apps fill these fields differently: WhatsApp and SMS usually send only `text`,
 * browsers send `title` + `url`, and some apps repeat the link in both `text`
 * and `url`. Parts already contained in another part are dropped, so the user
 * sees each piece once.
 */
export function sharedTextFromSearch(search: string, maxLength: number): string {
  const params = new URLSearchParams(search);
  const parts: string[] = [];

  for (const key of ['title', 'text', 'url']) {
    const value = params.get(key)?.trim();
    if (!value || parts.some((part) => part.includes(value))) continue;
    // A longer part replaces shorter ones it already contains.
    for (let i = parts.length - 1; i >= 0; i -= 1) {
      if (value.includes(parts[i])) parts.splice(i, 1);
    }
    parts.push(value);
  }

  return parts.join('\n').slice(0, maxLength);
}
