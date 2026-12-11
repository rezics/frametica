import type { ManagerSnapshot, PluginManager, Preferences, PreferencesService } from '@frametica/contracts';
import { createContext, useContext } from 'react';

export type Draft = Partial<Pick<Preferences, 'appearance' | 'enabled' | 'options' | 'shortcuts'>>;
export type Translate = (english: string, chinese?: string) => string;
export interface Operation {
  title: string;
  description: string;
  action: string;
  run: () => Promise<void>;
}

interface Session {
  manager: PluginManager;
  snapshot: ManagerSnapshot;
  settings: PreferencesService;
  saved: Preferences;
  draft: Draft;
  edit: (patch: Draft) => void;
  busy: boolean;
  perform: (run: () => Promise<void>, message?: string) => void;
  confirm: (operation: Operation) => void;
  t: Translate;
  portal: HTMLElement;
}

export const ManagerContext = createContext<Session | null>(null);

export function useManager() {
  const session = useContext(ManagerContext);
  if (!session) throw new Error('The plugin manager is not open');
  return session;
}
