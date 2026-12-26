"""فحص mafia.sql على Postgres محلي (مو الحي): python3 mafia-test.py "dbname=maf user=anon password=x host=127.0.0.1" "<اتصال المالك>" """
import psycopg2, sys, json, secrets, random, collections
db = psycopg2.connect(sys.argv[1]); db.autocommit = True; c = db.cursor()
ow = psycopg2.connect(sys.argv[2]); ow.autocommit = True; o = ow.cursor()
def rpc(f, *a):
    c.execute(f"select public.tajammo_mafia_{f}({','.join('%s' for i in range(len(a)))})", a); return c.fetchone()[0]
tok = lambda: secrets.token_hex(32)
def room(n, m, po, nu, sn=0, v=2, mu=False):
    T = [tok() for _ in range(n)]
    code = rpc('create', 'لاعب 0', T[0], v)['code']
    for i in range(1, n): assert rpc('join', code, f'لاعب {i}', T[i], v)['status'] == 'ok'
    assert rpc('host', code, T[0], 'settings', json.dumps(dict(mafia=m, police=po, nurse=nu, sniper=sn, mute=mu, day=60)))['status'] == 'ok'
    return code, T
def nxt(code, T):
    for t in T:
        s = rpc('state', code, t)
        if s['status'] == 'ok' and s['me']['host']:
            return rpc('host', code, t, 'next', json.dumps(dict(rev=s['rev'])))
    raise Exception('no host')
# ---- صلاحيات
for q in ["select * from tajammo_mafia_players", "select public.tajammo_mafia_advance(1)", "select public.tajammo_mafia_view(1,1)", "update tajammo_mafia_rooms set phase='end'"]:
    try: c.execute(q); raise SystemExit('مكشوف: ' + q)
    except psycopg2.errors.InsufficientPrivilege: pass
# ---- أخطاء الدخول
code, T = room(4, 1, 1, 1)
assert rpc('join', code, 'لاعب 1', tok())['status'] == 'name_taken'
assert rpc('join', '99', 'علي', tok())['status'] == 'bad_input'
assert rpc('join', code, 'x', tok())['status'] == 'name_length'
assert rpc('state', code, tok())['status'] == 'not_found'
assert rpc('host', code, T[1], 'start')['status'] == 'not_host'
rpc('host', code, T[0], 'settings', json.dumps(dict(mafia=2, police=1, nurse=1, day=60)))
assert rpc('host', code, T[0], 'start')['status'] == 'bad_roles'
rpc('host', code, T[0], 'settings', json.dumps(dict(mafia=1, police=1, nurse=1, day=60)))
assert rpc('host', code, T[0], 'start')['phase'] == 'role'
assert rpc('join', code, 'متأخر', tok())['status'] == 'started'
assert rpc('join', code, 'لاعب 1', T[1])['phase'] == 'role'      # رجوع
# ---- سيناريو مضبوط: ٦ لاعبين، نحدد الأدوار بإيدنا
def forced(roles):
    code, T = room(len(roles), 1, 1, 1); rpc('host', code, T[0], 'start')
    ids = [rpc('state', code, t)['me']['id'] for t in T]
    for i, r in zip(ids, roles): o.execute('update tajammo_mafia_players set role=%s where id=%s', (r, i))
    nxt(code, T); return code, T, ids
R = ['mafia', 'police', 'nurse', 'citizen', 'citizen', 'citizen']
code, T, I = forced(R)
def act(i, p):
    s = rpc('state', code, T[i]); return rpc('act', code, T[i], s['rev'], p)
assert act(0, I[0])['status'] == 'bad_pick' and act(3, None)['status'] == 'bad_pick' and act(1, I[1])['status'] == 'bad_pick'
act(0, I[3]); act(1, I[0]); act(2, I[3]); act(3, I[0]); act(4, I[0]); s = act(5, I[0])
assert s['phase'] == 'dawn' and s['result']['saved'] and s['result']['out'] is None, s
p = rpc('state', code, T[1]); assert p['me']['notes'][0]['mafia'] is True
assert rpc('state', code, T[3])['me']['notes'] == []
assert nxt(code, T)['phase'] == 'day'
say = lambda i, k, to=None: rpc('say', code, T[i], k, to)
s = say(3, 1, I[0]); assert [(x['by'], x['k'], x['to']) for x in s['says']] == [(I[3], 1, I[0])], s
assert say(3, 20)['status'] == 'too_fast'
for a in ((1, 1, None), (1, 20, I[0]), (1, 1, I[1]), (1, 40, None), (1, 1, 999999)): assert say(*a)['status'] == 'bad_input', a
assert len(say(1, 21)['says']) == 2 and rpc('state', code, T[0])['says'][1]['n'] == 2
for _ in range(45):
    o.execute("update tajammo_mafia_players set said_at=null where id=%s", (I[2],)); s = say(2, 20)
assert len(s['says']) == 40 and s['says'][-1]['n'] == 47
assert nxt(code, T)['phase'] == 'vote'
# تعادل: محد يطلع
act(0, I[3]); act(1, I[0]); act(2, I[0]); act(3, None); act(4, I[3]); s = act(5, None)
assert s['phase'] == 'verdict' and s['result']['tie'] and s['result']['out'] is None, s
assert len(s['result']['votes']) == 6
assert say(1, 20)['says'] == []
assert nxt(code, T)['round'] == 2
assert act(2, I[3])['status'] == 'bad_pick'                       # نفس الشخص ليلتين
old = rpc('state', code, T[0])['rev']
act(0, I[4]); act(2, I[2]); s = nxt(code, T); assert s['phase'] == 'dawn' and s['result']['out'] == I[4], s
assert rpc('act', code, T[0], old, I[5])['phase'] == 'dawn'       # ضغطة قديمة
nxt(code, T); nxt(code, T)
assert rpc('act', code, T[4], rpc('state', code, T[4])['rev'], I[0])['done'] == 0   # الميت ما يصوّت
act(1, I[0]); act(2, I[0]); act(3, I[0]); act(5, I[0]); s = act(0, None)
assert s['phase'] == 'end' and s['winner'] == 'town' and all(p['role'] for p in s['players']), s
s = rpc('host', code, T[0], 'again'); assert s['phase'] == 'lobby' and s['me']['role'] is None
# الوقت يخلص لوحده، والكيم ماستر يختفي
code, T, I = forced(R)
o.execute("update tajammo_mafia_rooms set deadline=now()-interval '1 second' where code=%s", (code,))
assert rpc('state', code, T[2])['phase'] == 'dawn'
o.execute("update tajammo_mafia_players set seen_at=now()-interval '2 minutes' where id=%s", (I[0],))
s = rpc('state', code, T[1]); assert [p['id'] for p in s['players'] if p['host']] == [I[1]], s
# المافيا تطلع من اللعبة = فاز المواطنين
rpc('leave', code, T[0]); assert rpc('state', code, T[1])['winner'] == 'town'
# ---- القناص 🎯
SR = ['mafia', 'mafia', 'sniper', 'police', 'nurse', 'citizen', 'citizen', 'citizen']
def night(picks):
    for i in range(len(T)):
        s = rpc('state', code, T[i])
        if s['me']['alive']: s = act(i, picks.get(i, next(p['id'] for p in s['players'] if p['alive'] and p['id'] != I[i] and p['id'] != I[0] and p['id'] != I[1]) if SR[i] not in ('sniper',) else None))
        assert s['status'] == 'ok', (i, s)
    return s
def to_night():
    while rpc('state', code, T[5])['phase'] != 'night': nxt(code, T)
code, T, I = forced(SR)
assert act(2, I[2])['status'] == 'bad_pick'                                  # على نفسه
s = night({0: I[4], 1: I[4], 4: I[4]}); assert s['result']['shot'] is None and s['result']['saved'], s     # أجّلها
to_night(); assert rpc('state', code, T[2])['me']['notes'] == []
s = night({0: I[5], 1: I[5], 2: I[0], 4: I[3]}); assert s['phase'] == 'dawn' and s['result']['out'] == I[5] and s['result']['shot'] == {'hit': True, 'out': I[0]}, s
assert [p['role'] for p in s['players'] if p['id'] == I[0]] == ['mafia']
to_night()                                                                  # ترجعله طلقة: يخطي، حتى والممرض حاميه
s = night({1: I[6], 2: I[3], 4: I[2]}); assert s['result']['shot'] == {'hit': False, 'out': I[2]} and s['result']['out'] == I[6], s
assert [p['alive'] for p in s['players'] if p['id'] == I[3]] == [True] and str(I[3]) not in json.dumps(s['result']), s   # اللي صوّب عليه باقي وما ينذكر
assert [x['mafia'] for x in rpc('state', code, T[2])['me']['notes']] == [True, False] and rpc('state', code, T[7])['me']['notes'] == []
# المافيا طلّعته وأصاب بنفس الليلة: الاثنين يطلعون. وأخطأ وطلّعوه: تنكال مرة
code, T, I = forced(SR); s = night({0: I[2], 1: I[2], 2: I[0], 4: I[4]}); assert s['result']['out'] == I[2] and s['result']['shot'] == {'hit': True, 'out': I[0]}, s
code, T, I = forced(SR); s = night({0: I[2], 1: I[2], 2: I[7], 4: I[4]}); assert s['result']['out'] == I[2] and s['result']['shot'] is None, s
# آخر مافيا بطلقة = فاز المواطنين
SR = ['sniper', 'mafia', 'citizen', 'citizen', 'citizen']; code, T, I = forced(SR)
for i, p in ((0, I[1]), (1, I[2]), (2, I[1]), (3, I[1])): act(i, p)
s = act(4, I[1]); assert s['phase'] == 'end' and s['winner'] == 'town', s
# تطبيق قديم: يلعب بلا قناص، وويّا القناص ما تبدي
code, T = room(5, 1, 1, 1, 1, v=1); s = rpc('host', code, T[0], 'start'); assert s['status'] == 'old_app', s
assert all(p['old'] for p in rpc('state', code, T[0])['players'])
for i in range(5): assert not [p for p in rpc('join', code, f'لاعب {i}', T[i], 2)['players'] if p['id'] == rpc('state', code, T[i])['me']['id'] and p['old']]
s = rpc('host', code, T[0], 'start'); assert s['status'] == 'ok' and s['sniper_n'] == 1
assert sorted(rpc('state', code, t)['me']['role'] for t in T) == ['citizen', 'mafia', 'nurse', 'police', 'sniper']
code, T = room(4, 1, 1, 1, 1)
o.execute("select 1"); t = tok(); assert rpc('create', 'قديم', t)['players'][0]['old']                           # النداء القديم بلا p_v
s = rpc('host', code, T[0], 'settings', json.dumps(dict(mafia=1, police=1, nurse=1, day=60))); assert s['sniper_n'] == 0
# ---- الزعيم 🎩 ومافيا التسكيت 🤐
def acts(i, p, m=None):
    s = rpc('state', code, T[i]); return rpc('act', code, T[i], s['rev'], p, m)
def jobs(n, m, mu=False, v=2):
    global code, T, I
    code, T = room(n, m, 0, 0, 0, v, mu); assert rpc('host', code, T[0], 'start')['status'] == 'ok'
    V = [rpc('state', code, t) for t in T]; I = [s['me']['id'] for s in V]
    M = [i for i in range(n) if V[i]['me']['role'] == 'mafia']; C = [i for i in range(n) if i not in M]
    for i in C: assert not V[i]['me']['boss'] and not V[i]['me']['muter'] and not [p for p in V[i]['players'] if p['job']], V[i]
    return M, C, [i for i in M if V[i]['me']['boss']], [i for i in M if V[i]['me']['muter']]
M, C, B, U = jobs(9, 3); assert len(B) == len(U) == 1 and B != U; B, U = B[0], U[0]; X = [i for i in M if i not in (B, U)][0]
assert sorted(str(p['job']) for p in rpc('state', code, T[X])['players']) == sorted(['boss', 'mute'] + ['None'] * 7)
nxt(code, T)
assert acts(B, None)['status'] == 'bad_pick' and acts(U, None, 999999)['status'] == 'bad_pick' and acts(X, None)['status'] == 'bad_pick'
acts(U, I[C[1]], I[C[0]]); acts(X, I[C[1]]); acts(B, I[C[2]])                    # اثنين اقترحوا واحد، والزعيم قرر غيره
s = rpc('state', code, T[B]); assert [p['mmute'] for p in s['players'] if p['id'] == I[U]] == [I[C[0]]] and rpc('state', code, T[C[0]])['me']['muted'] is False
assert not [p for p in rpc('state', code, T[C[0]])['players'] if p['mmute'] or p['mpick'] or p['muted']]
for i in C: s = acts(i, I[B], I[C[3]])                                            # المواطن يدز تسكيت: ما ينحسب
assert s['phase'] == 'dawn' and s['result']['out'] == I[C[2]] and s['result']['mute'] == I[C[0]], s
nxt(code, T); assert rpc('say', code, T[C[0]], 20, None)['status'] == 'muted' and len(rpc('say', code, T[C[1]], 20, None)['says']) == 1
nxt(code, T); assert acts(C[0], I[B])['me']['acted'] is True                      # المسكّت يصوّت
for i in range(9):
    if i not in (C[0], C[2]): s = acts(i, None if i == B else I[B])
assert s['result']['out'] == I[B] and s['phase'] == 'verdict', s
s = rpc('state', code, T[X]); assert s['me']['boss'] and not s['me']['muter'], s    # الوريث: مو مافيا التسكيت
nxt(code, T); assert not [p for p in rpc('state', code, T[C[0]])['players'] if p['muted']]
rpc('leave', code, T[X]); s = rpc('state', code, T[U]); assert s['me']['boss'] and s['me']['muter'], s   # بقى وحده: الاثنين
assert acts(U, None, I[C[0]])['status'] == 'bad_pick'
s = acts(U, I[C[0]], I[U]); assert s['me']['pick2'] == I[U]; s = nxt(code, T)       # يسكّت نفسه
assert s['result']['out'] == I[C[0]] and s['result']['mute'] == I[U], s
# سكّت نفس اللي طلع: ماكو تسكيت. والزعيم ما اختار: اقتراح صاحبه
M, C, B, U = jobs(7, 2); nxt(code, T); acts(U[0], I[C[0]], I[C[0]]); s = nxt(code, T); assert s['result']['out'] == I[C[0]] and s['result']['mute'] is None, s
# مافيا وحدة: بالاختيار
M, C, B, U = jobs(5, 1); assert not B and not U
M, C, B, U = jobs(5, 1, True); assert B == U == M
nxt(code, T); s = acts(M[0], I[C[0]], None); s = nxt(code, T); assert s['result']['mute'] is None and s['result']['out'] == I[C[0]]
# جهاز 3.9: مثل قبل
M, C, B, U = jobs(7, 2, False, 1); assert not B and not U
nxt(code, T); acts(M[0], I[C[0]]); acts(M[1], I[C[0]]); assert nxt(code, T)['result']['out'] == I[C[0]]
# ---- ٣٠٠ لعبة عشوائية: كل لعبة لازم تخلص، ومحد يشوف دور ما إله حق يشوفه
wins = collections.Counter()
for g in range(300):
    n = random.randint(4, 15); m = random.randint(1, (n - 1) // 2); po = random.randint(0, 1); nu = random.randint(0, 1)
    sn = random.randint(0, 1); nu = min(nu, n - m - po); code, T = room(n, m, po, nu, min(sn, n - m - po - nu), 2, random.random() < .5); assert rpc('host', code, T[0], 'start')['status'] == 'ok'
    for step in range(6000):
        i = random.randrange(n)
        s = rpc('state', code, T[i])
        if s['status'] != 'ok': continue
        me = s['me']
        if s['phase'] == 'end': wins[s['winner']] += 1; break
        for p in s['players']:
            if p['role'] and p['alive'] and not (me['role'] == 'mafia' and p['role'] == 'mafia'): raise SystemExit(('كشف دور', s))
            if (p['mpick'] or p['mmute'] or p['job']) and me['role'] != 'mafia': raise SystemExit('كشف اختيار المافيا')
        if s['phase'] in ('role', 'night', 'vote') and me['alive'] and not me['acted']:
            rpc('act', code, T[i], s['rev'], random.choice([p['id'] for p in s['players'] if p['alive']] + [None]), random.choice([p['id'] for p in s['players']] + [None]))
        elif random.random() < .15: nxt(code, T)
        elif random.random() < .01: rpc('leave', code, T[i])
    else: raise SystemExit('ما خلصت')
print('كل الفحوصات نجحت ✓', dict(wins))
