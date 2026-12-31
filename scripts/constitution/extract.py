import sys,re,json; sys.path.insert(0,sys.argv[1])
import pymupdf as fitz
d=fitz.open(sys.argv[2]); out=sys.argv[3]
OPEN='\u27e6'  # marker glyphs
def lines(pg):
    rows=[]
    for b in pg.get_text('dict')['blocks']:
        for l in b.get('lines',[]):
            sp=[s for s in l['spans'] if s['text']!='']
            if not any(s['text'].strip() for s in sp): continue
            rows.append([l['bbox'][0],l['bbox'][3],sp])
    rows.sort(key=lambda r:(round(r[1]),r[0]))
    m=[]
    for r in rows:
        if m and abs(m[-1][1]-r[1])<=5 and True:
            m[-1][2]+= [{'text':' ','size':14,'font':'','flags':0}]+r[2]; m[-1][0]=min(m[-1][0],r[0])
        else: m.append(r)
    for r in m: pass
    return m
def txt(sp): return ''.join(s['text'] for s in sp)
PUA=re.compile('[\ue000-\uf8ff]')
def clean(s): return re.sub(r'\s+',' ',s.replace('\u00ad','')).strip()
start=next(i for i in range(len(d)) if 'WE, THE PEOPLE' in d[i].get_text())
end=next(i for i in range(start+100,len(d)) if re.search(r'395\.\s*Repeals',d[i].get_text()))+1
paras=[]; notes={}; warn=[]
for p in range(start,end):
    ls=lines(d[p]); body=[]; foot=[]; inf=False
    for x,y,sp in ls:
        t=clean(txt(sp)); big=max(s['size'] for s in sp if s['text'].strip())
        if y<105 and (re.search(r'THE CONSTITUTION OF INDIA|^\(Part|^\d+$',t)): continue
        if re.fullmatch(r'\d{1,3}',t) and y>700: continue
        if not inf and y>150 and (big<=13.2 and re.match(r'^(1\s?\.|\*+)\s*\S',t) or big<=11.6 and y>350 and len(t)>20): inf=True
        (foot if inf else body).append((x,y,sp,t,big))
    cur=None
    for x,y,sp,t,big in foot:
        m=re.match(r'^(\d{1,2}|\*+)\s?\.?\s*(?=[A-Z"\u201c\u2018*])(.*)',t)
        if m and (cur is None or (m[1].isdigit() and int(m[1])==(cur if isinstance(cur,int) else 0)+1) or m[1][0]=='*'):
            cur=int(m[1]) if m[1].isdigit() else m[1]; notes[(p,cur)]=m[2]
        elif cur is not None: notes[(p,cur)]+=' '+t
    prev=None; pright=999
    for x,y,sp,t,big in body:
        right=max(q['bbox'][2] for q in sp if q['text'].strip() and 'bbox' in q)
        s=''; bold=False; ital=False
        first=True
        for q in sp:
            tt=PUA.sub('',q['text'])
            if q['size']<=10.6 and re.fullmatch(r'\s*(\d{1,2}|\*)\s*',tt) :
                s+=OPEN+f"{p}:{tt.strip()}\u27e7"; continue
            f=q['font']
            if tt.strip():
                b='Bold' in f; i='Italic' in f
                tt=('\u0001'+tt+'\u0002') if b else ('\u0003'+tt+'\u0004') if i else tt
            s+=tt
        plain=re.sub(r'\u27e6.*?\u27e7','',re.sub('[\u0001-\u0004]','',s)).strip()
        centered = x>150 and len(plain)<75
        new = prev is None or (x>prev+10) or re.match(r'^[\[*“"]*\((\d{1,2}[A-Z]{0,2}|[a-z]{1,2}|[ivx]+|[A-Z]{1,2})\)',plain) and x>=100 or re.match(r'^\[?(Provided|Explanation)',plain) and x>=100 or re.match(r'^[\*\[\s]*\d{1,3}-?[A-Z]{0,2}\.\s*\[?\s*[A-Z]',plain) and x>=100
        if prev is None and paras and x<100: new=False
        if not new and prev is not None and x<=100 and paras[-1][1]>=130 and prev>=110 and (paras[-1][3] or pright<430) : new=True
        if new: paras.append([p,x,s.strip(),False])
        else:
            paras[-1][2]+=' '+s.strip()
            if 105<=x<paras[-1][1]: paras[-1][3]=True
        prev=x; pright=right
json.dump({'paras':[q[:3] for q in paras],'notes':[[a,str(b),clean(c)] for (a,b),c in notes.items()]},open(out,'w',encoding='utf8'),ensure_ascii=False)
print(start,end,len(paras),len(notes))
