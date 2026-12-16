import { createContext, useContext } from 'react';
import type { Clock } from '../domain/clock';
import type { ProfileEnvelope } from '../domain/types';
import type { LoadIssue, ProfileRepository, WriteResult } from '../data/profileRepository';
import type { MigrationReport } from '../data/migrations';

export type Notice = { id: string; kind: 'error' | 'info'; text: string };

export interface AppState {
  repo: ProfileRepository;
  clock: Clock;
  tabId: string;
  envelope: ProfileEnvelope | null;
  issues: LoadIssue[];
  migration: MigrationReport;
  notices: Notice[];
  dismissNotice(id: string): void;
  pushNotice(n: Omit<Notice, 'id'>): void;
  selectProfile(profileId: string | null): void;
  /** כל שינוי בנתוני הפרופיל עובר כאן: קריאה עדכנית מהאחסון → שינוי → שמירה. */
  update(mutate: (env: ProfileEnvelope) => void, opts?: { eventId?: string }): WriteResult | null;
  refresh(): void;
}

export const AppContext = createContext<AppState | null>(null);

export function useApp(): AppState {
  const v = useContext(AppContext);
  if (!v) throw new Error('useApp outside AppProvider');
  return v;
}
