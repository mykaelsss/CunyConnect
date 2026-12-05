import { useCallback, useEffect, useState } from 'react';

import type { CunyClient } from './client';
import { loadAnnouncements, loadClubRole, type ClubRole } from './club-tools';

/** The signed-in Student's place in a Club, or null while it loads or for a chat that isn't a Club Chat. */
export function useClubRole(db: CunyClient, clubId: string | null): ClubRole | null {
  const [role, setRole] = useState<ClubRole | null>(null);
  useEffect(() => {
    if (!clubId) return;
    let live = true;
    loadClubRole(db, clubId).then(
      (loaded) => live && setRole(loaded),
      () => live && setRole({ member: false, officerTitle: null, clubName: null }),
    );
    return () => {
      live = false;
    };
  }, [db, clubId]);
  return clubId ? role : null;
}

/** Announcement message ids for one Club, kept fresh for the chat's message menu. */
export function useAnnouncementIds(db: CunyClient, clubId: string | null) {
  const [ids, setIds] = useState<Set<string>>(new Set());
  const refresh = useCallback(() => {
    if (!clubId) return;
    loadAnnouncements(db, clubId)
      .then((list) => setIds(new Set(list.map((item) => item.messageId))))
      .catch(() => {});
  }, [db, clubId]);
  useEffect(refresh, [refresh]);
  return { ids, refresh };
}
