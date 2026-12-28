"""Matches a YouTube channel's past-paper walkthrough videos to the site's Maths questions, and writes
registry/maths/walkthroughs.json (shown on each question in the redesign; issue #11).

Each video's own title says which question it works through, such as
"WMA11/01, (Edexcel), IAL, P1, June 2024, Q8a,b Integration". From that it takes the unit, the series, whether it is
the series' second (A) paper, the question number and any parts. A video is left out when:
  - its unit code and its P1/M1/S1 label disagree (one of them is wrong)
  - it is for a paper the site doesn't have, or a question the paper doesn't have
  - it is a clarification, an "unused" paper, or a series' "(R)" paper
  - it is in EXCLUDE (checked by hand)
Then it compares each title's topic words with the question's text and spec points, and lists every video with no
word in common, to be checked by hand before committing.

Run from the repo root, with the channel's video list from yt-dlp:
  yt-dlp --flat-playlist --print "%(id)s\t%(duration)s\t%(title)s" https://www.youtube.com/@MrHassaansMathsChannel/videos > videos.tsv
  python3 pipeline/walkthroughs.py videos.tsv
Stdlib only."""
import collections
import json
import os
import re
import sys

MAKERS = {"hassaan": {"name": "Mr Hassaan's Maths Channel", "url": "https://www.youtube.com/@MrHassaansMathsChannel"}}
LABEL = {'WMA11': 'P1', 'WMA12': 'P2', 'WMA13': 'P3', 'WMA14': 'P4', 'WME01': 'M1', 'WME02': 'M2', 'WME03': 'M3',
         'WST01': 'S1', 'WST02': 'S2', 'WST03': 'S3', 'WFM01': 'FP1', 'WFM02': 'FP2', 'WFM03': 'FP3'}
MONTH = {'jan': '01', 'may': '06', 'jun': '06', 'oct': '10'}
# Videos whose title names a different topic from the question on our paper (checked 2026-12-28).
EXCLUDE = {'WMA13_2025_06_A': {'7'}}
PAPERS = 'registry/maths/papers'
OUT = 'registry/maths/walkthroughs.json'
COMMENT = ("Videos that work through one past-paper question, by paper id and question number, shown on that question "
           "in the redesign. Matched from the makers' own video titles by pipeline/walkthroughs.py, then checked "
           "against the question's text and spec points; 'title' is the maker's own description, kept for checking. "
           "'part' says which parts a video covers when a question is split over several. Issue #11.")


def parse(title):
    """(paper id, question number, parts, topic words) from a video title, or (None, reason)."""
    m = re.match(r'\s*(W(?:MA1[1-4]|ME0[1-3]|ST0[1-3]|FM0[1-3]))(?:\s*[/ ]\s*0?1\b)?(.*)', title)
    if not m:
        return None, 'not a unit'
    unit, rest = m.groups()
    named = set(re.findall(r'\b((?:P|M|S|FP)[1-4])\b', rest[:40]))
    if named and named != {LABEL[unit]}:
        return None, 'unit and label disagree'
    if re.search(r'clarification|unused', rest, re.I):
        return None, 'clarification or unused paper'
    d = re.search(r'\b(jan|may|jun|oct)[a-z]*\s*(20\d\d)\s*(\((?:A|R)\))?', rest, re.I)
    if not d:
        return None, 'no series'
    pid = f"{unit}_{d.group(2)}_{MONTH[d.group(1).lower()]}"
    if d.group(3):
        if d.group(3).upper() != '(A)':
            return None, '(R) paper'
        pid += '_A'
    q = re.search(r'\bQ\s*(\d+)', rest[d.end():])
    if not q:
        return None, 'no question number'
    tail, parts = rest[d.end() + q.end():], []
    while (p := re.match(r'[\s,&]*\(?((?:[a-h]-[a-h])|iv|v|i{1,3}|[a-h])\)?(?=[\s,&(]|$)', tail)):
        parts.append(p.group(1))
        tail = tail[p.end():]
    return (pid, q.group(1), ', '.join(f'({x})' for x in parts), re.sub(r'\s+', ' ', tail).strip(' ,')), None


def words(s):
    stop = set('the and of a an to in on with using method methods equation equations eqn graphs graph finding find given part'.split())
    return {w[:5] for w in re.findall(r'[a-z]{4,}', s.lower()) if w not in stop}


def main(tsv, maker='hassaan'):
    on_site = {f[:-5] for f in os.listdir(PAPERS)}
    found, skipped = collections.defaultdict(lambda: collections.defaultdict(list)), collections.Counter()
    for line in open(tsv, encoding='utf-8'):
        vid, _, title = line.rstrip('\n').split('\t', 2)
        got, why = parse(title)
        if not got:
            skipped[why] += 1
            continue
        pid, n, part, topic = got
        if pid not in on_site or n in EXCLUDE.get(pid, ()):
            skipped['not on the site, or excluded'] += 1
            continue
        found[pid][n].append({'video': vid, 'part': part, 'title': topic, 'edited': 'edited' in title.lower()})

    topics = json.load(open('registry/maths/topics.json', encoding='utf-8'))
    spec = {p['id']: f"{g['title']} {p['short']} {p['text']}" for u in topics['units'] for g in u['groups'] for p in g['points']}
    papers, suspects = {}, []
    for pid in sorted(found):
        paper = json.load(open(f'{PAPERS}/{pid}.json', encoding='utf-8'))
        qs = {str(q['number']): q for q in paper['questions']}
        out = {}
        for n in sorted(found[pid], key=int):
            if n not in qs:
                skipped['question not on the paper'] += 1
                continue
            vids = found[pid][n]
            # A re-upload marked "edited" replaces the original of the same part; exact repeats are dropped.
            redone = {v['part'] for v in vids if v['edited']}
            vids = [v for v in vids if v['edited'] or v['part'] not in redone]
            seen, keep = set(), []
            for v in vids:
                k = (v['part'], re.sub(r'[^a-z]', '', v['title'].lower())[:25])
                if k not in seen:
                    seen.add(k)
                    keep.append({'video': v['video'], **({'part': v['part']} if v['part'] else {}), 'by': maker, 'title': v['title']})
            # Parts in the question's order; videos that name no part (the whole question) first.
            order = lambda v: (bool(v.get('part')), ['i', 'ii', 'iii', 'iv', 'v'].index(m.group(1)) if (m := re.match(r'\((i{1,3}|iv|v)\)', v.get('part', ''))) else v.get('part', ''))
            keep.sort(key=lambda v: (order(v)[0], str(order(v)[1]).zfill(3)))
            q = qs[n]
            text = ' '.join((p.get('text') or '') + ' ' + ' '.join(spec.get(t, '') for t in p.get('topics', [])) for p in q['parts'])
            suspects += [f"{pid} Q{n}: {v['title']}" for v in keep if words(v['title']) and not words(v['title']) & words(text)]
            out[n] = keep
        if out:
            papers[pid] = out
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write(json.dumps({'$comment': COMMENT, 'makers': MAKERS, 'papers': papers}, indent=1, ensure_ascii=False) + '\n')
    print(f"{len(papers)} papers, {sum(len(q) for q in papers.values())} questions, "
          f"{sum(len(v) for q in papers.values() for v in q.values())} videos. Left out: {dict(skipped)}")
    print('Check by hand (no topic word in common with the question):', *suspects, sep='\n  ')


if __name__ == '__main__':
    main(sys.argv[1])
