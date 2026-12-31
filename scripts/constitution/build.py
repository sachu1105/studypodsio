import json,re,sys
sys.stdout.reconfigure(encoding='utf8')
r=json.load(open(sys.argv[1],encoding='utf8'))
ONES={w:i for i,w in enumerate('First Second Third Fourth Fifth Sixth Seventh Eighth Ninth Tenth Eleventh Twelfth Thirteenth Fourteenth Fifteenth Sixteenth Seventeenth Eighteenth Nineteenth'.split(),1)}
TENS={'Twentieth':20,'Thirtieth':30,'Fortieth':40,'Fiftieth':50,'Sixtieth':60,'Seventieth':70,'Eightieth':80,'Ninetieth':90}
TP={'Twenty':20,'Thirty':30,'Forty':40,'Fifty':50,'Sixty':60,'Seventy':70,'Eighty':80,'Ninety':90}
def num(s):
    s=re.sub(r'\s+',' ',s).strip(); base=0
    s=re.sub(r'\s*-\s*','-',s).replace('One-hundred','One Hundred')
    m=re.match(r'One Hundred(th)?( and )?(.*)',s,re.I)
    if m: base=100; s=m[3].strip()
    if not s: return base
    s='-'.join(w.capitalize() for w in re.split('[- ]',s))
    if s in ONES: return base+ONES[s]
    if s in TENS: return base+TENS[s]
    a=s.split('-')
    if len(a)==2 and a[0] in TP and a[1] in ONES: return base+TP[a[0]]+ONES[a[1]]
    return None
AM=re.compile(r'(?:the )?Constitution\s*\(\s*([A-Za-z\- ]+?)\s*Amendment\s*\)\s*A\s?c\s?t\s*,?\s*(\d{4})',re.I)
OTHER=re.compile(r'\b((?!Constitution\b)[A-Z][\w&\-]*,?(?:\s+(?:[A-Z][\w&\-]*,?|and|of|\([^)]*\)))*\s+(?:Act|Order)),?\s*(\d{4})(?: \(\d+ of \d{4}\))?')
WEF=re.compile(r'w\.\s?(?:r\.\s?)?e\.\s?f\.?\s*(\d{1,2})\s?-\s?(\d{1,2})\s?-\s?(\d{4})')
notes={}; last=None; prevacts=[]; unres=[]
for p,k,t in r['notes']:
    t=re.sub(r'-\s(?=[a-z])','-',t); t=re.sub(r'"([^"]{1,60})"',r'“\1”',t); t=re.sub(r'“\s+','“',t).replace('notifed','notified').replace('art, ','art. ')
    acts=[(m.start(),m.end(),num(m[1]),int(m[2]),None) for m in AM.finditer(t)]
    if any(a[2] is None for a in acts): unres.append(t)
    oth=[(m.start(),m.end(),None,int(m[2]),m[1]) for m in OTHER.finditer(t) if not re.search(r'Amendment\s*\)',m[0]) and not any(a[0]<=m.start()<a[1] for a in acts)]
    allacts=sorted(acts+oth,key=lambda a:a[0])
    ib=list(re.finditer(r'(?:s\. ?\d+[^,]{0,14}, ?)?ibid\.?',t))
    if len(ib)==2 and len(prevacts)==2: allacts=[(x.start(),x.end())+a[2:] for x,a in zip(ib,prevacts)]
    elif ib and last: allacts=sorted(allacts+[(x.start(),x.end())+last for x in re.finditer(r'(?:s\. ?\d+[^,]{0,14}, ?)?ibid\.?',t)],key=lambda a:a[0])
    if allacts: prevacts=allacts
    if allacts: last=allacts[-1][2:]
    lst=[]
    for i,a in enumerate(allacts):
        seg=t[a[0]:allacts[i+1][0] if i+1<len(allacts) else None]
        w=WEF.search(seg); lst.append({'s':a[0],'e':a[1],'n':a[2],'y':a[3],'act':a[4],'wef':f"{int(w[3]):04}-{int(w[2]):02}-{int(w[1]):02}" if w else None})
    notes[(p,k)]=(t,lst)
strip=lambda s:re.sub('[\1-\4]','',s)
def tidy(s):
    s=strip(s).replace('––','—'); s=re.sub(r'\s+',' ',s); s=re.sub(r'\s+([,;:.\)\]])',r'\1',s); s=re.sub(r'\(\s+','(',s); s=re.sub(r'\s*—\s*','—',s); return s.strip()
HEAD=re.compile(r'^[\*\[\s]*(\d{1,3}(?:\s?-?\s?[A-Z]{1,2})?)\s?\.\s*(.*)$',re.S)
arts=[]; part=None; ptitle=''; chap=''; group=''; pmark=[]; pend=[]
seen=set()
order=lambda i:(int(re.match(r'\d+',i)[0]),re.sub(r'\d','',i))
pre=[]
for p,x,s in r['paras']:
    nomark=re.sub('\u27e6.*?\u27e7','',s); u=tidy(nomark)
    if u=='THE CONSTITUTION OF INDIA': continue
    m=re.match(r'^\[?PART ([IVX]+)\s?([AB])?\b\s*(.*)$',u)
    if m and x>150:
        part=m[1]+(m[2] or ''); rest=re.sub(r'[\[\]\*]','',m[3]); cm=re.split(r'CHAPTER [IVX]+\.\s?—\s?',rest)
        ptitle=cm[0].strip(); chap=cm[1] if len(cm)>1 else ''; group=''
        mm=re.match(r'^([A-Z ,&\-]+?)\s+([A-Z][a-z].*)$',chap)
        if mm: chap,group=mm[1],mm[2]
        cont='part'; continue
    m=re.match(r'^\[?CHAPTER [IVX]+\s?\.\s?—\s?(.*)$',u)
    if m: chap=m[1].strip('[] '); group=''; cont='chap'; continue
    if u.isupper() and x>150 and len(u)<60 and not u.startswith('('):
        v=u.strip('[] ')
        if cont=='chap': chap+=' '+v
        else: ptitle+=' '+v
        continue
    h=HEAD.match(tidy(nomark)); aid=re.sub(r'[\s-]','',h[1]) if h else None
    bold='\1' in s[:40] or '\3' in s[:60] or '[' in s[:12]
    if h and x>=95 and part and (not arts or order(aid)>order(arts[-1]['id'])) and re.match(r'[\[A-Z“"*]',h[2]) and order(aid)[0]-(order(arts[-1]['id'])[0] if arts else 0)<=2 and bold:
        arts.append({'id':aid,'part':part,'pt':ptitle.strip(),'ch':chap,'g':group,'raw':[(x,s)],'pg':p}); cont=None; continue
    if x>150 and len(u)<75 and '\3' in s and re.match(r'^\[?[A-Z][a-z]',u) and not re.search(r'[;.:,]$',u) and '(' not in u[:3]:
        group=u.strip('[] '); cont='group'; continue
    if u.startswith('and their Members'): group+=' '+u; continue
    (arts[-1]['raw'] if arts else pre).append((x,s))
def ordn(n): return f"{n}{'th' if 10<=n%100<=20 else {1:'st',2:'nd',3:'rd'}.get(n%10,'th')}"
stats=0; out=[]
for a in arts:
    J='\n'.join(s for _,s in a['raw']); J=strip(J)
    am=[]
    # bracket tracking
    res='';stack=[];i=0;marks=[]
    while i<len(J):
        c=J[i]
        if c=='\u27e6':
            e=J.index('\u27e7',i); mk=J[i+1:e]; i=e+1
            ms=re.match(r'\s*\[',J[i:])
            marks.append([mk,len(res),None,bool(ms)])
            if ms: stack.append(len(marks)-1); i+=ms.end()
            elif (st:=re.match(r'\s*\*(\s*\*)*',J[i:])): i+=st.end()
            continue
        if c=='[': stack.append(-1)
        if c==']' and stack:
            k=stack.pop()
            if k>=0: marks[k][2]=len(res); i+=1; continue
        res+=c; i+=1
    for mk,s0,e0,br in marks:
        pg,k=mk.split(':'); nt=notes.get((int(pg),k.strip()))
        if not nt: continue
        t,ac=nt; inner=tidy(res[s0:e0].replace('\n',' ')) if e0 and br else ''
        am.append({'note':t,'acts':ac,'inner':inner,'whole': s0<=2})
    a['am']=am; a['res']=res; out.append(a)
print('articles',len(arts),[a['id'] for a in arts if a['id'] in('370','371I','238')],'unres',unres[:9])
# titles + body
fin=[]
for a in out:
    ps=a['res'].split('\n'); h=HEAD.match(tidy(ps[0])); rest=h[2]
    m=re.match(r'^(.*?)[\]\.\s]*—\s*(.*)$',rest,re.S)
    omitted=bool(re.search(r'(Omitted|Repealed|Rep\.)[ ,]*(by|\()',rest)) and len(ps)<=3
    title=(m[1] if m else rest).strip('[]. '); body=[]
    if omitted: body=[]
    else:
        L=[(a['raw'][0][0],m[2] if m else '')]+[(a['raw'][i][0] if i<len(a['raw']) else 117,q) for i,q in enumerate(ps) if i]
        for x,q in L:
            q=tidy(q)
            if not q or re.fullmatch(r'[\*\s\.\[\]]+',q): continue
            lv=0 if x<128 else 1 if x<165 else 2
            if re.match(r'^\((i{1,3}|iv|v|vi{0,3}|ix|x)\)',q) and lv and body and re.match(r'^\(\w+\)',body[-1][1]) and body[-1][0]>=1 and not re.match(r'^\(h\)',body[-1][1]): lv=2
            body.append([lv,q])
    fin.append({'id':a['id'],'title':title,'part':a['part'],'partTitle':a['pt'],'chapter':a['ch'],'group':a['g'],'omitted':omitted,'omitNote':rest if omitted else '','body':body,'am':a['am']})

# ── Amendment timeline: one row per Act, in plain words ──
def human(s):
    s=re.sub(r'\bcls\.\s*',"clauses ",s,flags=re.I); s=re.sub(r'\bcl\.\s*',"clause ",s,flags=re.I); s=re.sub(r'\barts?\.?\s*(?=\d)',"Article ",s,flags=re.I)
    return re.sub(r'\s+',' ',s).strip(' ,.;')
def short(s,n=110):
    s=s.strip(); return s if len(s)<=n else s[:n].rsplit(' ',1)[0].rstrip(' ,;:')+'…'
def label(inner):
    m=re.match(r'^((?:\(\w{1,4}\)\s?)+)',inner)
    if m: return 'clause '+m[1].strip()
    if re.match(r'^Provided',inner): return 'a proviso'
    if re.match(r'^Explanation',inner): return 'an Explanation'
    return None
def rows(m):
    t=m['note']; ac=m['acts']; inner=m['inner']; res=[]
    if re.match(r'^See\b',t) or re.match(r'^\d',t): return []
    pos=[(a['s'],a['e']) for a in ac]
    prev=0; subj=''
    for i,a in enumerate(ac[:len(pos)]):
        st,en=pos[i]; pre=t[prev:st]; nxt=pos[i+1][0] if i+1<len(pos) else len(t); post=t[en:nxt]
        w=re.search(r'\([^()]*(?:w\.|retrospective|not notified|to be notified|not enforced)[^()]*(?:\([^()]*\))?[^()]*\)?\)',post); prev=en+(w.end() if w else 0)
        low=pre.lower(); v=None
        for name,rx in (('ins',r'\bins\.|inserted|added'),('subs',r'\bsubs\.|substituted'),('om',r'omitted'),('ren',r're-?numbered|re-?lettered')):
            f=[x.start() for x in re.finditer(rx,low)]
            if f and (v is None or f[-1]>v[1]): v=(name,f[-1])
        if not v: continue
        v=v[0]
        sm=re.match(r'^\s*((?:Original )?(?:The |Certain |Sub-clause|Cls?\.|Arts?\.?|Proviso|Explanation|Clause|Sub-heading).*?)\s*(?:was|were)?\s*(?:ins\.|omitted|subs\.|re-?numbered|re-?lettered)',pre,re.I)
        if sm: subj=human(sm[1])
        cancelled='This amendment was omitted' in pre
        fm=re.search(r'\bfor\s+(“.*?”(?=\s*(?:\(|$|and|with))|cls?\. ?\(\w+\)(?:(?:, ?| and | to )\(\w+\))*|art\.? ?\d+\w*|the proviso|certain words|sub-clause \(\w+\)|marginal heading|.*?(?=\s*\(w\.|$))',post)
        old=human(fm[1]) if fm else ''
        lastact=i==len(ac)-1
        nm=re.search(r'\bfor\s+(“.*?”)',t[en:]) if not lastact else None; new=nm[1] if nm and nm[1]!=old else None
        pm=re.search(r'(“[^”]*”) (?:were |was )?subs\.? for (?:the original (?:figures|words) )?(“[^”]*”) by',pre)
        if pm: old,new=pm[2],pm[1]
        nx=re.search(r'\bfor\s+(“.*?”)',t[en:t.find('(w.',en)] if t.find('(w.',en)>0 else t[en:]) 
        if lastact is False and not pm and i+1<len(ac):
            fut=re.search(r'\bfor\s+(“.*?”)',t[ac[i+1]['e']:]); new=fut[1] if fut and 'further' in t[en:ac[i+1]['s']] else None
        if cancelled: d=(f'Dropped the {ordn(ac[i-1]["n"])} Amendment change before it ever took effect.' if re.search('notified',t) else f'Removed what the {ordn(ac[i-1]["n"])} Amendment had added.')
        elif v=='ins':
            if m['whole'] or re.match(r'^Article',subj): d='Added this Article.'
            elif subj: d=f'Added {subj[0].lower()+subj[1:]}.'
            elif label(inner): d=f'Added {label(inner)}.'
            elif inner: d=f'Added the words “{short(inner)}”.'
            elif not lastact: d='Added wording that was removed later.'
            else: d='Added wording to this Article.'
        elif v=='subs':
            if old.startswith('“') and old.strip('“”')==inner and len(ac)==1: old=''; inner=''
            if re.match(r'^Article \d',old) or (m['whole'] and not old): d='Rewrote this Article.'
            elif old.startswith('“'):
                d=f'Changed {old} to {new}.' if new and len(old)<130 and not old.startswith('“'+new) else f'Changed {short(old,130)}'+('”' if len(old)>130 else '')+(f' to “{short(inner)}”' if inner and a['y']==max(q['y'] for q in ac) and '“'+inner+'”'!=old and not re.search('struck down',t) else '')+'.'
            elif old and old!='certain words': d=f'Rewrote {old}.'
            elif label(inner): d=f'Rewrote {label(inner)}.'
            elif inner and len(ac)==1: d=f'Changed the wording to “{short(inner)}”.'
            else: d='Changed the wording.'
        elif v=='om':
            d=f'Removed {subj[0].lower()+subj[1:]}.' if subj else (f'Removed the wording added by the {ordn(ac[i-1]["n"])} Amendment.' if i and ac[i-1]['n'] else 'Removed earlier wording.')
        else: d=re.sub(r'\s+(?:thereof )?by( the)?$','',human(pre)); d=d[0].upper()+d[1:]+'.'
        d=re.sub(r'\.\.+$','.',d); d=re.sub(r'^(Removed|Added) (proviso|explanation|sub-heading)',lambda m:f"{m[1]} {'an Explanation' if m[2]=='explanation' else 'a proviso' if m[2]=='proviso' else 'the sub-heading'}",d); d=d.replace(',,',',').replace('a a proviso','a proviso')
        d=re.sub(r' to (clause .*?)$',r' to \1',d)
        cut=post[w.start():w.end()] if w else ''
        nf='not notified' in cut or 'to be notified' in cut and not a['wef'] or 'not enforced' in cut
        when=a['wef'] or ('never brought into force' if nf else 'with retrospective effect' if 'retrospective' in cut else None)
        r_={'n':a['n'],'y':a['y'],'d':d}
        if a['act']: r_['act']=a['act']
        if a['wef']: r_['wef']=a['wef']
        elif when: r_['when']=when
        res.append(r_)
    if re.search('struck down|declared invalid',t) and res: res[0]['struck']=True
    return res
PART_INS={'IX':(73,1992,'1993-04-24','Added this Article, with the whole of Part IX.'),'IXA':(74,1992,'1993-06-01','Added this Article, with the whole of Part IXA.'),'IXB':(97,2011,'2012-02-15','Added this Article, with the whole of Part IXB.'),'XIVA':(42,1976,'1977-01-03','Added this Article, with the whole of Part XIVA.')}
EXTRA=json.load(open(sys.argv[2],encoding='utf8'))
NOTES={}
import glob,os
for f in sorted(glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)),'notes-*.txt'))):
    for l in open(f,encoding='utf8'):
        i,g,k=l.rstrip('\n').split('|'); NOTES[i.lstrip('*')]=(g,k,i[0]=='*')
if not any(a['id']=='238' for a in fin):
    k=next(i for i,a in enumerate(fin) if a['id']=='239')
    fin.insert(k,{'id':'238','title':'Application of the provisions of Part VI to States in Part B of the First Schedule','part':'VII','partTitle':'THE STATES IN PART B OF THE FIRST SCHEDULE','chapter':'','group':'','omitted':True,'omitNote':'by the Constitution (Seventh Amendment) Act, 1956 (w.e.f. 1-11-1956)','body':[],'am':[]})
final=[]
def cap(s):
    small={'and','of','the','in','to','with','within','between','as','for'}
    return ' '.join(w if i and w in small else w[:1].upper()+w[1:] for i,w in enumerate(re.sub(r'[\*\[\]]','',s).lower().split())).replace(' Under ',' under ').replace(' Its ',' its ').replace(' Relating to',' relating to').replace('Comptroller and Auditor-general','Comptroller and Auditor-General')
for a in fin:
    rs=[]
    for m in a['am']:
        for r_ in rows(m):
            r_['d']=re.sub(r'\b[Cc]lauses (\(\w+\)\.)$',r'clause \1',r_['d'])
            if r_ not in rs: rs.append(r_)
    if a['id']=='232': a['omitted']=True; a['body']=[]; a['omitNote']='by the Constitution (Seventh Amendment) Act, 1956 (w.e.f. 1-11-1956)'
    if a['omitted']:
        t=a['omitNote']; x=AM.search(t); w=WEF.search(t)
        if x:
            r_={'n':num(x[1]),'y':int(x[2]),'d':'Removed this Article.' if a['id']!='232' else 'Replaced Articles 230 to 232 with new Articles 230 and 231.'}
            if w: r_['wef']=f"{int(w[3]):04}-{int(w[2]):02}-{int(w[1]):02}"
            rs=[r for r in rs if not (r['n']==r_['n'])]+[r_]
        else: print('omitted without act',a['id'],t[-160:])
    if a['part'] in PART_INS and not any(r['d'].startswith('Added this Article') for r in rs):
        n,y,w,d_=PART_INS[a['part']]; rs.append({'n':n,'y':y,'wef':w,'d':d_})
    ex=EXTRA.get(a['id'],{})
    if 'set' in ex: rs=ex['set']
    rs=[r for r in rs if r['n'] not in ex.get('drop',[])]
    rs=[r for r in rs if not any(r['n']==q['n'] and r['d']==q['d'] for q in ex.get('am',[]))]+ex.get('am',[])
    for r in rs:
        r['d']=r['d'].replace(', respectively to',' to').replace('“ ','“')
        if a['id']=='222' and r['n']==7 and '15th' in r['d']: r['d']='Removed the original clause (2).'
        if a['id']=='194' and r['n']==42: r['when']='never brought into force'
        if a['id'] in('225','240') and r['d']=='Removed earlier wording.': r['d']='Removed a proviso.' if a['id']=='225' else 'Removed an entry that was no longer needed.'
    rs.sort(key=lambda r:(r['y'],r['n'] or 0,r.get('wef','')))
    if a['id']=='370': a['body']=[[0,re.sub(r'^“?370\.\s*|[”"]\.?$','',next(q for _,q in a['body'] if 'All provisions of this Constitution' in q))]]
    if a['id']=='168': a['body'][1][1]+=' '+a['body'].pop(2)[1]
    body=[[l,re.sub(r'\s*\((?:date yet to be|date yet to|to be notified)\s(?=shall)',' ',q)] for l,q in a['body']]
    # stray closing brackets from amendments that span whole Parts
    bal=0; nb=[]
    for l,q in body:
        o=''
        for c in q:
            if c=='[': bal+=1
            if c==']':
                if bal==0: continue
                bal-=1
            o+=c
        nb.append([l,o.replace('(date yet to be shall','shall').strip()])
    g,k,fav=NOTES[a['id']]
    o={'id':a['id'],'title':re.sub(r'\s*\.?-$','',re.sub(r'- (?=[A-Z])','-',a['title'])),'part':a['part'],'chapter':cap(a['chapter']),'group':a['group'],'gist':g,'keys':k,'body':nb,'am':rs}
    if fav: o['fav']=True
    if a['omitted']: o['omitted']=True
    if ex.get('note'): o['note']=ex['note']
    if any(r['n']==99 and r.get('struck') for r in rs) and 'note' not in o:
        o['note']='The official text still prints wording from the 99th Amendment (National Judicial Appointments Commission). The Supreme Court struck that amendment down on 16 October 2015, so the earlier system applies.'
    final.append(o)
parts={}
for a in fin: parts.setdefault(a['part'],cap(a['partTitle']))
json.dump({'asOf':'2026-09-10','parts':parts,'articles':final},open(sys.argv[3],'w',encoding='utf8'),ensure_ascii=False,separators=(',',':'))
print(len(final),'written',os.path.getsize(sys.argv[3]),'missing notes',[i for i in NOTES if i not in {a['id'] for a in final}]); print(parts)
