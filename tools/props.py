# Grocery props: built from several shapes each so they read as real packs (label panels with names,
# sealed pouch tops, lids, label bands, glass with contents). No pictures: the scene format has no image textures.
MAT={'box':'paper','bag':'plastic','cyl':'steel','jar':'glass','bottle':'plastic','cups':'plastic'}
PAPER_BAGS={'flour','bigbag','walnuts','mullkit','crackers'}
def mm(v): return 0 if abs(v)<1e-9 else "%g mm"%round(v,1)
def rgb(c): return [int(c[i:i+2],16) for i in (1,3,5)]
def shade(c,f):
    return '#%02x%02x%02x'%tuple(max(0,min(255,int(v*f))) for v in rgb(c))
def mix(c,d,t):
    a,b=rgb(c),rgb(d)
    return '#%02x%02x%02x'%tuple(int(a[i]*(1-t)+b[i]*t) for i in range(3))
def lum(c):
    r,g,b=rgb(c); return 0.299*r+0.587*g+0.114*b
def panel(c):
    """label colours: (panel, ink, accent) that contrast with the pack colour c"""
    if lum(c)>165: return shade(c,0.45) if lum(c)<235 else '#3b4a5c', '#ffffff', mix(c,'#c8452e',0.75)
    return mix(c,'#ffffff',0.88), shade(c,0.55), mix(c,'#ffffff',0.45)
def G(s):
    s["ghost"]=True; return s
def label(text,lw,lh,y,z,pc,ink,rot):
    """flat name panel on the face toward the cabinet front (-y), or on -x when the pack stands a quarter turned"""
    s=G({"box":[mm(lw),mm(lh),"0.8 mm"],"round":"2 mm","color":pc,"finish":"matte","text":text,"ink":ink})
    s["at"]=[0,mm(y),mm(z)]; s["turn"]=["90 deg",0,0]
    return s
def shapes(it,rot=False,a=None,b=None):
    id_,name,shape,w,d,h,col,_=it
    if a is None: a,b=(d,w) if rot else (w,d)
    pc,ink,acc=panel(col)
    out=[]
    if id_=='sponge':
        return [{"box":[mm(a),mm(b),mm(h*0.72)],"round":"4 mm","at":[0,0,mm(h*0.36)],"color":col,"finish":"fabric"},
                G({"box":[mm(a),mm(b),mm(h*0.28)],"round":"3 mm","at":[0,0,mm(h*0.86)],"color":"#3f7d45","finish":"fabric"})]
    if shape=='box':
        out=[{"box":[mm(a),mm(b),mm(h)],"round":"2 mm","at":[0,0,mm(h/2)],"color":col,"finish":"matte"},
             G({"box":[mm(a+0.6),mm(b+0.6),mm(h*0.14)],"at":[0,0,mm(h*0.93-0.5)],"color":acc,"finish":"matte"}),
             G({"box":[mm(a*0.62),"1.2 mm","0.6 mm"],"at":[0,0,mm(h+0.3)],"color":shade(col,0.7)}),
             label(name,a*0.86,h*0.46,-(b/2+0.5),h*0.52,pc,ink,rot),
             G({"box":[mm(a*0.86),mm(h*0.1),"0.8 mm"],"at":[0,mm(-(b/2+0.5)),mm(h*0.16)],"turn":["90 deg",0,0],"color":acc,"finish":"gloss"})]
    elif shape=='bag':
        fin='matte' if id_ in PAPER_BAGS else 'gloss'
        rolled=id_.startswith('roll') or id_ in ('coffee','flour')
        t=b; top=h-(t*0.55 if rolled else 0)
        # pouch seen from the side: gusset foot, full belly, pinched to a flat heat seal
        prof=[[-t*0.46,0],[t*0.46,0],[t*0.5,top*0.12],[t*0.5,top*0.5],[t*0.36,top*0.74],[t*0.07,top*0.9],[t*0.05,top],
              [-t*0.05,top],[-t*0.07,top*0.9],[-t*0.36,top*0.74],[-t*0.5,top*0.5],[-t*0.5,top*0.12]]
        body={"prism":[[mm(x),mm(z)] for x,z in prof],"width":mm(a),"color":col,"finish":fin,"turn":[0,0,"90 deg"]}
        out=[body]
        if rolled:  # top rolled down and held by a clip
            out+= [G({"tube":[[mm(-a/2),0,mm(top)],[mm(a/2),0,mm(top)]],"d":mm(t*0.5),"color":shade(col,0.9),"finish":fin}),
                   G({"box":[mm(a*0.22),mm(t*0.62),mm(t*0.5)],"round":"3 mm","at":[0,0,mm(top)],"color":"#d8d8d4","finish":"metal"})]
        else:
            out+= [G({"box":[mm(a),mm(t*0.12),mm(top*0.09)],"at":[0,0,mm(top*0.955)],"color":shade(col,0.82),"finish":fin})]
        out+= [label(name,a*0.8,top*0.3,-(t*0.5+0.5),top*0.31,pc,ink,rot),
               G({"box":[mm(a*0.8),mm(top*0.045),"0.8 mm"],"at":[0,mm(-(t*0.5+0.5)),mm(top*0.115)],"turn":["90 deg",0,0],"color":acc,"finish":"gloss"})]
    elif shape=='cyl':
        r=w/2; lid=min(8,h*0.18)
        out=[{"cylinder":[mm(w),mm(h-lid)],"at":[0,0,mm((h-lid)/2)],"color":col,"finish":"metal" if id_ in('teatin','jaffa') else "gloss"},
             G({"cylinder":[mm(w+1.2),mm(h*0.46)],"at":[0,0,mm(h*0.45)],"color":pc,"finish":"matte"}),
             G({"cylinder":[mm(w+1.6),mm(h*0.07)],"at":[0,0,mm(h*0.45)],"color":acc,"finish":"gloss"}),
             G({"cylinder":[mm(w+2.4),mm(lid)],"at":[0,0,mm(h-lid/2)],"color":shade(col,0.62) if lum(col)<200 else "#c9ccd0","finish":"metal" if id_!='snackcup' else "gloss"}),
             G({"cylinder":[mm(w*0.8),"0.8 mm"],"at":[0,0,mm(h+0.4)],"color":shade(col,0.8) if lum(col)<200 else "#dfe2e6","finish":"metal"})]
    elif shape=='jar':
        r=w/2; lid=16
        out=[{"lathe":[[0,0],[mm(r*0.92),0],[mm(r),mm(6)],[mm(r),mm((h-lid)*0.82)],[mm(r*0.82),mm(h-lid-2)],[mm(r*0.82),mm(h-lid)]],"wall":"3 mm","color":"#eef4f2","finish":"glass"},
             G({"cylinder":[mm(w-7),mm((h-lid)*0.78)],"at":[0,0,mm(4+(h-lid)*0.39)],"color":col,"finish":"matte"}),
             G({"cylinder":[mm(w+1),mm(h*0.3)],"at":[0,0,mm(h*0.38)],"color":pc,"finish":"matte"}),
             G({"cylinder":[mm(w+1.4),mm(h*0.05)],"at":[0,0,mm(h*0.38)],"color":acc}),
             G({"cylinder":[mm(r*1.78),mm(lid)],"at":[0,0,mm(h-lid/2)],"color":"#2b2b2d" if id_!='mulljar' else "#b99a3c","finish":"metal"})]
    elif shape=='bottle':
        r=min(w,d)/2; cap=18; n=r*0.36
        clear = id_=='cornoil'
        out=[{"lathe":[[0,0],[mm(r*0.9),0],[mm(r),mm(8)],[mm(r),mm(h*0.6)],[mm(r*0.8),mm(h*0.7)],[mm(n),mm(h*0.84)],[mm(n),mm(h-cap)],[0,mm(h-cap)]],"color":col,"finish":"glass" if clear else "gloss"},
             G({"cylinder":[mm(2*r+1),mm(h*0.3)],"at":[0,0,mm(h*0.36)],"color":pc,"finish":"matte"}),
             G({"cylinder":[mm(2*r+1.4),mm(h*0.045)],"at":[0,0,mm(h*0.36)],"color":acc})]
        capc={'cornoil':'#e9c531','whitebot':'#2f5fae','redsauce':'#2e7d3a','squeeze':'#c23b32'}.get(id_,shade(col,0.6))
        if id_=='squeeze':
            out.append(G({"lathe":[[0,mm(h-cap)],[mm(n*1.3),mm(h-cap)],[mm(n*1.3),mm(h-cap+6)],[mm(2.5),mm(h)],[0,mm(h)]],"color":capc,"finish":"gloss"}))
        else:
            out.append(G({"cylinder":[mm(n*2.5),mm(cap)],"at":[0,0,mm(h-cap/2)],"color":capc,"finish":"gloss"}))
    elif shape=='cups':
        r=w/2; n=max(3,int(h//14)); glassy = id_=='tumblers'
        out=[{"lathe":[[0,0],[mm(r*0.66),0],[mm(r*0.97),mm(h-4)],[0,mm(h-4)]],"color":col,"finish":"gloss"}]
        for i in range(n):  # the rims of the nested cups
            z=h-2-i*((h*0.5)/n); rr=r*(0.66+0.31*(z/h))+1.5
            out.append(G({"cylinder":[mm(2*rr),"3.2 mm"],"at":[0,0,mm(z)],"color":shade(col,0.75) if glassy else mix(col,"#ffffff",0.3),"finish":"gloss"}))
        out.append(G({"cylinder":[mm(2*r-6),"1 mm"],"at":[0,0,mm(h+0.2)],"color":shade(col,0.45)}))
    return out
def prop(it,x,y,z,a,b,on=None,mass=None):
    """it=(id,name,shape,w,d,h,color,group); (x,y,z)=centre of footprint on the floor it stands on; a,b = footprint as placed"""
    id_,name,shape,w,d,h,col,_=it
    rot = abs(a-w)>0.1 and shape in ('box','bag')
    p={"material":MAT[shape],"at":[mm(x),mm(y),mm(z)]}
    if on: p["on"]=on
    if mass: p["mass"]=mass
    sh=shapes(it,rot,a,b) if not rot else shapes(it,True,b,a)
    if rot:  # build the pack facing front, then stand the whole pack a quarter turned
        p["turn"]=[0,0,"90 deg"]
    p["shapes"]=sh
    return p
