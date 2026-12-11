import fs from 'node:fs';
import path from 'node:path';
import type { CommandRunner } from './adapters/index.ts';

type NodeInfo = { name: string; host: string };
type Service = { id: string; name: string; node: string; ownerTaskName?: string; ownerTask?: string; status?: string };
type Fleet = { nodes: Record<string, NodeInfo>; services: Service[] };
type Issue = { number: number; title: string; user: { login: string } | null; pull_request?: unknown };
type Request = { service: string; pc: string; address: string; start: string | null };

export function validateFixRequest(issue: Issue, fleet: Fleet): { request?: Request; reason?: string } {
  if (issue.user?.login !== 'Trollz1004') return { reason: 'author is not Trollz1004' };
  const match = /^Fix request: (.+) on (.+)$/.exec(issue.title);
  if (!match || match[1].trim() !== match[1] || match[2].trim() !== match[2] || /[\r\n]/.test(issue.title)) return { reason: 'title must be exactly Fix request: <service> on <pc>' };
  const nodes = Object.entries(fleet.nodes).filter(([, node]) => node.name === match[2]);
  if (nodes.length !== 1) return { reason: 'PC is not in the fleet map' };
  const [nodeId, node] = nodes[0];
  const services = fleet.services.filter(s => s.node === nodeId && (s.name === match[1] || s.id === match[1]));
  if (services.length !== 1) return { reason: 'service is not on that PC in the fleet map' };
  const service = services[0];
  const task = service.ownerTaskName || service.ownerTask || '';
  const start = !task || /unconfirmed/i.test(task) ? null : task;
  return { request: { service: service.name, pc: node.name, address: node.host, start } };
}

export function renderFixTicket(req: Request, number: number): string {
 return `# Fix service request ${number}\nlane: last-resort\nrepo: dream-online\n\nIssue #${number}: https://github.com/Trollz1004/dream-online/issues/${number}\nService: ${req.service}\nPC: ${req.pc}\nAddress: ${req.address}\nStart step: ${req.start ? `scheduled task ${req.start}` : 'not confirmed in fleet map'}\n\nCheck whether the service answers. If it does not, start it using the start step above; on T5500 only start its scheduled task over ssh. Confirm it answers, comment the result on the issue, and close the issue when fixed. If no start step is confirmed, find how it starts, propose one in a PR to ops/fleet/fleet-map.json, and say so on the issue. Change no system or security setting. For network binding, firewall rules, or similar changes, provide a script that prints by default and acts only with -Apply for Josh to run. Never wait on a background task. Stop inside 20 minutes.\n`;
}

type State = Record<string, { outcome: 'queued' | 'rejected'; comment: string; commented: boolean }>;
export async function pollFixRequests(options: { kitchenDir: string; repoRoot: string; run: CommandRunner }): Promise<void> {
 const { kitchenDir, repoRoot, run } = options;
 const api = async (args: string[]) => { const result = await run({ command: 'gh', args: ['api', ...args], cwd: repoRoot, timeoutMs: 30000 }); if (result.exitCode !== 0) throw new Error('fix request GitHub API call failed'); return result.stdout; };
 const login = JSON.parse(await api(['user'])) as { login: string };
 if (login.login !== 'Trollz1004') throw new Error('fix request GitHub account mismatch');
 const fleet = JSON.parse(fs.readFileSync(path.join(repoRoot, 'ops/fleet/fleet-map.json'), 'utf8')) as Fleet;
 const pages = JSON.parse(await api(['--paginate', '--slurp', 'repos/Trollz1004/dream-online/issues?state=open&labels=fix-request&per_page=100'])) as Issue[][];
 const statePath = path.join(kitchenDir, 'fix-requests-state.json');
 const state: State = fs.existsSync(statePath) ? JSON.parse(fs.readFileSync(statePath, 'utf8')) : {};
 const save = () => { const tmp = statePath + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(state, null, 2)); fs.renameSync(tmp, statePath); };
 for (const issue of pages.flat()) {
  if (issue.pull_request || !Number.isSafeInteger(issue.number) || issue.number < 1) continue;
  const key = String(issue.number);
  if (!state[key]) {
   const result = validateFixRequest(issue, fleet);
   const marker = `<!-- wheel-fix-request:${key} -->`;
   if (result.request) {
    const queued = path.join(kitchenDir, 'inbox', 'queued');
    fs.mkdirSync(queued, { recursive: true });
    const file = path.join(queued, `fix-request-${key}.md`);
    // Exclusive creation makes a retry safe if the process stops before saving state.
    try { fs.writeFileSync(file, renderFixTicket(result.request, issue.number), { flag: 'wx' }); } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error; }
    state[key] = { outcome: 'queued', comment: `Queued for the last-resort lane. ${marker}`, commented: false };
   } else state[key] = { outcome: 'rejected', comment: `Not taken: ${result.reason}. ${marker}`, commented: false };
   save();
  }
  if (!state[key].commented) {
   const comments = JSON.parse(await api(['--paginate', '--slurp', `repos/Trollz1004/dream-online/issues/${key}/comments?per_page=100`])) as Array<Array<{ body?: string; user?: { login?: string } }>>;
   if (!comments.flat().some(c => c.user?.login === 'Trollz1004' && c.body?.includes(`<!-- wheel-fix-request:${key} -->`))) await api(['--method', 'POST', `repos/Trollz1004/dream-online/issues/${key}/comments`, '-f', `body=${state[key].comment}`]);
   state[key].commented = true; save();
  }
 }
}

