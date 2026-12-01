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

for file, n, word, guess in findings:
    hint = f' Did you mean "{guess}"?' if guess else ''
    print(f'::warning file={file},line={n},title=Possible misspelling::"{word}" isn\'t in the dictionary.{hint}')

lines = ['### ✏️ Spelling']
if not findings:
    lines.append('No possible misspellings in the changed lyrics.')
else:
    lines.append('Words not in the dictionary (slang, names and ad-libs are skipped). Fix real typos; '
                 'if a word is correct, add it to `.github/spelling-words.txt`.')
    lines.append('')
    for file, n, word, guess in findings:
        lines.append(f'- `{file.split("/")[-1]}` line {n}: **{word}**' + (f' → {guess}?' if guess else ''))
out.write_text('\n'.join(lines) + '\n')
print(f'{len(findings)} possible misspelling(s)')
