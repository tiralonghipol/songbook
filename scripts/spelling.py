"""Suggest possible misspellings in the lyrics a pull request adds or changes.

Clear typos (words doubled by copy-paste, missing apostrophes) already fail the build in
build-index.mjs. This script is the softer second pass: it looks up every word on the changed lines
of English, Italian, Spanish and French songs in that language's dictionary and lists the unknown ones with a suggestion. It never fails;
lyrics are full of slang, names and ad-libs, so a person decides.

Usage: python3 scripts/spelling.py <base-ref> <markdown-out>
  - prints GitHub annotations (shown next to the line in "Files changed")
  - writes a markdown section for the pull request comment
Words that are correct but unknown to the dictionary go in .github/spelling-words.txt.
"""
import re, subprocess, sys
from pathlib import Path
from spellchecker import SpellChecker

base, out = sys.argv[1], Path(sys.argv[2])
ALLOW_FILE = Path('.github/spelling-words.txt')
allow = {w.strip().lower() for w in ALLOW_FILE.read_text().splitlines()
         if w.strip() and not w.startswith('#')} if ALLOW_FILE.exists() else set()
SLANG = set('''gonna wanna gotta kinda sorta outta lotta gimme lemme dunno ya yeah yea yeh nah ooh oh ohh ah ahh aah
uh huh hmm mmm hey whoa woah na la da doo dee yo cuz cos coz ain't y'all 'cause cause tho thru alright okay ok
mama papa babe baby em 'em ol' ma'am'''.split())

# Song language tag → dictionary. There is no Norwegian dictionary here, so norwegian songs are skipped.
DICTIONARIES = {'english': 'en', 'italian': 'it', 'spanish': 'es', 'french': 'fr'}
checkers = {}
def checker(lang):
    if lang not in checkers: checkers[lang] = SpellChecker(language=lang)
    return checkers[lang]

def changed_lines():
    """(file, line number, text) for lines this pull request adds to songs/*.cho"""
    diff = subprocess.run(['git', 'diff', '--unified=0', f'{base}...HEAD', '--', 'songs/'],
                          capture_output=True, text=True, check=True).stdout
    file = line = None
    for row in diff.splitlines():
        if row.startswith('+++ '):
            file = row[6:] if row.startswith('+++ b/') else None
        elif row.startswith('@@') and file:
            line = int(re.search(r'\+(\d+)', row).group(1))
        elif row.startswith('+') and file and not row.startswith('+++'):
            yield file, line, row[1:]
            line += 1

def dictionary(file):
    """The dictionary for the song's language tag, or None to skip it (norwegian, no tag, deleted file)"""
    try: text = Path(file).read_text()
    except FileNotFoundError: return None
    tags = [t.strip().lower() for m in re.finditer(r'^\{\s*tags?\s*:([^}]*)\}', text, re.I | re.M) for t in m.group(1).split(',')]
    return next((DICTIONARIES[t] for t in tags if t in DICTIONARIES), None)

# Does the language tag match the lyrics? Each changed song's lyrics are looked up in all four dictionaries:
# the share of words each one knows shows which language they are in. Words under 3 letters are left out
# ("du", "og", "et" are in the English dictionary too). Measured on the songbook: songs score 0.7–1.0 in their
# own language and under 0.4 in the others; Norwegian scores under 0.45 everywhere except one dialect song
# at 0.71 in English. Hence the thresholds below; it's a warning only, never a failure.
NAMES = {'en': 'English', 'it': 'Italian', 'es': 'Spanish', 'fr': 'French'}
TAG_OF = {v: k for k, v in DICTIONARIES.items()}
LANGUAGE_TAGS = ['english', 'norwegian', 'italian', 'spanish', 'french']

def lyric_words(text):
    for line in text.splitlines():
        if line.strip().startswith(('{', '#')): continue
        for token in re.findall(r"[^\W\d_](?:[^\W\d_]|['’])*", re.sub(r'\[[^\]]*\]', '', line)):
            yield from (w for w in re.split(r"['’]", token.lower()) if len(w) >= 3)

def language_warning(file):
    """(line of the tags, message) if the lyrics look like another language than the tag says, else None"""
    try: text = Path(file).read_text()
    except FileNotFoundError: return None
    words = list(lyric_words(text))
    if len(words) < 20: return None                                  # no lyrics yet, or too few to tell
    tag_line = next((i + 1 for i, l in enumerate(text.splitlines()) if re.match(r'\s*\{\s*tags?\s*:', l, re.I)), 1)
    tags = [t.strip().lower() for m in re.finditer(r'^\{\s*tags?\s*:([^}]*)\}', text, re.I | re.M) for t in m.group(1).split(',')]
    tag = next((t for t in tags if t in LANGUAGE_TAGS), None)
    if not tag: return None                                          # the build already fails on that
    score = {l: sum(w in checker(l) for w in words) / len(words) for l in NAMES}
    best = max(score, key=score.get)
    looks = f'The lyrics look **{NAMES[best]}** ({score[best]:.0%} of the words are in the {NAMES[best]} dictionary)'
    if tag == 'norwegian':
        if score[best] >= 0.85: return tag_line, f'tagged `norwegian`, but {looks[0].lower() + looks[1:]}. Should it be `{TAG_OF[best]}`?'
        return None
    own = score[DICTIONARIES[tag]]
    if best != DICTIONARIES[tag] and score[best] >= 0.6 and score[best] - own >= 0.3:
        return tag_line, f'tagged `{tag}` ({own:.0%} of the words are {NAMES[DICTIONARIES[tag]]}). {looks}. Should it be `{TAG_OF[best]}`?'
    if own < 0.5 and score[best] < 0.6:
        return tag_line, (f'tagged `{tag}`, but only {own:.0%} of the words are in the {NAMES[DICTIONARIES[tag]]} dictionary. '
                          'Is it `norwegian`, or another language?')
    return None

def suspicious(word, at_line_start, lang):
    sp = checker(lang)
    w = word.lower().replace("’", "'").strip("'")
    if len(w) < 3 or w in allow: return False
    if lang == 'en' and w in SLANG: return False
    if re.search(r'([aeiouyh])\1\1', w): return False             # sung stretches: "ooooh", "yeahhh"
    if word[0].isupper() and not at_line_start: return False         # names: "Georgie", "Serengeti"
    if word.isupper() and len(word) <= 4: return False               # "USA", "KKK"
    if lang == 'en' and w.endswith("in") and not sp.unknown([w + 'g']): return False  # "tryin'", "drivin"
    if not sp.unknown([w]): return False
    if w.endswith("'s") and not sp.unknown([w[:-2]]): return False   # "Jimmy's"
    return True

def parts(token, lang):
    """Hyphenated words are checked part by part. In Italian, Spanish and French an apostrophe joins
    two words ("j'en", "n'est", "l'amore", "d'l'amour"), so those are checked part by part too."""
    for part in token.split('-'):
        yield from (re.split(r"['’]", part) if lang != 'en' else [part])

findings = []
dicts = {}
for file, n, text in changed_lines():
    lang = dicts.setdefault(file, dictionary(file))
    if text.lstrip().startswith('{') or not lang:
        continue
    lyric = re.sub(r'\[[^\]]*\]', '', text)
    # letters include accents (è, ñ, ç…)
    for i, m in enumerate(re.finditer(r"[^\W\d_](?:[^\W\d_]|['’-])*", lyric)):
        token = m.group(0)
        if '-' in token and min(len(p) for p in token.split('-')) <= 2:
            continue                                                  # stretched singing: "ti-i-i-ime"
        for part in parts(token, lang):
            if part and suspicious(part, i == 0, lang):
                guess = checker(lang).correction(part.lower().replace("’", "'").strip("'"))
                findings.append((file, n, part, guess if guess and guess != part.lower() else None))

warnings = []
for file in sorted({f for f in dicts}):
    found = language_warning(file)
    if found:
        line, message = found
        warnings.append((file, message))
        plain = message.replace('**', '').replace('`', '')
        print(f'::warning file={file},line={line},title=Language tag::{plain}')
# With the wrong language every word looks misspelled, so those songs get no word list until the tag is fixed
wrong = {file for file, _ in warnings}
findings = [f for f in findings if f[0] not in wrong]

for file, n, word, guess in findings:
    hint = f' Did you mean "{guess}"?' if guess else ''
    print(f'::warning file={file},line={n},title=Possible misspelling::"{word}" isn\'t in the dictionary.{hint}')

lines = []
if warnings:
    lines.append('### 🌍 Language')
    lines += [f'- ⚠️ `{file.split("/")[-1]}` is {message}' for file, message in warnings]
    lines.append('')
    lines.append('Spelling is checked once the tag matches the lyrics.')
    lines.append('')
lines.append('### ✏️ Spelling')
if not findings:
    lines.append('No possible misspellings in the changed lyrics.')
else:
    lines.append('Words not in the dictionary (slang, names and ad-libs are skipped). Fix real typos; '
                 'if a word is correct, add it to `.github/spelling-words.txt`.')
    lines.append('')
    for file, n, word, guess in findings:
        lines.append(f'- `{file.split("/")[-1]}` line {n}: **{word}**' + (f' → {guess}?' if guess else ''))
out.write_text('\n'.join(lines) + '\n')
print(f'{len(warnings)} language warning(s), {len(findings)} possible misspelling(s)')
