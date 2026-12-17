"""Bake the public-data database back into the game's static files (web/public/data), so edits made in the admin
become part of the free, unlimited static site and the API's answer shrinks back to almost nothing.

  python tools/bake_public_data.py [--site URL]            # writes the files; check them with git diff, build, deploy
  python tools/bake_public_data.py [--site URL] --baked    # after the deploy: tell the database the files have it all

--site: http://127.0.0.1:8788 (wrangler pages dev, default) or https://virtual-goa.pages.dev. For the live site it
signs in with an Access service token from the environment: CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET.
Public data only: themes and places, events, stories, business listings. Nothing about players.
"""
import argparse, json, os, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'web', 'public', 'data')


def call(site, path, method='GET'):
    h = {'accept': 'application/json', 'user-agent': 'virtual-goa-bake/1'}
    if method != 'GET': h.update({'x-admin': '1', 'content-type': 'application/json'})
    if os.environ.get('CF_ACCESS_CLIENT_ID'):
        h['CF-Access-Client-Id'] = os.environ['CF_ACCESS_CLIENT_ID']; h['CF-Access-Client-Secret'] = os.environ.get('CF_ACCESS_CLIENT_SECRET', '')
    req = urllib.request.Request(site.rstrip('/') + path, method=method, headers=h, data=b'{}' if method != 'GET' else None)
    with urllib.request.urlopen(req) as r: return json.loads(r.read())


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--site', default='http://127.0.0.1:8788'); ap.add_argument('--baked', action='store_true')
    a = ap.parse_args()
    if a.baked:
        print('marks cleared:', call(a.site, '/api/admin/baked', 'POST')['cleared']); return
    got = call(a.site, '/api/admin/export')
    for name, body in got['files'].items():
        if '/' in name.replace('themes/', '', 1) or not name.endswith('.json') or '..' in name: sys.exit(f'odd file name from the API: {name}')
        path = os.path.join(DATA, *name.split('/'))
        text = json.dumps(body, ensure_ascii=False, indent=1) + '\n'
        old = open(path, encoding='utf8').read() if os.path.exists(path) else None
        if old is not None and json.loads(old) == body: continue
        with open(path, 'w', encoding='utf8', newline='\n') as f: f.write(text)
        print('wrote', os.path.relpath(path, ROOT))
    print(f"{got['changed']} places were edited since the last bake. Build and deploy, then run again with --baked.")


if __name__ == '__main__':
    main()
