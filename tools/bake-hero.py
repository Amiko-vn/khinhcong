"""Cắt texture nhân vật từ bản vẽ mẫu tripo-ref/{front,back,left}.png ra public/hero/*.jpg.
Toạ độ trong file tính theo ảnh thu về rộng 1568 px. Chạy: blender -b --factory-startup -P tools/bake-hero.py
"""
import bpy, os, numpy as np
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
R=ROOT+'/tripo-ref/'
K=2048/1568
def load(p):
    im=bpy.data.images.load(p); im.colorspace_settings.name='Non-Color'; w,h=im.size; a=np.empty(w*h*4,np.float32); im.pixels.foreach_get(a); return a.reshape(h,w,4)[::-1,:,:3].astype(np.float64)
def save(a,p):
    h,w=a.shape[:2]; c=a.shape[2]; b=np.ones((h,w,4),np.float32); b[:,:,:c]=np.clip(a,0,1); im=bpy.data.images.new('o',w,h,alpha=False,float_buffer=False); im.colorspace_settings.name='Non-Color'; im.pixels.foreach_set(b[::-1].ravel()); im.filepath_raw=p; im.file_format='JPEG'; im.save(quality=92)
def samp(I,x,y):  # display px, bilinear
    x=np.clip(np.asarray(x)*K-0.5,0,I.shape[1]-1.001); y=np.clip(np.asarray(y)*K-0.5,0,I.shape[0]-1.001); i=x.astype(int); j=y.astype(int); f=(x-i)[...,None]; g=(y-j)[...,None]
    return (I[j,i]*(1-f)+I[j,i+1]*f)*(1-g)+(I[j+1,i]*(1-f)+I[j+1,i+1]*f)*g
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def blur(a,r):
    k=np.exp(-np.arange(-3*r,3*r+1)**2/(2.0*r*r)); k/=k.sum()
    for ax in (0,1): a=np.apply_along_axis(lambda m:np.convolve(np.pad(m,3*r,mode='edge'),k,'valid'),ax,a)
    return a
O=ROOT+'/public/hero/'; os.makedirs(O,exist_ok=True)
F,B,L=[load(R+n+'.png') for n in('front','back','left')]
hx=lambda s:np.array([int(s[i:i+2],16)/255 for i in(1,3,5)])
# ---------- ngực áo ----------
# cắt thẳng vùng x -0.26..0.26 m, y 1.14..1.56 m của khối 3D; hệ số khớp ảnh với khối đo bằng cách so màu áo
x0,x1,y0,y1=[int(round(q)) for q in (1033.5-1591.4*.26,1033.5+1591.4*.26,3052.6-1599.7*1.56,3052.6-1599.7*1.14)]
save(F[y0:y1,x0:x1],O+'chest.jpg')
# ---------- bộ áo dưới đai: tà trước, vạt sau, tà trái, tà phải, mỗi mảnh một ô dọc của gown.jpg ----------
# Số đo trùng với src/player/gown.ts: k chạy từ đai (0) xuống mũi tà dài nhất (1), u chạy ngang mảnh vải. Điểm (u, v) của ô ảnh ứng với k = v * hem(u).
W,H=512,2048; u=(np.arange(W)+.5)/W; v=(np.arange(H)+.5)/H; U,Vv=np.meshgrid(u,v); M=.000854
mix=lambda a,b,t:a+(b-a)*t
ringA=lambda k:mix(.131,.302,k); ringB=lambda k:mix(.096,.186,k)
frontW=lambda k:.0885+.0275*k; backW=lambda k:.078+.048*k; foreX=lambda k:.0888+.0722*k; rearX=lambda k:.052+.051*k
hemF=lambda u:1-.035*np.abs(u*2-1); hemB=lambda u:1-.023*np.abs(u*2-1); hemS=lambda u:.945-.052*np.sin(np.pi*u)**.8
PY=lambda k:1048.8+969.6*k
STOP=[(0,'#fafbfb'),(.09,'#f9fafa'),(.15,'#f6f9f9'),(.21,'#edf4f5'),(.28,'#dcf0f1'),(.35,'#bbe9ec'),(.41,'#9cdfe5'),(.48,'#80cfdd'),(.54,'#6bbfd6'),(.60,'#5aaece'),(.67,'#4e9dc4'),(.74,'#478db8'),(.80,'#447fad'),(.86,'#4073a3'),(.93,'#3c699c'),(1,'#386196')] # đã cân theo nắng và bóng râm của game để ra đúng màu bản vẽ
grad=lambda k:np.stack([np.interp(k,[s[0] for s in STOP],[hx(s[1])[c] for s in STOP]) for c in range(3)],-1)
def cubic(I,x,y): # nội suy bậc ba, toạ độ theo ảnh thu về 1568
    x=np.asarray(x)*K-.5; y=np.asarray(y)*K-.5; i=np.floor(x).astype(int); j=np.floor(y).astype(int); f=x-i; g=y-j
    w=lambda t:[-.5*t+t*t-.5*t**3,1-2.5*t*t+1.5*t**3,.5*t+2*t*t-1.5*t**3,-.5*t*t+.5*t**3]; wx,wy=w(f),w(g); o=0
    for b in range(4):
        r=0
        for a in range(4): r=r+I[np.clip(j+b-1,0,I.shape[0]-1),np.clip(i+a-1,0,I.shape[1]-1)]*wx[a][...,None]
        o=o+r*wy[b][...,None]
    return np.clip(o,0,1)
def back_of(I,x0,x1,y0,y1): # màu nền của từng hàng quanh hoạ tiết (trung vị các điểm không trắng, không sẫm)
    A=I[y0:y1,x0:x1]; o=np.empty((y1-y0,3))
    for r in range(y1-y0):
        p=A[r]; sat=p.max(1)-p.min(1); q=p[(sat>.22)&(p[:,2]>p[:,0]+.12)]; o[r]=np.median(q if len(q)>12 else p,0)
    n=31; return np.stack([np.convolve(np.pad(o[:,c],n//2,mode='edge'),np.ones(n)/n,'valid') for c in range(3)],1)
def cloud(T,I,x,y,box,ok,gain=1.0): # mây trắng thêu: lấy độ trắng từ kênh đỏ rồi phủ lại lên nền mới, nên không dính viền màu cũ
    x0,x1,y0,y1=box; bg=back_of(I,x0,x1,y0,y1); C=cubic(I,x,y); Y=np.clip(y*K-.5-y0,0,y1-y0-1.001); i=Y.astype(int); f=(Y-i)[...,None]; B0=bg[i]*(1-f)+bg[np.minimum(i+1,y1-y0-1)]*f
    a=np.clip((C[...,0]-B0[...,0]-.035)/(.90-B0[...,0]),0,1)*gain; e=lambda d:ss(0,1.5,d); X,Yq=x*K,y*K; a=np.clip(a,0,1)*e(X-x0)*e(x1-X)*e(Yq-y0)*e(y1-Yq)*ok
    return T*(1-a[...,None])+hx('#f1f3f5')*a[...,None]
def crane(T,I,x,y,box,ok): # hạc: tách khỏi nền theo khác biệt màu, giữ nguyên nét thêu
    x0,x1,y0,y1=box; bg=back_of(I,x0,x1,y0,y1); C=cubic(I,x,y); Y=np.clip(y*K-.5-y0,0,y1-y0-1.001); i=Y.astype(int); B0=bg[i]; d=C-B0; lum=np.abs(d-d.mean(-1,keepdims=True)).max(-1)+np.abs(d.mean(-1))
    a=ss(.13,.27,lum); X,Yq=x*K,y*K; a=a*(X>x0)*(X<x1)*(Yq>y0)*(Yq<y1)*ok
    C=np.clip(C+(C-samp(blurI(I),x,y))*.55,0,1); return T*(1-a[...,None])+C*a[...,None]
_b={}
def blurI(I):
    if id(I) not in _b:
        k=np.array([1,4,6,4,1])/16; A=I
        for ax in(0,1): A=np.apply_along_axis(lambda m:np.convolve(np.pad(m,2,mode='edge'),k,'valid'),ax,A)
        _b[id(I)]=A
    return _b[id(I)]
def band(T,d,w,col,al=1.): a=((1-ss(w-.0004,w+.0004,d))*al)[...,None]; return T*(1-a)+col*a
def rule(T,d,at,w,col,al,dash=None): # đường chỉ may, nét liền hoặc nét đứt (dash: chiều dài dọc, mét)
    a=(1-ss(w*.5,w*.5+.0005,np.abs(d-at)))*al
    if dash is not None: a=a*ss(.30,.42,np.abs((dash/.0058)%1-.5)*2)
    a=a[...,None]; return T*(1-a)+col*a
def weave(T,x,y): return T*(1+.016*np.sin(2*np.pi*(x*.62+y*.78)/.0021))[...,None]
white=np.ones(3)
def finish(T,k,x,y,w,hem,trim,seam,folds):
    """x: khoảng cách tới mép trái của mảnh, w: bề ngang tại chỗ đó, y: dọc thân; mọi thứ theo mét."""
    T=T*folds[...,None]; T=weave(T,x,y); d=np.minimum(x,w-x); h=(hem-k)*.828
    T=T*(1-.10*(1-ss(0,.010,d-trim))*ss(.0,.0006,d-trim))[...,None] # bóng nhỏ sát viền
    T=rule(T,d,trim+.0042,.0007,np.clip(grad(k)*1.0+.13,0,1),.75,y)
    T=rule(T,h,.0100,.0007,np.clip(grad(k)*1.0+.10,0,1),.6,x)
    T=band(T,h,.0046,grad(np.minimum(k+.10,1))*.80); T=band(T,d,trim,seam); T=rule(T,d,trim*.55,.0009,np.clip(seam*1.16+.02,0,1),.8); return band(T,d,.0010,seam*.82)
def tone(k,a): return np.stack([np.interp(k,[s[0] for s in a],[hx(s[1])[c] for s in a]) for c in range(3)],-1)
NAVY=[(0,'#31497f'),(.3,'#36538c'),(.6,'#3c609b'),(1,'#3d639c')]; AQUA=[(0,'#8fc3cd'),(.3,'#86c4d0'),(.5,'#66aec6'),(.75,'#4a85b0'),(1,'#416aa2')]
def nep(u,k,n,p,amp): # bóng nếp dọc như tranh vẽ: sống nếp sáng rộng, khe nếp sẫm hẹp, rõ dần về gấu; trên cùng là vài nếp nhún mờ sát đai
    s=.8*np.sin(u*np.pi*n+p)+.35*np.sin(u*np.pi*n*1.7+p*2.1+1.3); v=np.maximum(0,-s); e=ss(.02,.16,np.minimum(u,1-u))
    return 1+amp*ss(.22,.95,k)*(s-.6*v*v)*e+.022*(1-ss(.03,.17,k))*np.sin(u*np.pi*n*2.3+p)*e-.05*(1-ss(0,.07,k))
tiles=[]
# tà trước
k=Vv*hemF(U); w=2*frontW(k); x=(U-.5)*w; X=789.5+x/M; Y=PY(k); T=grad(k); X2,Y2=X*K,Y*K; low=(Y2<np.where(X2<960,2352,2361))
T=cloud(T,F,X,Y,(873,1192,2345,2620),~low); T=crane(T,F,X,Y,(905,1176,2066,2362),low)
f=nep(U,k,3,.4,.045); tiles.append(finish(T,k,U*w,k*.828,w,hemF(U),.0068,tone(k,NAVY),f))
# vạt sau: hạc dời vào trọn trong vạt để không bị cắt đôi khi tà bay
k=Vv*hemB(U); w=2*backW(k); x=(U-.5)*w; X=778+x/M; Y=PY(k); T=grad(k); X2,Y2=X*K,Y*K
T=cloud(T,B,X,Y,(845,1192,2372,2500),(Y2>2374)*(X2<1188)); XC=X+90; T=crane(T,B,XC,Y,(1015,1275,2066,2364),~((XC*K>1270)&(Y2>2280)))
f=nep(U,k,3,1.2,.070); tiles.append(finish(T,k,U*w,k*.828,w,hemB(U),.0060,tone(k,AQUA),f))
# tà trái, tà phải: đo theo cung vải
for sd in (1,-1):
    k=Vv*hemS(U); a,b=ringA(k),ringB(k); t0=np.arcsin(foreX(k)/a); t1=np.pi-np.arcsin(rearX(k)/a); n=64; ts=np.linspace(0,1,n+1); arc=np.zeros((n+1,H)); km=k[:,W//2]
    g0,g1,ga,gb=[z[:,W//2] for z in(t0,t1,a,b)]
    for q in range(n): tm=g0+(g1-g0)*(q+.5)/n; arc[q+1]=arc[q]+np.hypot(ga*np.cos(tm),gb*np.sin(tm))*(g1-g0)/n
    s=np.stack([np.interp(u,ts,arc[:,r]) for r in range(H)]); w=arc[-1][:,None]*np.ones_like(U); T=grad(k); Y=PY(k)
    if sd>0: X=793+(foreX(k)+s)/M; T=cloud(T,F,X,Y,(1263,1376,2296,2470),1.)
    else: X=778+(rearX(k)+(w-s))/M; T=cloud(T,B,X,Y,(1196,1392,2286,2500),((X*K>1275)|(Y*K>2364))*1.)
    f=nep(U,k,6,.6,.090); g=s-w*.56; T=rule(T,g,0,.0010,T*.80,.75); T=rule(T,g,.0018,.0010,np.clip(T*1.06+.02,0,1),.6) # đường nối thân giữa tà bên
    tiles.append(finish(T,k,s,k*.828,w,hemS(U),.0058,tone(k,AQUA),f))
save(np.concatenate(tiles,1),O+'gown.jpg')
