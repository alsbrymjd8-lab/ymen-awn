import { createContext, useContext } from 'react';
import type { AuthSession } from '../types';

export interface AgentShellContextValue {
  authChecked: boolean;
  hasAgentSession: boolean;
  session: AuthSession | null;
  actionRequiredCount: number;
  setActionRequiredCount: (count: number) => void;
  refreshSession: () => Promise<AuthSession | null>;
  signOutAgent: () => Promise<void>;
}

export const AgentShellContext = createContext<AgentShellContextValue | null>(null);

export function useAgentShell(): AgentShellContextValue {
  const ctx = useContext(AgentShellContext);
  if (!ctx) {
    throw new Error('useAgentShell must be used within AgentShell');
  }
  return ctx;
}
