# our own scrollwork: a vine with spirals, drawn by maths. white = metal thread, alpha = shape
import numpy as np,math,paths
from PIL import Image,ImageDraw,ImageFilter
def spiral(d,x,y,a0,r0,turns,sg,w,S):
    n=70;P=[]
    for i in range(n+1):
        t=i/n;r=r0*(1-t)**.85;a=a0+sg*turns*2*math.pi*t;P.append((x+r*math.cos(a),y+r*math.sin(a),w*(1-.72*t)))
    for x_,y_,w_ in P:d.ellipse([(x_-w_)*S,(y_-w_)*S,(x_+w_)*S,(y_+w_)*S],fill=255)
    for (a,b,w1),(c,e,w2) in zip(P,P[1:]):d.line([a*S,b*S,c*S,e*S],fill=255,width=max(1,int(2*w2*S)))
    d.ellipse([(P[-1][0]-w*1.3)*S,(P[-1][1]-w*1.3)*S,(P[-1][0]+w*1.3)*S,(P[-1][1]+w*1.3)*S],fill=255)
def leaf(d,x,y,a,l,w,S):
    P=[];Q=[]
    for i in range(17):
        t=i/16;q=w*math.sin(math.pi*t**.7);b=a+.5*t;cx,cy=x+l*t*math.cos(b),y+l*t*math.sin(b);P.append(((cx-q*math.sin(b))*S,(cy+q*math.cos(b))*S));Q.append(((cx+q*math.sin(b))*S,(cy-q*math.cos(b))*S))
    d.polygon(P+Q[::-1],fill=255)
def save(m,p,size):
    m=m.filter(ImageFilter.MaxFilter(5)).resize(size,Image.LANCZOS);Image.merge('RGBA',[Image.new('L',size,255)]*3+[m]).save(p)
def band(p):
    S=2;W,H=1024,256;m=Image.new('L',(W*S,H*S),0);d=ImageDraw.Draw(m)
    for y in(14,242):d.line([0,y*S,W*S,y*S],fill=255,width=7*S)
    for y in(28,228):d.line([0,y*S,W*S,y*S],fill=255,width=2*S)
    f=lambda x:128+44*math.sin(2*math.pi*x/512)
    P=[(x*S,f(x)*S) for x in range(0,W+1,4)];d.line(P,fill=255,width=8*S,joint='curve')
    for k in range(-1,3):
        for sg,ph in((1,0),(-1,256)):
            cx=k*512+128+ph;y=128+(-sg)*-10
            spiral(d,cx,128-sg*-6,math.pi*(.5 if sg>0 else 1.5)*1,56,1.6,sg,4.2,S);spiral(d,cx+118,128+sg*52,math.pi*(1.1 if sg>0 else .9),30,1.3,-sg,3.2,S)
            for a in(.35,-.35,2.8):leaf(d,cx+60,f(cx+60),a*sg,46,8,S)
    save(m,p,(W,H))
def panel(p):
    S=2;W=512;m=Image.new('L',(W*S,W*S),0);d=ImageDraw.Draw(m);c=W/2
    for sx in(1,-1):
        X=lambda x:c+sx*x
        A=lambda a:a if sx>0 else math.pi-a
        for x,y,a,r,t,sg,w in((78,150,2.6,78,1.7,1,5),(92,300,3.6,88,1.7,-1,5),(60,425,2.7,52,1.4,1,4),(180,225,3.1,52,1.5,1,4),(170,390,3.8,46,1.4,-1,3.6),(160,80,2.2,42,1.3,-1,3.6)):spiral(d,X(x),y,A(a),r,t,sg*sx,w,S)
        for x,y,a,l in((20,60,1.0,90),(20,210,.9,95),(18,360,.8,80),(120,240,-.7,80),(130,330,.2,80)):leaf(d,X(x),y,A(a),l,10,S)
        d.line([(X(q[0])*S,q[1]*S) for q in((6,20),(14,130),(5,250),(14,370),(5,496))],fill=255,width=6*S,joint='curve')
    save(m,p,(W,W))
