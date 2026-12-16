import { UserDirectoryEntry } from '../model/user-directory-entry.model';

export function conversationAuthor(user: UserDirectoryEntry | null | undefined, userId: number): string {
  const name = [user?.forename?.trim(), user?.surname?.trim()].filter(Boolean).join(' ')
    || user?.name?.trim() || '#' + userId;
  const organization = user?.organization?.trim();
  return organization ? `${name} (${organization})` : name;
}

/** IDs must remain exact when used as cursors or DOM targets. Reserve room for the exclusive cursor. */
export function conversationId(value: string | null): number | null {
  if (!value || !/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id < Number.MAX_SAFE_INTEGER ? id : null;
}
