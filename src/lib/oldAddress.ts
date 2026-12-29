/* The redesign lived under /next/ until it replaced Classic (docs/decisions.md). vercel.json redirects those addresses,
   but browsers still hold some: "Continue where you left off", a course's last lesson, links in Kernel chats. This gives
   today's address for one, so they are recognised as the same page and open without a detour. Same rules as vercel.json. */
export function currentPath(path: string): string {
  const m = /^\/next(?:\/(.*))?$/.exec(path);
  if (!m) return path;
  const rest = m[1] ?? '';
  return `/${rest
    .replace(/^(physics|chemistry|biology|maths)\/papers(?=\/|$)/, 'papers/$1')
    .replace(/^(physics|chemistry|biology|maths)\/(topics|mock|bank|insights|resources)(?=\/|$)/, 'papers/$1/$2')}`;
}

/** The same for a link on this site, with its ?search and #hash. */
export function currentHref(href: string): string {
  const [, path, tail] = /^([^?#]*)(.*)$/s.exec(href)!;
  return currentPath(path) + tail;
}
