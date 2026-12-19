"""Run from vault root. Python 3.10+, openpyxl."""
from pathlib import Path
from urllib.parse import urlsplit,parse_qsl
from uuid import uuid4
import json, argparse, datetime, tempfile, os, re, copy
fields='jobTrack company role location jobUrl appliedOn applicationStatus followUp'.split()
def clean(v):return str(v or '').strip()
def key(r):
    url=r['jobUrl']
    try:
        a=urlsplit(url)
        if a.scheme not in ('https','http') or not a.hostname or re.search(r'\s',a.netloc) or '.' not in a.hostname: return None
        host=a.hostname.removeprefix('www.')
        path=a.path.rstrip('/')
        if host=='linkedin.com' and re.fullmatch('/jobs/view/[0-9]+',path):return host,path
        q=tuple(sorted((k,v) for k,v in parse_qsl(a.query) if k.lower() not in ('gh_src','source','trk','refid','trackingid') and not k.lower().startswith('utm_')))
        return host,path,q,a.fragment if '/' in a.fragment else ''
    except ValueError:return None
def read(f,t):
    import openpyxl
    ws=openpyxl.load_workbook(f).active
    if [clean(c.value).lower() for c in ws[1][:4]] not in (['公司','岗位','链接','地点'],['company','position','url','location']):raise ValueError('Check worksheet headers')
    for a,b,c,d in ws.iter_rows(min_row=2,max_col=4):
        if not any(x.value for x in (a,b,c,d)):continue
        if not clean(a.value) or not clean(b.value):raise ValueError(f'{f} row {a.row}')
        yield dict(id=uuid4().hex,jobTrack=t,company=clean(a.value),role=clean(b.value),location=clean(d.value),jobUrl=clean(c.hyperlink.target if c.hyperlink else c.value),applicationStatus='待筛选',appliedOn='',followUp='',jd='',sources=[f'{f.stem} · {a.row}'])
def merge(rows,incoming):
    index={};counts=dict(new=0,updated=0,unchanged=0,review=0)
    for r in rows:
        if key(r):index.setdefault(key(r),[]).append(r)
    incoming=list(incoming)
    identities={}
    for r in rows+incoming:
        identities.setdefault(key(r),set()).add((r['company'].casefold(),r['jobTrack']))
    for r in incoming:
        k=key(r); matches=index.get(k,[])
        if not k or len(identities[k])>1 or len(matches)>1 or (matches and (matches[0]['company'].casefold()!=r['company'].casefold() or matches[0]['jobTrack']!=r['jobTrack'])):
            print('Review (skipped)',r['sources'],r['company'],[m['company'] for m in matches]); counts['review']+=1;continue
        if not matches:
            rows.append(r);index[k]=[r];counts['new']+=1;continue
        old=matches[0];prior=copy.deepcopy(old)
        for field in ('role','location','jobUrl'):
            if r[field]:old[field]=r[field]
        old['sources']=list(dict.fromkeys(old['sources']+r['sources']))
        counts['unchanged' if old==prior else 'updated']+=1
    return counts
def main():
    p=argparse.ArgumentParser()
    for t in ('aie','mle'):p.add_argument('--'+t,type=Path,action='append',default=[])
    p.add_argument('--target',type=Path,default=Path('Tracker_Application.jobs'))
    p.add_argument('--apply',action='store_true')
    a=p.parse_args();f=a.target
    if f.suffix!='.jobs' or f.is_symlink():raise ValueError('Invalid target')
    raw=f.read_bytes()
    data=json.loads(raw)
    if data['version']!=1:raise ValueError('Unknown schema')
    before=copy.deepcopy(data)
    print(merge(data['rows'],(r for t in ('aie','mle') for path in getattr(a,t) for r in read(path,t.upper()))))
    print(len(data['rows']),'jobs', 'apply' if a.apply else 'preview only')
    if not a.apply or (raw and data==before):return
    if raw:
        backup=Path.home()/'.application-tracker-backups'
        backup.mkdir(parents=True,exist_ok=True)
        (backup/(f.name+datetime.datetime.now().strftime('.%Y%m%d-%H%M%S-%f.json'))).write_bytes(raw)
    with tempfile.NamedTemporaryFile('w',dir=f.parent,delete=False,prefix='.jobs-') as out:
        json.dump(data,out,ensure_ascii=False,indent=2)
    tmp=Path(out.name)
    try:
        if raw is None:os.link(tmp,f)
        else:
            if raw!=f.read_bytes():raise RuntimeError('Changed during import')
            os.replace(tmp,f)
    finally:tmp.unlink(missing_ok=True)
if __name__=='__main__':main()
