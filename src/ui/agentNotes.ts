import { AgentMemoryEntry, INITIAL_MEMORY_ENTRIES } from '../engine/studioConfig.ts';

/**
 * The notes the AIs wrote for themselves are kept as written, but they are working notes, not
 * something a player should read. They show only when the address has ?agentNotes=1.
 */
export function showAgentNotes(
  search: string = typeof window === 'undefined' ? '' : window.location.search
): boolean {
  return new URLSearchParams(search).get('agentNotes') === '1';
}

const AGENT_NOTE_IDS = new Set(INITIAL_MEMORY_ENTRIES.map((entry) => entry.id));

/** The notes a player may see, copy or export. */
export function visibleNotes(
  entries: AgentMemoryEntry[],
  showAll: boolean = showAgentNotes()
): AgentMemoryEntry[] {
  return showAll ? entries : entries.filter((entry) => !AGENT_NOTE_IDS.has(entry.id));
}
