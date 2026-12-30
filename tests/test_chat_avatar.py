"""Offline regression test. Run with python tests/test_chat_avatar.py and Playwright Chromium."""
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[1] / 'web'

def string(value):
    return {'stringValue':value}

def mock(route):
    req = route.request
    u = urlparse(req.url)
    if u.hostname=='localhost':
        path=ROOT/(u.path[1:] or 'index.html')
        return route.fulfill(path=str(path)) if path.is_file() else route.abort()
    if 'signInWithPassword' in u.path:
        return route.fulfill(json=dict(localId='test',idToken='mock',refreshToken='mock'))
    if u.hostname=='cdn.locketcamera.com':
        if u.path=='/broken':return route.fulfill(status=404,body='')
        return route.fulfill(content_type='image/svg+xml', body='<svg xmlns="http://www.w3.org/2000/svg" width="800" height="640"><circle cx="400" cy="320" r="317" fill="#ffb357"/></svg>')
    if 'fetchUserV2' in u.path:
        uid=req.post_data_json['data']['user_uid']
        return route.fulfill(json={'result':{'data':{'first_name':'An '+uid,'profile_picture_url':None if uid=='none' else 'https://cdn.locketcamera.com/'+uid}}})
    docs=[]
    if u.path.endswith('/conversations'):
        docs=[{'name':u.path+'/'+uid,'fields':{'members':{'arrayValue':{'values':[string('test'),string(uid)]}}}} for uid in ('friend','none','broken')]
    elif u.path.endswith('/messages'):
        docs=[{'name':u.path+'/msg','fields':{'sender':string('friend'),'body':string('Hello')}}]
    return route.fulfill(json={'documents':docs})

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    for w,h in [(1366,768),(390,844),(844,390)]:
        p=b.new_page(viewport=dict(width=w,height=h))
        p.set_default_timeout(4000)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.route('**/*',mock)
        p.goto('http://localhost/')
        if p.is_visible('#privacy'):p.click('#privacy [value=no]')
        p.fill('#auth [name=email]','test@example.invalid')
        p.fill('#auth [name=password]','test')
        p.click('#auth button')
        p.click('#inbox')
        p.click('.row:first-child .chatAvatar img')
        p.wait_for_selector('.portraitStage img')
        assert not p.is_visible('#compose')
        assert p.text_content('#portraitName')=='An friend'
        assert p.locator('.portrait').evaluate('e=>e.scrollHeight<=e.clientHeight+1')
        size=p.locator('.portraitStage img').bounding_box()['width']
        assert size>180
        p.click('.portrait .zoom')
        assert p.locator('.portraitStage img').bounding_box()['width']>=size*1.9
        p.click('.portraitStage img')
        p.keyboard.press('Escape')
        assert not p.is_visible('.portrait')
        assert p.locator('.row:nth-child(2) .chatAvatar').count()==0
        p.click('.row:last-child .chatAvatar')
        p.get_by_text('Không tải được ảnh đại diện.',exact=False).wait_for()
        p.click('.portrait .dismiss')
        p.click('.row:first-child strong')
        p.fill('#message','Bản nháp')
        p.locator('#heading .chatAvatar').press('Enter')
        p.wait_for_selector('.portraitStage img')
        p.mouse.click(2,2)
        p.wait_for_selector('.portrait',state='hidden')
        p.click('.msg .chatAvatar')
        p.wait_for_selector('.portraitStage img')
        p.click('.portrait .dismiss')
        assert p.input_value('#message')=='Bản nháp'
        assert p.text_content('.bubble')=='Hello'
        assert not errors, errors
        print('PASS',w,h)
        p.close()
