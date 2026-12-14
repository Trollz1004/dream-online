// Words and paths that must not come back into a generated agent file or into this folder.
// Every pattern is built from fragments, so no file here holds a banned term itself.
// tests/house-spine.test.ts follows the same rule, and house-sync lints this file too.
const j = (...parts) => parts.join('');
const dotted = (...octets) => octets.join('\\.');

export default [
  {
    id: 'retired-node',
    pattern: j('sab', '(?:re|er)', 'tooth|(?<![\\d.])', dotted('192', '168', '0', '8'), '(?!\\d|\\.\\d)'),
    flags: 'i',
    why: 'That node is retired, and so is its address.',
  },
  { id: 'deleted-profile', pattern: j('NSFW', '[_\\- ]?', 'BOTS?'), flags: 'i', why: 'That profile was deleted and is not named.' },
  { id: 'old-drive', pattern: j('C:[\\\\/]+', 'DREAM(?![\\w-])'), flags: 'i', why: 'That old drive path no longer exists.' },
  {
    id: 'stale-clone',
    pattern: j('DREAM-', 'Engine(?!-runner|-wt)'),
    flags: '',
    why: 'Only the runner and worktree folders are live; the bare engine clone is stale.',
  },
  { id: 'retired-tool', pattern: j('\\b(?:Paper', 'clip|Mem', 'my)\\b'), flags: 'i', why: 'That tool is retired or was never installed.' },
  { id: 'old-name', pattern: j('\\bJAR', 'VIS\\b'), flags: 'i', why: 'The operator agent has another name now.' },
  { id: 'lapsed-domain', pattern: j('onlinerecycle', '\\.org'), flags: 'i', why: 'That domain lapsed; the live site ends in .net.' },
  {
    id: 'typed-user-folder',
    pattern: j('[A-Za-z]:[\\\\/]+Us', 'ers[\\\\/]+(?!%)[^\\\\/\\s`\'"]+|/Us', 'ers/[^/\\s`\'"]+|/ho', 'me/[^/\\s`\'"]+'),
    flags: '',
    why: 'A typed user folder name belongs in an environment variable such as %USERPROFILE%.',
  },
  {
    id: 'loopback-url',
    pattern: j('(?:https?|wss?)://(?:local', 'host|127', '\\.0\\.0\\.1|\\[::1\\])|\\b(?:local', 'host|127', '\\.0\\.0\\.1):\\d+|\\[::1\\]:\\d+'),
    flags: 'i',
    why: 'Reach services by their fleet-map address, never a loopback URL.',
  },
  {
    id: 'model-version',
    pattern: j('\\b(?:Opus|Sonnet|Haiku|Mythos)', '[ -]?\\d|\\bGemini', '[ -]\\d|\\bGPT', '-\\d'),
    flags: '',
    why: 'Model version numbers go stale; say what your own runtime says.',
  },
];
