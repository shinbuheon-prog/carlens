// robots.txt check for a single ARTICLE fetch (05 §1: robots 준수, 우회 금지).
// Groups are matched by product token (case-insensitive); the most specific group wins, then "*".
// Inside a group the longest matching Allow/Disallow path wins; Allow wins a tie. "*" and "$" are supported.

type Rule = { allow: boolean; path: string };

function parseGroups(txt: string): Map<string, Rule[]> {
  const groups = new Map<string, Rule[]>();
  let agents: string[] = [];
  let lastWasAgent = false;
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) continue;
    const i = line.indexOf(':');
    if (i < 0) continue;
    const key = line.slice(0, i).trim().toLowerCase();
    const value = line.slice(i + 1).trim();
    if (key === 'user-agent') {
      if (!lastWasAgent) agents = [];
      agents.push(value.toLowerCase());
      for (const a of agents) if (!groups.has(a)) groups.set(a, []);
      lastWasAgent = true;
    } else if (key === 'allow' || key === 'disallow') {
      lastWasAgent = false;
      if (key === 'disallow' && value === '') continue; // "Disallow:" = allow all
      for (const a of agents) groups.get(a)!.push({ allow: key === 'allow', path: value });
    } else {
      lastWasAgent = false;
    }
  }
  return groups;
}

function toRegex(path: string): RegExp {
  const anchored = path.endsWith('$');
  const body = (anchored ? path.slice(0, -1) : path).split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
  return new RegExp(`^${body}${anchored ? '$' : ''}`);
}

export function robotsAllows(robotsTxt: string, userAgent: string, pathWithQuery: string): boolean {
  const groups = parseGroups(robotsTxt);
  const token = userAgent.split('/')[0]!.toLowerCase();
  const name = [...groups.keys()].filter((a) => a !== '*' && token.startsWith(a)).sort((a, b) => b.length - a.length)[0];
  const rules = groups.get(name ?? '*') ?? [];
  let best: Rule | null = null;
  for (const r of rules) {
    if (!toRegex(r.path).test(pathWithQuery)) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
  }
  return best ? best.allow : true;
}
