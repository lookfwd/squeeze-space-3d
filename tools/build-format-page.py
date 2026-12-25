#!/usr/bin/env python3
"""Rebuild format.html from FORMAT.md.  Needs: pip install markdown"""
import markdown, os
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
body = markdown.markdown(open(os.path.join(root, 'FORMAT.md')).read(), extensions=['tables', 'fenced_code'])
html = '''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Pantry Studio design file format</title>
<meta name="claude:search" content="Reference for the .pantry.json design file that Pantry Studio loads: every key with its units and axes, shapes, joints, items, scenes and build steps, a checklist and a worked example. Written so a person or an AI assistant can write a correct file.">
<style>
:root{--bg:#fbfaf8;--ink:#1d2320;--muted:#667069;--line:#d6d3cc;--accent:#0f6e5a;--code:#eef1ec;font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
@media (prefers-color-scheme:dark){:root{--bg:#15191a;--ink:#e8ece9;--muted:#9aa5a0;--line:#353c3d;--accent:#5fd1b5;--code:#232a2b}}
body{margin:0;background:var(--bg);color:var(--ink)}main{max-width:820px;margin:0 auto;padding:24px 18px 80px}
h1{font-size:28px;line-height:1.2}h2{font-size:21px;margin-top:40px;border-top:1px solid var(--line);padding-top:22px}a{color:var(--accent)}
code{background:var(--code);padding:1px 5px;border-radius:4px;font-size:.9em}pre{background:var(--code);padding:12px 14px;border-radius:8px;overflow-x:auto}pre code{padding:0;background:none}
table{border-collapse:collapse;width:100%;font-size:15px;display:block;overflow-x:auto}th,td{text-align:left;padding:7px 12px 7px 0;border-bottom:1px solid var(--line);vertical-align:top}th{color:var(--muted);font-size:13px}
.top{font-size:14px;color:var(--muted)}
</style></head><body><main>
<p class="top"><a href="./">&larr; Pantry Studio</a> &middot; the same text as <a href="FORMAT.md">FORMAT.md</a> &middot; <a href="examples/under-shelf-drawer.pantry.json">example file</a> &middot; <a href="library/items.json">grocery catalogue</a> &middot; <a href="designs/01-open-shelves.pantry.json">bare cabinet</a></p>
''' + body + '\n</main></body></html>\n'
open(os.path.join(root, 'format.html'), 'w').write(html)
print('format.html written')
