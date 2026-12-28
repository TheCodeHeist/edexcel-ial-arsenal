"""Matches a YouTube channel's whole-paper walkthroughs (one video, or one per section, for a whole past paper) to the
site's papers, and adds them to registry/<subject>/walkthroughs.json under "whole" (issue #11). Any channel, any
subject: the maker is given on the command line, and that maker's earlier whole-paper entries are replaced, so a
re-run picks up new videos without touching anyone else's.

Videos that work through one question at a time go in "papers" instead (pipeline/walkthroughs.py, Maths).

The title has to name the unit ("Unit 4", "Unit 3A", "WPH14", "WCH11/01A") and the series ("January 2025",
"May 2024"); "A" after the unit, "Version A" or "/01A" means the series' second paper; "Section A" means the video
covers that section only. A video is left out when:
  - its title is for another course (IGCSE, GCSE, OxfordAQA, the UK A level's "Paper 1/2/3", the old spec) or
    is not a walkthrough (a practice paper, a comparison with ChatGPT)
  - it is for a paper the site doesn't have
Every match is printed with its title, to be checked by hand before committing.

Run from the repo root, with the channel's video list from yt-dlp:
  yt-dlp --flat-playlist --print "%(id)s\t%(duration)s\t%(title)s" https://www.youtube.com/@<channel>/videos > videos.tsv
  python3 pipeline/paper_walkthroughs.py <subject> <maker key> "<channel name>" <channel url> videos.tsv
Stdlib only."""
import collections
import json
import os
import re
import sys

PREFIX = {'chemistry': 'WCH1', 'physics': 'WPH1', 'biology': 'WBI1'}
MONTH = {'january': '01', 'may': '06', 'june': '06', 'october': '10', 'november': '10'}
OTHER = re.compile(r'igcse|\bgcse|oxfordaqa|modular|old spec|\b6PH|\b[89]PH0|practice paper|chatgpt|review|'
                   r'(?:AS|A[ -]Level) Physics Paper|Physics A Level Paper', re.I)
COMMENT = ("Videos that work through one past-paper question, by paper id and question number ('papers'), and videos "
           "that work through a whole paper or one section of it ('whole'), shown on the paper and in course lessons. "
           "Matched from the makers' own video titles by pipeline/walkthroughs.py and pipeline/paper_walkthroughs.py, "
           "then checked by hand; 'title' is the maker's own title or description, kept for checking. 'part' says "
           "which parts or section a video covers when it covers only some. Issue #11.")


def parse(title, prefix):
    """(paper id, section or '') from a video title, or (None, reason)."""
    if OTHER.search(title):
        return None, 'another course, or not a walkthrough'
    code = re.search(rf'\b{prefix}(\d)(?:\s*/\s*0?1\s*(A)?)?\b', title)
    unit = re.search(r'\bUnit\s*(\d)\s*(A)?\b', title, re.I)
    if not (code or unit):
        return None, 'no unit'
    n, a = (code or unit).groups()
    if code and unit and code.group(1) != unit.group(1):
        return None, 'unit and code disagree'
    a = a or (code and code.group(2)) or (unit and unit.group(2)) or re.search(r'version A\b|\(A\)', title, re.I)
    d = re.search(r'\b(january|may|june|october|november)\b\s*/?\s*(?:june\s*)?(20\d\d)', title, re.I)
    if not d:
        return None, 'no series'
    pid = f"{prefix}{n}_{d.group(2)}_{MONTH[d.group(1).lower()]}{'_A' if a else ''}"
    sec = re.search(r'\bSection ([A-C])\b', title)
    return (pid, f'Section {sec.group(1)}' if sec else ''), None


def main(subject, key, name, url, tsv):
    prefix, papers_dir, out = PREFIX[subject], f'registry/{subject}/papers', f'registry/{subject}/walkthroughs.json'
    on_site = {f[:-5] for f in os.listdir(papers_dir)}
    found, skipped = collections.defaultdict(list), collections.Counter()
    for line in open(tsv, encoding='utf-8'):
        vid, _, title = line.rstrip('\n').split('\t', 2)
        got, why = parse(title, prefix)
        if not got:
            skipped[why] += 1
            continue
        pid, part = got
        if pid not in on_site:
            skipped['not on the site'] += 1
            print(f'  not on the site: {pid}  {title}')
            continue
        found[pid].append({'video': vid, **({'part': part} if part else {}), 'by': key, 'title': title.strip()})

    data = json.load(open(out, encoding='utf-8')) if os.path.exists(out) else {'makers': {}, 'papers': {}}
    data['$comment'] = COMMENT
    data['makers'][key] = {'name': name, 'url': url}
    whole = {p: [v for v in vs if v['by'] != key] for p, vs in data.get('whole', {}).items()}
    for pid, vs in found.items():
        whole.setdefault(pid, []).extend(sorted(vs, key=lambda v: v.get('part', '')))
    data['whole'] = {p: whole[p] for p in sorted(whole) if whole[p]}
    ordered = {'$comment': data['$comment'], 'makers': data['makers'], 'papers': data.get('papers', {}), 'whole': data['whole']}
    with open(out, 'w', encoding='utf-8') as f:
        f.write(json.dumps(ordered, indent=1, ensure_ascii=False) + '\n')
    print(f"{len(found)} papers, {sum(map(len, found.values()))} videos. Left out: {dict(skipped)}")
    for pid in sorted(found):
        for v in found[pid]:
            print(f"  {pid:18} {v.get('part', ''):10} {v['title']}")
    twice = [p for p, vs in found.items() if len({v.get('part', '') for v in vs}) < len(vs)]
    if twice:
        print('More than one video for the same paper (check they are not repeats):', *twice)


if __name__ == '__main__':
    main(*sys.argv[1:6])
