import json,re,collections,sys
d=json.load(open('../lib.json'))
R={
'peito':[('Parte de cima do peito',r'inclin|incline|low.to.high|de baixo para cima|low (cable )?fly|low chest fly|upper chest|reverse grip (bench|press)|pegada invertida'),
         ('Parte de baixo do peito',r'declin|decline|\bdips?\b|paralela|mergulho|high.to.low|de cima para baixo'),
         ('Meio do peito',r'.')],
'ombros':[('Trapézio',r'shrug|encolhimento|elevação de ombros'),('Manguito rotador',r'rota(ção|tion) (externa|interna)|external rot|internal rot|cuban|cubano'),('Parte de trás do ombro',r'rear|posterior|reverse fly|face pull|inverso|invertid|crucifixo inverso|y.?raise|\bys\b|pull.?apart|em y\b'),
          ('Lateral do ombro',r'lateral raise|elevação lateral|\blateral\b|upright row|remada alta'),
          ('Frente do ombro',r'front raise|elevação frontal|frontal|press|desenvolvimento|militar|arnold|push press|pike|handstand|parada de mão'),
          ('Ombro todo',r'.')],
'costas':[('Pescoço',r'pescoço|neck'),('Parte de trás do ombro',r'face pull|rear delt|reverse fly|reverse raise'),('Trapézio',r'shrug|encolhimento|trap'),
          ('Lombar',r'hyperext|back extension|extensão (lombar|de tronco)|hiperext|good morning|bom dia|superman|lombar|deadlift|terra(?! romeno)|rack pull'),
          ('Largura das costas (dorsal)',r'pull.?down|pull.?up|chin|puxada|barra fixa|pullover|\blat\b|lats|dorsal|pulley|depress'),
          ('Meio das costas (espessura)',r'\brow\b|remada|rowing'),
          ('Costas (geral)',r'.')],
'biceps':[('Antebraço',r'punho|wrist|pinça|aperto|hand.?grip|grip strength|fazendeiro|farmer|rolo|dedos|riquixá|garra'),('Braquial e antebraço',r'hammer|martelo|reverse|invers|invertid|pronad|neutral|neutra|zottman'),
          ('Cabeça longa (pico do bíceps)',r'inclin|incline|drag|arrastad|bayesian|behind|atrás|close.grip|pegada fechada'),
          ('Cabeça curta (parte de dentro)',r'preacher|scott|concentra|spider|aranha|wide.grip|pegada aberta|aberta|lying|deitad'),
          ('Bíceps todo',r'.')],
'triceps':[('Tríceps e parte de baixo do peito',r'paralela|\bdips?\b|mergulho'),('Tríceps e peito',r'supino|bench press|flexão|push.?up|jm press|floor press|board press'),('Cabeça longa (parte de trás/cima)',r'overhead|acima da cabeça|francês|french|skull|testa|lying|deitad|pullover|over.?head'),
           ('Cabeça medial (perto do cotovelo)',r'reverse|invertid|supinad|underhand'),
           ('Cabeça lateral (parte de fora)',r'push.?down|press.?down|pulley|polia|cable|cabo|barra v|corda|rope|kickback|coice'),
           ('Tríceps todo',r'.')],
'quadriceps':[('Parte de dentro da coxa (adutores)',r'adduct|adutor|adução|sumo|wide.stance|copenhag'),
              ('Frente da coxa (quadríceps)',r'extensora|leg extension|extension|sissy|front squat|frontal|hack|narrow|fechad|close.stance|cyclist|heel.elevated'),
              ('Coxa e glúteo',r'squat|agachamento|lunge|afundo|avanço|búlgaro|bulgarian|leg press|step.?up|subida|split|passada|pistol|thruster|wall sit|cadeira'),
              ('Frente da coxa (quadríceps)',r'.')],
'posterior':[('Posterior e glúteo',r'stiff|romanian|romeno|rdl|good morning|bom dia|deadlift|terra|hip hinge|kettlebell swing|swing|pull.?through'),
             ('Parte de trás da coxa',r'.')],
'gluteos':[('Lateral do glúteo (glúteo médio)',r'abduct|abdução|abdutor|clam|ostra|lateral walk|side.?lying|deitado de lado|fire hydrant|hidrante|monster|monstro|side|\blateral\b|side step|band walk'),
           ('Glúteo inteiro (glúteo máximo)',r'.')],
'panturrilha':[('Parte de baixo da panturrilha (sóleo)',r'seated|sentad|sóleo|soleus|bent.knee'),
               ('Parte de cima da panturrilha (gastrocnêmio)',r'.')],
'abdomen':[('Laterais (oblíquos)',r'obliq|oblíq|twist|rotation|rotação|rotat|side|\blateral\b|woodchop|lenhador|bicycle|bicicleta|heel touch|toca(r)? (o )?calcanhar|russian|russo|windmill|moinho|cross|cruzad|pallof|torção|windshield|limpador'),
           ('Parte de baixo do abdômen',r'leg raise|elevação de pernas|eleva(ção)? (das )?pernas|reverse crunch|abdominal reverso|reverso|knee raise|knee.?up|joelhos? ao peito|infra|flutter|scissor|tesoura|hanging|suspens|leg lift|pernas|toes to bar|hip raise|v.?up|jackknife|canivete'),
           ('Parte de cima do abdômen',r'crunch|abdominal|sit.?up|supra|roll.?out|ab roller|rodinha|curl.?up'),
           ('Core inteiro (estabilização)',r'plank|prancha|hollow|dead.?bug|inseto|bird.?dog|vacuum|vácuo|carry|carregamento|mountain|alpinista|bear|urso|l.?sit|stability|bola'),
           ('Abdômen todo',r'.')],
}
out=[];cnt=collections.Counter()
for e in d:
  rules=R.get(e['m'])
  if not rules: continue
  n=e['n'].lower()
  for lab,rx in rules:
    if re.search(rx,n): out.append((e['m'],lab,e['n'])); cnt[(e['m'],lab)]+=1; break
json.dump({e[2]:e[1] for e in out},open('foco.json','w'),ensure_ascii=False)
for k,v in sorted(cnt.items()): print(k,v)
print(len(out))
