import json, re, os, sys, shutil, collections
from PIL import Image
S=sys.argv[1]; PUB=sys.argv[2]
rows=json.load(open(S+'/map/rows.json'))
log={}
for l in open(S+'/log.jsonl'):
    j=json.loads(l); log[j['rel'].lstrip('./')]=j
FIX=[(r'\bAgains\b','Against'),(r'\bArround\b','Around'),(r'\bSrtict\b','Strict'),(r'\bPunche\b','Punches'),(r'\bThoraic\b','Thoracic'),
 (r'\bPectorial\b','Pectoral'),(r'Depresor Re$','Depressor Release'),(r'\bRevers\b','Reverse'),(r'^Dumbell\b','Dumbbell'),(r'\bExtensi$','Extension'),
 (r'\bHea$','Head'),(r'\bPulldo$','Pulldown'),(r'\bon a Cha$','on a Chair'),(r'Shoulders Tran$','Shoulder Transition'),(r'\bAttachm$','Attachment'),
 (r'^Reverse Crunch M$','Reverse Crunch'),(r' 11\.40\.53$',''),(r' 3qPOV$',' (3/4 View)'),(r' FPOV$',' (Front View)'),(r'\s*POV\)',' View)'),(r'\(Side\s+View\)','(Side View)'),(r'\(Front\s+View\)','(Front View)'),(r'\(Back\s+View\)','(Back View)'),
 (r'\bSaggital\b','Sagittal'),(r'\bWoodchoper\b','Woodchopper'),(r'StepOut','Step Out'),(r'^Barbell Side Bent$','Barbell Side Bend'),
 (r'^(.*) Butt$',r'\1: Wrong vs Right'),(r'^Band Straight$','Band Straight Back Seated Row'),(r'\(Down Up\)','(High to Low)'),(r'\(Up Down\)','(Low to High)'),
 (r'\(Left\)$',''),(r'Agains Wall','Against Wall'),(r'\bBenche$','Benches')]
def disp(n):
    for a,b in FIX: n=re.sub(a,b,n)
    return n.strip()
match={}
for l in open(S+'/map/match.txt',encoding='utf8'):
    if '=' in l: a,b=l.rstrip('\n').split('=',1); match[a]=b
MUSF={'ABDOMINAIS':'abdomen','BICEPS':'biceps','COSTAS':'costas','OMBRO':'ombros','OMBROS':'ombros','PEITO':'peito','PERNA':'pernas','TRICEPS':'triceps',
 'ANTEBRAÇO':'antebraco','ANDEBRAÇO':'antebraco','TRAPÉZIO':'trapezio','PANTURRILHA':'panturrilha','PANTURRILHAS':'panturrilha'}
MOB={'ALONGAMENTO','MOBILIDADE','LIBERAÇÃO MIOFASCIAL','YOGA','ROLINHO'}
CARD={'CARDIO','PLIOMETRIA','AGILIDADE E COORDENAÇÃO','ESPECÍFICOS MODALIDADES'}
KW=[(r'stretch|pose|roll |^roll|yoga|mobility|neck|mouth|posture|lotus|brettzel|shin box|pass through|circle|rotation stretch|child|happy baby|pigeon|dancer|reach|nudge|criss cross|seal|sphinx|locust|staff','mobilidade'),
 (r'calf|heel raise|tibialis|foot inversion','panturrilha'),
 (r'glute|hip thrust|kickback|donkey|abduct|clam|bridge|hip extension|side kick|butt kick with','gluteos'),
 (r'crunch|plank|sit up|leg raise|knee raise|twist|v up|v hold|climber|dead bug|toe tap|toe touch|heel touch|scissor|flutter|wiper|pike|windmill|roll up|hip raise|superman|boat|front lever|rollout|ab |side bend|woodchop|l sit|cycling|knees to elbow|elbow to knee|elbow touch','abdomen'),
 (r'squat|lunge|leg press|leg extension|leg curl|hamstring|deadlift|rdl|good morning|step up|adduct|thruster|clean|snatch|carry|sled|hack','pernas'),
 (r'push up|chest|fly|pec|bench press|floor press|svend|dip|planche','peito'),
 (r'row|pull up|chin up|pulldown|lat |pull in|pullover','costas'),
 (r'triceps|skull','triceps'),(r'curl','biceps'),(r'shrug','trapezio'),
 (r'shoulder|raise|press|ys$|handstand|rear delt|face pull|external rotation|internal rotation','ombros'),
 (r'wrist|forearm|pinch','antebraco'),
 (r'jump|jack|run|burpee|skip|hop|punch|jab|hook|step|walk|treadmill|elliptical|wave|feet|kick|skater|knee drive|swing','cardio')]
def cat_of(r,name):
    parts=r['path'].split('/'); n=name.lower()
    for p in parts[::-1]:
        if p in MUSF:
            c=MUSF[p]
            if c=='pernas':
                if re.search(r'calf',n): return 'panturrilha'
                if re.search(r'glute|hip thrust|kickback|abduct|bridge|hip extension|pull through|swing',n): return 'gluteos'
            if c=='ombros' and re.search(r'shrug',n): return 'trapezio'
            return c
    if set(parts)&MOB and not re.search(r'push up|squat|clam|abduction|bridge',n): return 'mobilidade'
    if set(parts)&CARD: return 'cardio'
    for rx,c in KW:
        if re.search(rx,n): return c
    return 'mobilidade'
OVR={'Bodyweight Lying Legs Curl':'pernas','Dumbbell Seated External Rotation':'ombros','Butt Kick with Row':'cardio','Dumbbell Decline Overhead Sit Up':'abdomen',
 'Band Alternate Low Chest Fly':'peito','Resistance Band Sitting Reverse Butterfly on a Chair':'ombros','Back Pec Stretch':'mobilidade','Dumbbell Plank Jack':'cardio',
 'Weighted Dumbbell Lying Knee Raise':'abdomen','Lever Kneeling Twist':'abdomen','Medicine Ball Rotary Throw':'abdomen','Lying Hip Internal Rotation Pullover':'mobilidade',
 'Suspender Power Pull':'costas','Suspender Scapular Retraction':'costas','Resistance Band Pull Through':'gluteos','High Knee on a Padded Stool':'abdomen',
 'Open and Knee Tuck on a Padded Stool':'abdomen','Bodyweight Single Leg RDL':'pernas','Cross Body Heel Tap':'cardio','Side Lying Legs Lift':'gluteos','Mountain Climber Lunge':'cardio'}
def musc_of(c,n):
    if c=='pernas': return 'posterior' if re.search(r'deadlift|rdl|good morning|leg curl|hamstring|hyperext',n) else 'quadriceps'
    return {'antebraco':'biceps','trapezio':'costas'}.get(c,c)
def equip_of(r,n):
    p=r['path']
    if re.search(r'\b(band|resistance band|miniband)\b',n) or 'SUPERBAND' in p or 'MINIBAND' in p: return 'elastico'
    if 'KETTLEBELL' in p or 'kettlebell' in n: return 'kettlebell'
    if re.search(r'^ring\b',n): return 'academia'
    if re.search(r'pull up|chin up|hanging',n) and 'chair' not in n: return 'barrafixa'
    if re.search(r'smith|cable|lever|sled|machine|suspender|\bring\b|landmine|medicine ball|stability ball|exercise ball|bosu|treadmill|elliptical|wave machine|parallel bars|trap bar|safety bar',n) or 'MAQUINA' in p or 'CABO' in p: return 'academia'
    if 'BARRAS' in p or re.search(r'barbell|ez bar',n): return 'barra'
    if 'HALTERES' in p or re.search(r'dumbbell|dumbell',n): return 'halteres'
    if re.search(r'pull up|chin up|hanging',n) and 'chair' not in n: return 'barrafixa'
    if 'CARDIO' in p and not 'FUNCIONAL' in p: return 'cardio'
    return 'corpo'
def lvl_of(n):
    if re.search(r'advanced|handstand|planche|l sit|pistol|snatch|clean|front lever|\bkipping|dragon|single leg squat|box jump|dive bomber',n): return 4
    if re.search(r'beginner|kneeling plank|assisted|on knees|from knees|stretch|pose|roll|wall|chair|walk',n): return 1
    if re.search(r'jerk|thruster|burpee|renegade|v up|pike|ring',n): return 3
    return 2
os.makedirs(PUB+'/ex/t',exist_ok=True)
def slugify(s): return re.sub(r'[^a-z0-9]+','-',s.lower()).strip('-')[:60].strip('-')
used=set(); new=collections.OrderedDict(); attach=collections.OrderedDict(); total=0
for r in rows:
    L=log[r['rel']]; src=S+'/webp/'+L['slug']+'.webp'
    raw=r['name']; name=disp(raw); g=r['g']
    target=match.get(raw)
    key=target or name
    holder = attach if target else new
    ent = holder.setdefault(key,{'m':'','f':'','r':r,'name':name})
    if ent[g]:
        # duplicate for same sex: keep as its own entry
        if target is None: continue
        holder=new; ent=new.setdefault(name,{'m':'','f':'','r':r,'name':name})
        if ent[g]: continue
    base=slugify(name)+'-'+g; s=base; i=2
    while s in used: s=f'{base}{i}'; i+=1
    used.add(s)
    shutil.copy(src,f'{PUB}/ex/{s}.webp'); total+=os.path.getsize(src)
    im=Image.open(src); im.seek(min(im.n_frames-1, im.n_frames//2)); t=im.convert('RGB'); t.thumbnail((112,112)); t.save(f'{PUB}/ex/t/{s}.webp',quality=60)
    ent[g]=s
out_new=[]
for k,e in new.items():
    n=e['name'].lower(); c=OVR.get(e['name']) or cat_of(e['r'],e['name'])
    out_new.append([e['name'],[c],musc_of(c,n),lvl_of(n),equip_of(e['r'],n),e['m'],e['f']])
out_match={k:[e['m'],e['f']] for k,e in attach.items()}
js='/* animações (WebP) — gerado por tools/build.py */\nconst GIF_MATCH = '+json.dumps(out_match,ensure_ascii=False,separators=(',',':'))+';\nconst GIF_NEW = '+json.dumps(out_new,ensure_ascii=False,separators=(',',':'))+';\n'
open(S+'/map/gifdata.js','w').write(js)
print('match',len(out_match),'new',len(out_new),'files',len(used),'MB',round(total/1e6,1))
print(collections.Counter(x[1][0] for x in out_new)); print(collections.Counter(x[4] for x in out_new))
