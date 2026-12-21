"""Compile the exact postprocessing shader via Mesa surfaceless EGL/GLES2."""
import ctypes as C, re, os
from pathlib import Path
os.environ.setdefault('EGL_PLATFORM','surfaceless')
e=C.CDLL('libEGL.so.1'); I=C.c_int; P=C.c_void_p; U=C.c_uint
for n,args,res in [('eglGetDisplay',[P],P),('eglInitialize',[P,C.POINTER(I),C.POINTER(I)],U),('eglBindAPI',[U],U),('eglChooseConfig',[P,C.POINTER(I),C.POINTER(P),I,C.POINTER(I)],U),('eglCreatePbufferSurface',[P,P,C.POINTER(I)],P),('eglCreateContext',[P,P,P,C.POINTER(I)],P),('eglMakeCurrent',[P,P,P,P],U),('eglGetProcAddress',[C.c_char_p],P)]:
 f=getattr(e,n);f.argtypes=args;f.restype=res
D=e.eglGetDisplay(None);a,b=I(),I();assert e.eglInitialize(D,C.byref(a),C.byref(b));assert e.eglBindAPI(0x30A0)
attrs=(I*13)(0x3033,1,0x3040,4,0x3024,8,0x3023,8,0x3022,8,0x3021,8,0x3038);cfg=P();n=I();assert e.eglChooseConfig(D,attrs,C.byref(cfg),1,C.byref(n)) and n.value
surf=e.eglCreatePbufferSurface(D,cfg,(I*5)(0x3057,64,0x3056,64,0x3038));ctx=e.eglCreateContext(D,cfg,None,(I*3)(0x3098,2,0x3038));assert surf and ctx and e.eglMakeCurrent(D,surf,surf,ctx)
def fn(n,ret,*args):
 p=e.eglGetProcAddress(n.encode());assert p,n;return C.CFUNCTYPE(ret,*args)(p)
create=fn('glCreateShader',U,U);source=fn('glShaderSource',None,U,I,C.POINTER(C.c_char_p),C.POINTER(I));compile=fn('glCompileShader',None,U);get=fn('glGetShaderiv',None,U,U,C.POINTER(I));log=fn('glGetShaderInfoLog',None,U,I,C.POINTER(I),P)
s=Path('public/client.js').read_text().split('function makePostFX(){',1)[1]; shaders=re.findall(r'shader\(gl\.(VERTEX_SHADER|FRAGMENT_SHADER),`(.*?)`\)',s,re.S);assert len(shaders)==2
ids=[]
for typ,code in shaders:
 q=create(0x8B31 if typ=='VERTEX_SHADER' else 0x8B30);c=C.c_char_p(code.encode());source(q,1,C.byref(c),None);compile(q);ok=I();get(q,0x8B81,C.byref(ok));buf=C.create_string_buffer(8192);log(q,8192,None,buf);assert ok.value,buf.value;ids.append(q)
p=fn('glCreateProgram',U)();attach=fn('glAttachShader',None,U,U)
for q in ids:attach(p,q)
fn('glLinkProgram',None,U)(p);ok=I();fn('glGetProgramiv',None,U,U,C.POINTER(I))(p,0x8B82,C.byref(ok));assert ok.value
print('Mesa GLES2: both exact postprocessing shaders compiled and linked')

# Use the exact linked shaders with the same RGB scene-copy format as the client.
use=fn('glUseProgram',None,U);use(p)
bindbuf=fn('glBindBuffer',None,U,U);genbuf=fn('glGenBuffers',None,I,C.POINTER(U));buf=U();genbuf(1,C.byref(buf));bindbuf(0x8892,buf)
vertices=(C.c_float*6)(-1,-1,3,-1,-1,3)
fn('glBufferData',None,U,C.c_ssize_t,P,U)(0x8892,C.sizeof(vertices),vertices,0x88E4)
pos=fn('glGetAttribLocation',I,U,C.c_char_p)(p,b'aPos')
fn('glEnableVertexAttribArray',None,U)(pos)
fn('glVertexAttribPointer',None,U,I,U,C.c_ubyte,I,P)(pos,2,0x1406,0,0,None)
tex=U();fn('glGenTextures',None,I,C.POINTER(U))(1,C.byref(tex))
fn('glBindTexture',None,U,U)(0x0DE1,tex)
for param,val in [(0x2801,0x2601),(0x2800,0x2601),(0x2802,0x812F),(0x2803,0x812F)]:
 fn('glTexParameteri',None,U,U,I)(0x0DE1,param,val)
fn('glTexImage2D',None,U,I,I,I,I,I,U,U,P)(0x0DE1,0,0x1907,64,64,0,0x1907,0x1401,None)
fn('glViewport',None,I,I,I,I)(0,0,64,64)
clear=fn('glClear',None,U);color=fn('glClearColor',None,*([C.c_float]*4))
enable=fn('glEnable',None,U);disable=fn('glDisable',None,U);scissor=fn('glScissor',None,I,I,I,I)
color(.28,.35,.43,1);clear(0x4000)
enable(0x0C11);scissor(25,16,14,32);color(1,.9,.64,1);clear(0x4000);disable(0x0C11)
fn('glCopyTexSubImage2D',None,U,I,I,I,I,I,I,I)(0x0DE1,0,0,0,0,0,64,64)
geterr=fn('glGetError',U);assert geterr()==0
uloc=lambda name:fn('glGetUniformLocation',I,U,C.c_char_p)(p,name.encode())
u1=fn('glUniform1f',None,I,C.c_float)
fn('glUniform1i',None,I,I)(uloc('uScene'),0)
fn('glUniform2f',None,I,C.c_float,C.c_float)(uloc('uPixel'),1/64,1/64)
u1(uloc('uAspect'),1);u1(uloc('uTime'),.1)
def draw(bloom,tone,heat):
 u1(uloc('uBloom'),bloom);u1(uloc('uTone'),tone)
 fn('glUniform3f',None,I,C.c_float,C.c_float,C.c_float)(uloc('uBlast'),.4,.5,heat)
 fn('glDrawArrays',None,U,I,I)(4,0,3)
 out=(C.c_ubyte*(64*64*4))()
 fn('glReadPixels',None,I,I,I,I,U,U,P)(0,0,64,64,0x1908,0x1401,out)
 assert geterr()==0
 return bytes(out)
base=draw(0,0,0);bloom=draw(1,0,0);tone=draw(0,1,0);heat=draw(0,0,1)
pix=lambda data,x,y:tuple(data[(y*64+x)*4:(y*64+x)*4+3])
assert sum(pix(bloom,23,32))>sum(pix(base,23,32))+15, (pix(bloom,23,32),pix(base,23,32))
assert abs(sum(pix(tone,10,10))-sum(pix(base,10,10)))>10
assert sum(abs(a-b) for a,b in zip(heat,base))>1000
assert draw(0,0,0)==base
print('GPU pixel checks: bloom lights adjacent pixels, contrast changes midtones, heat distorts an edge, OFF restores baseline.')
