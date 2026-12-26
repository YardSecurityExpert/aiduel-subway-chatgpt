import zipfile,csv,io,json,sys
z=zipfile.ZipFile(sys.argv[1])
def read(k):return csv.reader(io.TextIOWrapper(z.open(k+'.txt'),encoding='utf-8-sig'))
st={r[0]:[r[1],float(r[2]),float(r[3])] for r in read('stops') if r[0]!='stop_id'}
tr={r[2]:[r[7],r[3]] for r in read('trips') if r[0] in ('L991','L992','L993')}
sh={s:[] for s,h in tr.values()}
for r in read('shapes'):
 if r[0] in sh:sh[r[0]].append([float(r[1]),float(r[2])])
def sec(t):
 h,m,s=map(int,t.split(':'));return h*3600+m*60+s
for r in read('stop_times'):
 if r[0] in tr:tr[r[0]].append([st[r[3]][0],sec(r[1]),sec(r[2])])
depth=json.load(open('depths.json'))
net={}
for i,line in enumerate('ABC',1):
 names={k[1:]:v for k,v in depth.items() if k.startswith(line)}
 trips=[v for v in tr.values() if v[0].startswith('L99'+str(i)+'V')]
 path=max((sh[t[0]] for t in trips),key=len)
 stops=[]
 for n,d in names.items():
  def dist(a,b):return ((a[0]-b[0])**2+(.64*(a[1]-b[1]))**2)**.5*111320
  e,p,b=min((dist(a[1:],b),j,a[1:]) for a in st.values() if a[0]==n for j,b in enumerate(path))
  stops.append([p,n,d,b,round(e)])
 stops.sort()
 print(line,len(path),[(s[1],s[-1]) for s in stops],set(s[0] for t in trips for s in t[2:])-names.keys())
 net[line]=dict(path=path,stops=stops)
json.dump(net,open(sys.argv[2]+'/network.json','w'),ensure_ascii=False)
json.dump(tr,open(sys.argv[2]+'/trips.json','w'),ensure_ascii=False,separators=(',',':'))
