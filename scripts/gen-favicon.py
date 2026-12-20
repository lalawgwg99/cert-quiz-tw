from PIL import Image, ImageDraw
BG=(247,245,239); FG=(199,91,18)
# geometry measured from existing 192 favicon (bbox x27-165 y39-158)
PTS=[(42,103),(80,143),(151,54)]; W=30
S=8; N=192*S
im=Image.new('RGB',(N,N),BG); d=ImageDraw.Draw(im)
pts=[(x*S,y*S) for x,y in PTS]
d.line(pts,fill=FG,width=W*S,joint='curve')
for x,y in (pts[0],pts[-1]):
    r=W*S/2; d.ellipse([x-r,y-r,x+r,y+r],fill=FG)
master=im.resize((512,512),Image.LANCZOS)
master.save('/home/hatch/workspace/exam-quiz/favicon-512.png')
for size,name in [(192,'favicon-192.png'),(32,'favicon-32.png'),(16,'favicon-16.png'),(180,'apple-touch-icon.png')]:
    master.resize((size,size),Image.LANCZOS).save(f'/home/hatch/workspace/exam-quiz/{name}')
# keep favicon.png = 192 for backward compat
master.resize((192,192),Image.LANCZOS).save('/home/hatch/workspace/exam-quiz/favicon.png')
master.save('/home/hatch/workspace/exam-quiz/favicon.ico',sizes=[(16,16),(32,32),(48,48)])
# verify vs original geometry at 192
chk=master.resize((192,192),Image.LANCZOS); px=chk.load()
xs=[x for x in range(192) for y in range(192) if sum(abs(a-b) for a,b in zip(px[x,y],BG))>120]
ys=[y for x in range(192) for y in range(192) if sum(abs(a-b) for a,b in zip(px[x,y],BG))>120]
print('new bbox',min(xs),max(xs),min(ys),max(ys),'(orig 27 165 39 158)')
