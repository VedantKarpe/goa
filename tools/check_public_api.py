"""Checks the public-data API and the admin API end to end on a local `wrangler pages dev` (see web/db/README.md).
  python tools/check_public_api.py http://127.0.0.1:8788 skip web/public/data
It adds and changes test records in the LOCAL database (test-spot, test-event, test-c); reload db/schema.sql and db/seed.sql after."""
import json, sys, time, urllib.request, urllib.error, glob, os
A, B, DATA = sys.argv[1], sys.argv[2], sys.argv[3]
def call(base, path, method='GET', body=None, hdr=True):
    h = {}
    if body is not None: h['content-type'] = 'application/json'
    if method != 'GET' and hdr: h['x-admin'] = '1'
    req = urllib.request.Request(base + path, method=method, headers=h, data=json.dumps(body).encode() if body is not None else None)
    try:
        with urllib.request.urlopen(req) as r: return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b'{}')
ok = True
def t(name, cond, extra=''):
    global ok; ok &= bool(cond); print(('PASS ' if cond else 'FAIL ') + name, extra)
# refused without settings (the copy with no ADMIN_DEV and no Access settings)
if B != 'skip':
    s, j = call(B, '/api/admin/me'); t('no Access settings -> refused', s == 403, s)
    s, j = call(B, '/api/admin/places/x', 'PUT', {'name': 'x'}); t('no Access settings -> write refused', s == 403, s)
s, j = call(A, '/api/admin/me'); t('dev: me', s == 200 and j['who'] == 'local-dev', j)
s, j = call(A, '/api/admin/places/test-spot', 'PUT', {'name': 'x'}, hdr=False); t('write without x-admin refused', s == 400, s)
# bad input is explained
s, j = call(A, '/api/admin/places/test-spot', 'PUT', {'theme': 'museums', 'name': 'Test', 'lat': 40, 'lon': 73.8}); t('bad latitude refused', s == 400 and 'lat' in j['error'], j)
s, j = call(A, '/api/admin/events/bad', 'PUT', {'title': 'x', 'date_from': '2026-12-20', 'date_to': '2026-12-01'}); t('bad dates refused', s == 400, j)
# create a place: taluka from the point
s, j = call(A, '/api/admin/places/test-spot', 'PUT', {'theme': 'museums', 'name': 'Test museum', 'lat': 15.4989, 'lon': 73.8282, 'line': 'hello', 'facts': ['a', 'b'], 'extra': {'where': 'Panjim'}})
t('create place', s == 201 and j['taluka'] == 'Tiswadi' and j['changed'] == 1, (s, j.get('taluka'), j.get('changed')))
# edit a seeded place: partner on
s, j = call(A, '/api/admin/places/mutorda', 'PUT', {'partner': True, 'partner_name': 'Real Name Museum', 'credit': 'Thanks'}); t('edit partner', s == 200 and j['partner'] == 1 and j['taluka'], j.get('taluka'))
# hide a seeded place, then bring it back, then hide again
s, j = call(A, '/api/admin/places/mupilerne', 'DELETE'); t('hide', s == 200 and j['deleted_at'], j.get('deleted_at'))
s, j = call(A, '/api/admin/places/mupilerne/restore', 'POST'); t('bring back', s == 200 and j['deleted_at'] is None)
s, j = call(A, '/api/admin/places/mupilerne', 'DELETE'); t('hide again', s == 200)
# the bundle: only the changed places, small
s, b = call(A, f'/api/bundle?nc={time.time()}'); ids = {p['id']: p for p in b['places']}
t('bundle has only edited places', set(ids) == {'test-spot', 'mutorda', 'mupilerne'}, sorted(ids))
t('bundle: partner name shows', ids['mutorda']['name'] == 'Real Name Museum' and ids['mutorda'].get('partner'))
t('bundle: hidden flagged', ids['mupilerne'].get('hidden') is True)
t('bundle small', len(json.dumps(b)) < 20000, len(json.dumps(b)))
# public reads skip hidden ones
s, m = call(A, f'/api/places?theme=museums&nc={time.time()}'); mid = [p['id'] for p in m['places']]
t('public: hidden left out, new one in', 'mupilerne' not in mid and 'test-spot' in mid)
# change log and undo
s, log = call(A, '/api/admin/changes?limit=20'); t('log', s == 200 and [c['action'] for c in log[:5]] == ['delete', 'restore', 'delete', 'update', 'create'], [c['action'] + ':' + c['rid'] for c in log[:6]])
edit = next(c for c in log if c['rid'] == 'mutorda' and c['action'] == 'update')
s, j = call(A, f"/api/admin/changes/{edit['id']}/undo", 'POST'); t('undo the partner edit', s == 200 and j['partner'] == 0 and j['name'] == 'Museum of Goan houses, Torda', (j.get('partner'), j.get('name')))
mk = next(c for c in log if c['rid'] == 'test-spot' and c['action'] == 'create')
s, j = call(A, f"/api/admin/changes/{mk['id']}/undo", 'POST'); t('undo a create hides it', s == 200 and j['deleted_at'])
s, j = call(A, '/api/admin/places/mupilerne/restore', 'POST'); t('bring back for the bake check', s == 200)
# bake export equals the static files once every edit is undone (and test-spot only hidden)
s, ex = call(A, '/api/admin/export'); same = all(json.load(open(os.path.join(DATA, *k.split('/')), encoding='utf8')) == v for k, v in ex['files'].items())
t('export equals the static files', same and len(ex['files']) == 10, (len(ex['files']), ex['changed']))
# themes and other tables
s, j = call(A, '/api/admin/events/test-event', 'PUT', {'title': 'Test fair', 'date_from': '2026-12-18', 'date_to': '2026-12-19', 'lat': 15.49, 'lon': 73.82, 'extra': {'where': 'Panjim', 'blurb': 'x'}}); t('create event', s == 201)
s, j = call(A, '/api/admin/events/test-event', 'DELETE'); t('hide event', s == 200)
s, j = call(A, '/api/admin/contacts/test-c', 'PUT', {'kind': 'place', 'place_id': 'mutorda', 'title': 'Museum desk', 'phone': '+91 000', 'hours': '10-5'}); t('create contact', s == 201)
s, j = call(A, f'/api/contacts?place=mutorda&nc={time.time()}'); t('public contact readable', s == 200 and j and j[0]['title'] == 'Museum desk')
s, j = call(A, '/api/admin/contacts/test-c', 'DELETE'); t('hide contact', s == 200)
print('ALL PASS' if ok else 'SOME FAILED')
