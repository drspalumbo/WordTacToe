#!/usr/bin/env python3
"""Writes tutorial/index.html and starter/index.html from index.html.

danagram.fun/tutorial and danagram.fun/starter are the daily page with a few
lines added: a <base> so every path still resolves from the site root, the
PAGE_MODE that game.js reads, and the page's own script (and stylesheet). They
are copies so the game's markup lives in one place: edit index.html, then run

    python site_pages.py            # rewrite both pages
    python site_pages.py --check    # exit 1 if either is out of date
"""
import os, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')

PAGES = {
    'tutorial': dict(title='Danagram Tutorial',
                     head='<link rel="stylesheet" href="tutorial/tutorial.css">\n',
                     before_game='',
                     after_game='<script src="tutorial/tutorial.js"></script>\n'),
    'starter': dict(title='Starter Danagram',
                    head='',
                    before_game='<script src="starter/starter.js"></script>\n',
                    after_game=''),
}


def build(name, src):
    p = PAGES[name]
    def swap(old, new):
        nonlocal src
        assert src.count(old) == 1, f'{name}: expected one {old!r} in index.html'
        src = src.replace(old, new)
    swap('<meta charset="UTF-8">\n',
         '<meta charset="UTF-8">\n'
         f'<!-- GENERATED from index.html by tools/site_pages.py: edit index.html, then run it -->\n'
         '<base href="../">\n'
         f"<script>window.PAGE_MODE = '{name}';</script>\n")
    swap('<title>Daily Danagram</title>', f'<title>{p["title"]}</title>')
    swap('<link rel="stylesheet" href="styles.css">\n',
         '<link rel="stylesheet" href="styles.css">\n' + p['head'])
    swap('<script src="game.js"></script>\n',
         p['before_game'] + '<script src="game.js"></script>\n' + p['after_game'])
    return src


def main():
    src = open(os.path.join(ROOT, 'index.html'), encoding='utf-8', newline='').read()
    stale = []
    for name in PAGES:
        out = build(name, src)
        path = os.path.join(ROOT, name, 'index.html')
        old = open(path, encoding='utf-8', newline='').read() if os.path.exists(path) else None
        if old == out:
            continue
        stale.append(name)
        if '--check' not in sys.argv:
            os.makedirs(os.path.dirname(path), exist_ok=True)
            open(path, 'w', encoding='utf-8', newline='').write(out)
    if '--check' in sys.argv:
        print('out of date: ' + ', '.join(stale) if stale else 'pages up to date')
        sys.exit(1 if stale else 0)
    print('wrote ' + ', '.join(stale) if stale else 'pages up to date')


if __name__ == '__main__':
    main()
