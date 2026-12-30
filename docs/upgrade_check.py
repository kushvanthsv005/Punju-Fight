# Point only at a disposable database shared across the two local releases.
import tempfile, os, sys, subprocess, uuid
from pathlib import Path

old = Path(sys.argv[1]).resolve()
new = Path(__file__).resolve().parents[1]
code = """
import sys, json
from fastapi.testclient import TestClient
from backend.main import app
from pathlib import Path
folder=Path(sys.argv[1])
cred={'name':'legacy_player','password':'upgrade-check-only'}
with TestClient(app) as client:
 def post(key,**data):
    response=client.post('/api/'+key,json=data,headers={'X-Game':'punju'})
    assert response.status_code==200,response.text
    return response.json()
 if sys.argv[2]=='v1':
    post('register',**cred)
    for key in ['r0','g0']:
        post('buy',item=key)
        post('equip',item=key)
    profile=client.get('/api/me').json()
    assert profile['balance']==92500
    folder.joinpath('prior').write_text(json.dumps([client.cookies['session'],profile]))
 elif sys.argv[2]=='upgrade':
    session,expected=json.loads(folder.joinpath('prior').read_text())
    current=client.get('/api/me',headers={'cookie':'session='+session}).json()
    assert all(current[k]==v for k,v in expected.items())
    logged=post('login',**cred)
    assert all(logged[k]==v for k,v in expected.items() if k!='room')
    assert post('buy',item='r0')['balance']==92500
    assert post('buy',item='g0')['balance']==92500
    assert len(post('rooms')['code'])==8
    result=post('daily')
    assert result['amount']==10000 and result['profile']['balance']==102500
    print('PASS: legacy session, login, ownership, equipped kit, 92500 balance, repeat purchases, online room')
 else:
    p=post('login',**cred)
    assert p['balance']==102500 and p['daily']['claimed']==1
    assert len([r for r in p['ledger'] if r['event'].startswith('daily:')])==1
    assert len([r for r in p['ledger'] if r['event']=='welcome'])==1
    print('PASS: new server process retained the reward, ledger and upgraded wallet')
"""
with tempfile.TemporaryDirectory() as tmp:
    env = dict(
        os.environ,
        DATABASE_URL="sqlite:///" + tmp + "/test.db",
        JWT_SECRET=uuid.uuid4().hex * 2,
        SECURE_COOKIE="false",
        PUBLIC_ORIGIN="http://testserver",
    )
    for folder, version in [(old, "v1"), (new, "upgrade"), (new, "restart")]:
        subprocess.run(
            [sys.executable, "-c", code, tmp, version], cwd=folder, env=env, check=True
        )
