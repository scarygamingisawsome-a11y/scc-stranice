'use strict';
/* Kimono, uvodna 3D scena. Čisti WebGL2: sva geometrija i sve boje nastaju ovdje, nema modela ni biblioteka.
   Priča na skrol: nigiri > vihor riže > nori i riža > punjenje > rolna > deset komada > tanjir slijeće na traku. */
(() => {
  const $ = (s) => document.querySelector(s);
  const hero = $('#pocetak'), scena = $('.hero-scena'), platno = $('#hero-platno'), sunce = $('.hero-sunce');
  if (!hero || !platno) return;
  const ogr = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const mek = (t) => t * t * (3 - 2 * t);
  const dio = (v, a, b) => mek(ogr((v - a) / (b - a)));
  const lin = (a, b, t) => a + (b - a) * t;
  /* ključni kadrovi: [[mjesto, vrijednost], ...] */
  const kk = (v, k) => {
    if (v <= k[0][0]) return k[0][1];
    for (let i = 1; i < k.length; i++) if (v < k[i][0]) return lin(k[i - 1][1], k[i][1], mek((v - k[i - 1][0]) / (k[i][0] - k[i - 1][0])));
    return k[k.length - 1][1];
  };

  const gl = platno.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
  /* bez 3D-a ostaju naslov, sunce i fotografija istog jela */
  const bezScene = () => {
    const p = $('#ponuda'), y = p.getBoundingClientRect().top, d = $('.hero-dno');
    hero.classList.add('bez-3d'); platno.classList.add('sletio'); sunce.style.transform = '';
    /* zaglavlje, naslov, dugmad i natpisi iz stanja scene nazad u obično */
    $('.vrh').classList.remove('na-suncu', 'nad-scenom'); $('.hero-ime').style.visibility = $('.hero-more').style.opacity = ''; d.style.removeProperty('--iz'); d.inert = false;
    document.querySelectorAll('.hero-korak .na').forEach((n) => n.classList.remove('na'));
    /* hero se skrati sa 620 na 100 svh: ko je na traci ili ispod nje ostaje gdje je bio, ko je u priči vraća se na početak */
    scrollBy({ top: y < innerHeight / 2 ? p.getBoundingClientRect().top - y : -scrollY, behavior: 'instant' });
  };
  if (!gl) return bezScene();

  /* ---------- kvaternioni ---------- */
  const St = Math.PI / 180;
  const jedV = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };
  const krst = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const qo = (x, y, z, a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; };
  const qm = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const zxy = (z, x, y) => qm(qo(0, 0, 1, z * St), qm(qo(1, 0, 0, x * St), qo(0, 1, 0, y * St)));
  const slerp = (a, b, t) => {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], z = 1; if (d < 0) { d = -d; z = -1; }
    let u = 1 - t, v = t; if (d < 0.9995) { const o = Math.acos(d), s = Math.sin(o); u = Math.sin(u * o) / s; v = Math.sin(v * o) / s; }
    return a.map((c, i) => c * u + b[i] * z * v);
  };
  const rotV = (q, v) => { const t = krst(q, v).map((c) => c * 2), k = krst(q, t); return v.map((c, i) => c + q[3] * t[i] + k[i]); };
  const qOsi = (x, y) => { /* x = dužina zrna, y = normala površine */
    y = jedV(y); const z = jedV(krst(x, y)); x = krst(y, z);
    const t = x[0] + y[1] + z[2];
    if (t > 0) { const s = 2 * Math.sqrt(t + 1); return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
    if (x[0] > y[1] && x[0] > z[2]) { const s = 2 * Math.sqrt(1 + x[0] - y[1] - z[2]); return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
    if (y[1] > z[2]) { const s = 2 * Math.sqrt(1 + y[1] - x[0] - z[2]); return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
    const s = 2 * Math.sqrt(1 + z[2] - x[0] - y[1]); return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s];
  };

  /* ---------- šejderi: svaki materijal je zaseban mali program ---------- */
  const VERT = (def) => `#version 300 es
${def}
precision highp float; precision highp int;
#ifdef RACUN
layout(location=0) in vec4 iA; layout(location=1) in vec4 iAq; layout(location=2) in vec4 iB; layout(location=3) in vec4 iBq; layout(location=4) in vec4 iS;
out vec4 oP,oQ; out vec2 oS;
#else
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN;
layout(location=2) in vec4 zP; layout(location=3) in vec4 zQ; layout(location=4) in vec2 zS;
#endif
uniform int uVrsta,uPrvi; uniform vec4 uMAq,uMBq; uniform vec3 uMAp,uMBp;
uniform vec4 uKq[10]; uniform vec3 uKp[10];
uniform float uK,uYof,uT,uVih,uPad,uSpusti,uDrap,uZatv,uPunj,uOkret,uUdar,uSire,uPapirZ,uLr;
uniform vec3 uMis,uSlab,uTanj,uL,uLx,uLy; uniform vec4 uSlabQ;
uniform vec4 uVid; /* px po jedinici*2/W, *2/H, udaljenost oka */ uniform vec2 uPomak;
out vec3 vP,vN,vU,vL; out float vAo; flat out int vM; flat out vec2 vS;
vec3 rot(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
vec4 mul(vec4 a,vec4 b){return vec4(a.w*b.xyz+b.w*a.xyz+cross(a.xyz,b.xyz),a.w*b.w-dot(a.xyz,b.xyz));}
vec4 mixq(vec4 a,vec4 b,float t){return normalize(mix(a,dot(a,b)<0.?-b:b,t));}
float gl(float x){x=clamp(x,0.,1.);return x*x*(3.-2.*x);}
#if defined(RACUN) || defined(V_LIST)
void savij(float s,float x,float h,out vec3 p,out vec4 q){
  float th=s*uK;
  if(abs(uK)<.004)p=vec3(x,h,s); else p=vec3(x,1./uK-cos(th)*(1./uK-h),sin(th)*(1./uK-h));
  p.y-=uYof; q=vec4(-sin(th*.5),0.,0.,cos(th*.5));
}
float palo(float x,float r){return clamp(uPad*2.-(x+5.4)/10.8*.75-r*.25,0.,1.);}
#endif
#ifdef V_LOSOS
vec3 losos(float u,float f){
  float c=cos(f),s=sin(f),a=abs(u);
  float w=.97*pow(max(0.,1.-pow(a,3.4)),.40)*(1.-.07*u);
  float t=.185*pow(max(0.,1.-pow(a,7.)),.5);
  float cc=sign(c)*pow(abs(c),.82), ss=sign(s)*pow(abs(s),.75);
  vec3 p=vec3(u*2.12+.15*cc*w,ss*t*(1.-.48*cc*cc),cc*w); /* kosi rez, tanji rub */
  p.y+=.009*sin(u*11.+cc*2.6)*max(s,0.);
  float ravno=.30*sin(u*2.4+uT*2.6)+.10*sin(cc*2.+uT*3.1);
  p.y+=mix(ravno,.80-.62*pow(a,2.5)-.24*cc*cc*w*w,uDrap);
  p.z+=.10*u*u+.05*sin(u*3.);
  return p;
}
#endif
#ifdef V_NOZ
uniform vec3 uNoz; uniform vec4 uNozQ; /* peta oštrice i ugao noža, u okviru rolne */
#endif
#ifdef V_STAP
uniform vec3 uStP; uniform vec4 uStQ; uniform float uStR;
#endif
#ifdef RACUN
/* jednom po zrnu: gdje je i kako je okrenuto u ovom trenutku priče */
void main(){
  vec3 P; vec4 S=iS; int k=int(iB.w);
  /* A: zrno u nigiriju ili slobodno zrno u zraku */
  float slob=step(1.5,iA.w), vA=min(iA.w,1.);
  vec3 wA=uMAp+rot(uMAq,iA.xyz); vec4 qA=mul(uMAq,iAq);
  if(slob>.5){
    float g=iA.y*6.2832+uT*(.05+.05*S.x)*(S.y>.5?1.:.8);
    float R=3.2+iA.x*6.; wA=vec3(cos(g)*R*1.25,(iA.z-.5)*8.5+.25*sin(uT*.7+S.x*30.),sin(g)*R*.75);
    qA=mul(vec4(sin(uT*.2+S.x*9.)*normalize(vec3(S.y-.5,.4,S.z-.5)),cos(uT*.2+S.x*9.)),iAq);
  }
  /* vihor: dvokraka spirala nagnuta prema gledaocu */
  float R=1.7+8.6*pow(S.x,.85), ras=(S.y-.5)*2.;
  float g=step(.5,fract(S.w*7.3))*3.1416-log(R)*2.1+ras*ras*ras*1.7+ras*.22+uT*1.5/(R*.45+1.)+uOkret*10./(R*.4+1.);
  vec3 wV=vec3(cos(g)*R,(S.z-.5)*(.7+R*.16)+.25*sin(g*3.+R),sin(g)*R);
  wV.yz=mat2(.62,.785,-.785,.62)*wV.yz; wV.xy=mat2(.93,-.37,.37,.93)*wV.xy;
  float vr=uT*(1.+S.w*1.6)+S.x*40.; vec4 qV=mul(vec4(sin(vr*.5)*normalize(vec3(S.y-.5,S.z-.5,S.w-.4)),cos(vr*.5)),iAq);
  /* B: riža na noriju; na ravnom listu je ravnomjerna, a kad se rolna zatvori dio zrna ode na presjek */
  float kraj=max(step(9.,iB.w)*step(0.,iB.y),step(iB.w,0.)*step(iB.y,0.));
  float ravno=step(.505,abs(iB.y))*(1.-uZatv)*(1.-kraj);
  vec3 pB; vec4 qs; savij(iB.x,mix(iB.y,(S.z-.5)*1.08,ravno),mix(iB.z,.5+.07*S.x,ravno),pB,qs);
  vec4 qk=uKq[k]; vec3 wB=uMBp+rot(uMBq,uKp[k]+rot(qk,pB));
  vec4 qB=mul(uMBq,mul(qk,mul(qs,mixq(iBq,normalize(vec4(0.,sin(S.y*3.),.12*S.x,cos(S.y*3.))),ravno))));
  float t1=gl(uVih*1.7-S.w*.7), t2=gl(palo(iB.y+uKp[k].x*step(uPunj,.5),S.w));
  vec3 a=mix(wA,wV,t1); a.xy+=vec2(-a.y,a.x)*.35*sin(t1*3.1416);
  P=mix(a,wB,t2)+rot(uMBq,vec3(0.,1.,0.))*sin(t2*3.1416)*1.6*(1.-t2);
  vec4 q=mixq(mixq(qA,qV,t1),qB,t2);
  float raz=mix(mix(vA,1.,t1),1.,t2);
  /* miš podiže zrna, dodir ih razbaca */
  vec2 dm=P.xy-uMis.xy; float f=exp(-dot(dm,dm)*1.9)*uMis.z*(1.-slob*.6)*(1.-t2*.55);
  P.xy+=normalize(dm+.0001)*f*(.10+.38*S.x*S.x); P.z+=f*(.12+1.5*S.y*S.y);
  vec3 od=normalize(P-mix(uMAp,uMBp,t2)+.001); P+=od*uUdar*(.7+2.6*S.x)*(1.-slob*.5); q=mixq(q,qV,clamp(uUdar*.8+f*.35,0.,.9));
  oP=vec4(P,raz*(.86+.3*S.y)); oQ=q; oS=vec2(max(max(t1*(1.-t2),slob),min(1.,uUdar+f))-2.*slob*(1.-t1)*(1.-t2),S.x);
  gl_Position=vec4(0.,0.,0.,1.); gl_PointSize=1.;
}
#else
void main(){
  vec3 P=vec3(0.,0.,-90.),N=vec3(0.,1.,0.); vAo=1.; vU=vec3(0.); vS=vec2(0.); vM=0;
#ifdef ZRNO
  P=zP.xyz+rot(zQ,aP*zP.w); N=rot(zQ,aN); float sl=zS.x<0.?1.:zS.x;
  vAo=mix(mix(.30,1.,gl(.5+.62*aN.y)),1.,sl); vU=aP; vS=vec2(zS.y,fract(zS.y*17.));
#ifdef SJENA
  if(zS.x<-.2)P=vec3(0.,0.,-90.); /* slobodna zrna ne prljaju losos sjenama */
#endif
#endif
#ifdef V_TIJELO
  if(uVrsta==1){ P=uMAp+rot(uMAq,aP*uSire); N=rot(uMAq,aN); vU=aP; vAo=.74; vM=1; }
#endif
#ifdef V_LOSOS
  if(uVrsta==2){
    float e=.012; vec3 p=losos(aP.x,aP.y);
    vec3 du=losos(min(aP.x+e,.995),aP.y)-losos(max(aP.x-e,-.995),aP.y), dv=losos(aP.x*.999,aP.y+e*3.)-losos(aP.x*.999,aP.y-e*3.);
    vec3 n=cross(du,dv); n=length(n)<1e-7?vec3(sign(aP.x),0.,0.):normalize(n);
    P=uMAp+rot(uMAq,rot(uSlabQ,p)+uSlab); N=rot(uMAq,rot(uSlabQ,n)); vU=vec3(aP.x,cos(aP.y),sin(aP.y)); vM=2;
  }
#endif
#ifdef V_LIST
  if(uVrsta==3){ /* nori i podloga od riže: isti list koji se savija */
    int k=gl_InstanceID; float x=aP.y,h=aP.z; bool r=uSpusti>.5;
    if(r&&h<.01)h=-.02; else if(r){h*=gl(palo(x+uKp[k].x*step(uPunj,.5),.2)*2.4-1.4);x*=mix(1.07,1.,uZatv);}
    vec3 p;vec4 q; savij(aP.x*(r?.995:1.),x,h,p,q);
    P=uMBp+rot(uMBq,uKp[k]+rot(uKq[k],p)); N=rot(uMBq,rot(uKq[k],rot(q,aN))); vU=vec3(aP.x,x+float(k)*1.08,h); vM=r?1:3; vAo=r?.82:1.;
    if(r&&(uPad<.02||(h<.01&&h>-.01)))P=vec3(0.,0.,-90.);
  }
#endif
#ifdef V_PUNJENJE
  if(uVrsta==4){ /* losos, avokado, krastavac, sir */
    int id=gl_InstanceID+uPrvi,k=id%10,b=id/10; float fb=float(b);
    vec2 vel=b==0?vec2(.25,.27):b==1?vec2(.21,.24):b==2?vec2(.24,.15):vec2(.20,.22);
    vec2 ces=b==0?vec2(.17,-.17):b==1?vec2(-.23,-.09):b==2?vec2(-.05,.31):vec2(.27,.20);
    float pa=clamp(uPunj*1.9-fb*.3,0.,1.), zp=pa*pa*(3.-2.*pa), gx=float(k)*1.08+aP.x*.54;
    vec2 yz=aP.yz*vel*(1.+.05*sin(gx*3.1+fb*2.))+.018*vec2(sin(gx*2.3+fb),cos(gx*1.9+fb*2.)); yz*=mix(1.,1.12,uZatv);
    vec2 c=mix(vec2(.80,-.95+fb*.62),ces*1.08,uZatv);
    float px=aP.x*mix(.545,.56,uZatv);
    vec3 p=vec3(px,c.x+yz.x,c.y+yz.y); p.y+=(1.-zp)*(11.+fb*2.+(1.-zp)*(1.5+fb)*.175*(uKp[k].x+px));
    P=uMBp+rot(uMBq,uKp[k]+rot(uKq[k],p)); N=rot(uMBq,rot(uKq[k],aN));
    vU=vec3(float(k)*1.08+px,aP.y,aP.z); vM=4+b; vAo=mix(1.,.86,uZatv);
  }
#endif
#ifdef V_TANJIR
  if(uVrsta==5){ P=uMBp+rot(uMBq,aP+uTanj); N=rot(uMBq,aN); vU=aP; vM=8; }
#endif
#ifdef V_NOZ
  if(uVrsta==7){ P=uMBp+rot(uMBq,uNoz+rot(uNozQ,aP)); N=rot(uMBq,rot(uNozQ,aN)); vU=aP; vS=aN.xy; vM=9; }
#endif
#ifdef V_STAP
  { /* par štapića: aP.y je udaljenost od vrha, prema ruci se primiču jedan drugom */
    float st=gl_InstanceID==0?-1.:1.;
    P=uMBp+rot(uMBq,uStP+rot(uStQ,vec3(aP.x+st*mix(uStR,.36,aP.y/18.),aP.y-.28,aP.z))); N=rot(uMBq,rot(uStQ,aN)); vU=vec3(aP.y,st,0.); vM=9;
  }
#endif
#ifdef V_PAPIR
  P=vec3(aP.xy*90.,uPapirZ); N=vec3(0.,0.,1.);
#endif
  vP=P; vN=N; vec3 l=vec3(dot(P,uLx),dot(P,uLy),dot(P,uL))/uLr; vL=l*.5+.5;
#ifdef SJENA
  gl_Position=vec4(l.x,l.y,-l.z*.5,1.);
#else
  float w=max((uVid.z-P.z)/uVid.z,.02);
  gl_Position=vec4(P.x*uVid.x+uPomak.x*w,P.y*uVid.y+uPomak.y*w,-P.z/70.*w,w);
#endif
}
#endif`;

  const FRAG = (def) => `#version 300 es
${def}
precision highp float; precision highp int; precision highp sampler2DShadow;
in vec3 vP,vN,vU,vL; in float vAo; flat in int vM; flat in vec2 vS;
uniform sampler2DShadow uSj; uniform vec3 uL; uniform vec4 uVid; uniform float uCrv,uPapir;
out vec4 o;
/* isto što i ugrađeni, ali tačno određeno i kad je prva ivica veća od druge */
float glatko(float a,float b,float x){x=clamp((x-a)/(b-a),0.,1.);return x*x*(3.-2.*x);}
#define smoothstep glatko
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float sum(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
const mat2 KR=mat2(.8,.6,-.6,.8);
float fbm(vec2 p){float a=sum(p)*.52;p=KR*p*2.03+7.;a+=sum(p)*.30;p=KR*p*2.11+3.;return a+sum(p)*.18;}
/* meka sjena: zrna imaju stalan raspored uzoraka, veće površine nasumičan */
float sj(float r,float bias){
  vec2 kr=abs(vL.xy-.5); if(max(kr.x,kr.y)>.495)return 1.;
  float z=.5-(vL.z*2.-1.)*.25-bias,s=0.;
#ifdef ZRNO
  const vec2 K[4]=vec2[4](vec2(.2,.1),vec2(-.55,.35),vec2(.4,-.65),vec2(-.35,-.6));
  for(int i=0;i<4;i++)s+=texture(uSj,vec3(vL.xy+K[i]*r,z)); s*=.25;
#else
  const vec2 K[6]=vec2[6](vec2(.2,.1),vec2(-.55,.35),vec2(.4,-.65),vec2(-.35,-.6),vec2(.85,.35),vec2(-.1,.95));
  float a=h2(gl_FragCoord.xy)*6.283; mat2 m=mat2(cos(a),sin(a),-sin(a),cos(a));
  for(int i=0;i<6;i++)s+=texture(uSj,vec3(vL.xy+m*K[i]*r,z)); s/=6.;
#endif
  return mix(s,1.,smoothstep(.40,.49,max(kr.x,kr.y)));
}
#ifdef M_STAP
uniform vec3 uStO; /* osa štapića u prostoru */
#endif
#ifdef M_RIZA
/* zbijena zrna: najbliža izdužena ćelija; x = udaljenost, yz = smjer od sredine zrna */
vec3 zbijeno(vec2 p){
  vec2 i=floor(p),f=fract(p); vec3 b=vec3(9.,0.,0.);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 c=vec2(float(x),float(y)); float r=h2(i+c),t=h2(i+c+17.3); vec2 e=c+.5+.55*(vec2(r,t)-.5)-f;
    float a=r*31.4; vec2 k=vec2(cos(a)*e.x+sin(a)*e.y,-sin(a)*e.x+cos(a)*e.y)*vec2(.62,1.35); float q=dot(k,k); if(q<b.x)b=vec3(q,-e);
  }
  return b;
}
#endif
#ifdef M_NOZ
uniform sampler2D uPis; uniform float uSjaj; /* natpis i mjesto odsjaja duž oštrice */
#endif
/* reljef iz visine h: naginje normalu po nagibu na ekranu, pa ne treba dodatni šum */
vec3 reljef(vec3 n,float h){
  vec3 a=dFdx(vP),b=dFdy(vP),x=cross(b,n),y=cross(n,a); float d=dot(a,x);
  return normalize((abs(d)+1e-9)*n-sign(d)*(dFdx(h)*x+dFdy(h)*y));
}
/* soba u odsjaju: tamno dole, svijetlo gore, jedan prozor; m = koliko je prozor mek */
vec3 okolina(vec3 d,float m){
  vec3 c=mix(vec3(.16,.13,.11),vec3(.80,.79,.70),smoothstep(-.5,.9,d.y+.25*d.z));
  c=mix(c,mix(c,vec3(.85,.10,.05),.55),uCrv*smoothstep(.5,-.7,d.z)+.35*smoothstep(.2,-.9,d.z));
  float p=max(abs(dot(d,vec3(.8619,.5070,0.))-.06),abs(dot(d,vec3(-.5039,.8638,0.))-.62)*1.3);
#if defined(M_LOSOS) || defined(M_POVRCE)
  c+=vec3(2.5,2.35,2.1)*smoothstep(.24,.03,abs(d.z+.12))*smoothstep(.85,.15,abs(d.x-.05))*step(0.,d.y); /* duga meka lampa iza jela: vlažan sjaj po gornjoj strani */
#endif
  return c+vec3(2.6,2.5,2.3)*smoothstep(.27+m,.16-m,p)*step(0.,d.z+.4);
}
void main(){
#ifdef PAPIR
  float s=1.-sj(.016,.004); if(s<.01){o=vec4(0.);return;}
  float a=s*uPapir*.34; o=vec4(vec3(.13,.11,.06)*a,a);
#else
  vec3 n=normalize(vN),v=normalize(vec3(0.,0.,uVid.z)-vP);
#ifdef M_NORI
  if(dot(n,v)<0.)n=-n;
#endif
#ifdef ZRNO
  float s=sj(.0022,.0042);
#else
  float s=sj(.0032,.0036);
#endif
  /* mokro = oštar sjaj preko mekog, prod = koliko svjetlo ulazi u materijal, vis = visina reljefa, crno = koliko sive sobe izostaje iz odsjaja */
  float nl=dot(n,uL),hrap=30.,omot=.35,spec=.3,odb=0.,mokro=0.,meko=0.,crno=0.,prod=.10,vis=0.;
  vec3 alb=vec3(.5),sss=vec3(0.),prolaz=vec3(0.),kljuc=vec3(1.12,1.05,.92);
#ifdef ZRNO
  /* mliječna sredina, providniji krajevi, a svako zrno je drugačije vlažno */
  float kraj=smoothstep(.06,.20,abs(vU.x));
  alb=mix(vec3(.93,.885,.78),vec3(.99,.975,.925),.3+.7*sum(vU.xz*14.+vS*50.))*(.92+.10*vS.x); alb*=mix(vec3(1.),vec3(1.,.96,.86),kraj*.7);
  omot=.72; sss=vec3(1.,.84,.58)*(1.+.7*kraj); prod=.20; spec=mix(.14,.95,vS.y*vS.y); hrap=mix(24.,130.,vS.y);
#endif
#ifdef M_RIZA
  vec3 z=zbijeno(vec2(vU.x+vU.z*.7,vU.y+vU.z*.9)*4.6);
  alb=vec3(.965,.942,.872)*mix(vec3(1.12),vec3(.45,.395,.31),smoothstep(.06,.62,z.x))*(1.+.35*dot(z.yz,vec2(-.5,.75)));
  omot=.72; sss=vec3(1.,.84,.58); prod=.20; spec=.16; hrap=46.;
#endif
#ifdef M_LOSOS
  /* meso u listićima: masne linije su luk u obliku slova V, svaka svoje debljine, a između njih tanke isprekidane niti */
  vec2 q=vM==2?vec2(vU.x*5.2,vU.y):vec2(vU.x*1.6+vU.z*.8,vU.y*.9);
  float siri=sum(q*vec2(.55,1.3)+4.), sitno=sum(q*vec2(3.,5.)+9.), vl=sum(vec2(q.x*2.4+q.y*1.6,q.y*(vM==2?14.:4.))), y=q.y-.16;
  float zal=q.x+1.7*sqrt(y*y+.04)+.8*siri+.14*sitno, aa=fwidth(zal)*1.5, f=abs(fract(zal)-.5)*2.;
  float deb=mix(.74,.92,h2(vec2(floor(zal+.5),3.7)))+.10*(sitno-.5)+.05*y*y, mast=smoothstep(deb-aa,deb+.10+aa,f);
  float nit=smoothstep(.80-aa*2.,1.,abs(fract(zal*2.5+q.y*.6+.4*sitno)-.5)*2.)*smoothstep(.35,.7,sum(q*vec2(1.3,2.4)+21.))/(1.+aa*6.);
  alb=mix(vec3(.78,.082,.012),vec3(.95,.215,.042),siri*.55+vl*.45); alb=mix(alb,vec3(1.,.36,.12),smoothstep(.30,.95,f)*.32);
  alb=mix(alb,vec3(1.,.69,.50),clamp(mast*.92+nit*.40*(1.-mast),0.,1.)); vis=.0024*vl+.006*sitno-.0012*mast;
  if(vM==2){ /* tanak rub propušta svjetlo */
    float tanko=clamp(smoothstep(.70,1.,abs(vU.y))+smoothstep(.84,1.,abs(vU.x)),0.,1.);
    alb=mix(alb,vec3(.84,.15,.035),tanko*.2); prolaz=vec3(1.,.27,.055)*tanko*(.07+.20*clamp(.55-nl,0.,1.));
  }
  omot=.55; sss=vec3(1.,.30,.08); prod=.16; spec=.5; hrap=46.; mokro=1.2; odb=.25; meko=.08; crno=.38; kljuc*=1.25;
#endif
#ifdef M_NORI
  /* presovan list: vlakna u dva pravca, svilen sjaj i sitne rupice kroz koje se probija svjetlo */
  vec2 p=vU.xy; float a=fbm(p*4.5), v1=sum(KR*p*vec2(30.,5.)+a*5.), v2=sum(p*vec2(6.,26.)+a*4.+11.), rup=smoothstep(.86,.95,sum(p*14.+3.));
  alb=mix(vec3(.005,.013,.009),vec3(.036,.062,.026),clamp(a*.7+v1*.3+v2*.3-.32,0.,1.))+vec3(.016,.026,.010)*smoothstep(.62,.95,max(v1,v2));
  alb=mix(alb,vec3(.12,.16,.06),rup*.6); vis=.0020*v1+.0020*v2-.004*rup;
  spec=.10+.12*a; hrap=16.; omot=.15; odb=.05; meko=.15;
#endif
#ifdef M_POVRCE
  if(vM==5){ /* avokado: od maslačno žute uz košticu do zelene uz koru */
    float t=clamp(.46-vU.z*.44+vU.y*.12+.26*(sum(vU.xz*vec2(2.2,3.))-.5),0.,1.), pr=fbm(vU.xz*vec2(4.,1.5));
    alb=mix(mix(vec3(.88,.73,.26),vec3(.62,.67,.15),smoothstep(.12,.62,t)),vec3(.21,.38,.045),smoothstep(.62,1.,t))*(.90+.20*pr);
    vis=.004*pr; sss=vec3(.62,.60,.14); omot=.55; prod=.16; spec=.40; hrap=24.; odb=.11; meko=.13;
  } else if(vM==6){ /* krastavac: kora, mokro meso i sjemenke u želeu */
    float sv=sum(vU.xz*vec2(5.,1.8)); vec3 m=mix(vec3(.62,.82,.42),vec3(.87,.94,.70),sv), k=mix(vec3(.015,.10,.025),vec3(.10,.30,.07),sum(vU.xz*vec2(1.2,4.)));
    float g=vU.x*2.7+vU.z*.9, r=h2(vec2(floor(g),5.)); /* jedan red sjemenki, svaka malo pomjerena */
    float sjem=length(vec2((fract(g)-.5+(r-.5)*.24)*2.6,(vU.y-.16-(r-.5)*.3)*3.2));
    m=mix(m,vec3(.45,.70,.28),smoothstep(1.45,.95,sjem)*.7); m=mix(m,vec3(.95,.94,.74),smoothstep(1.,.75,sjem));
    alb=mix(m,k,smoothstep(.62,.82,abs(vU.y))); vis=.005*sv+.006*smoothstep(1.05,.4,sjem);
    sss=vec3(.5,.75,.3); omot=.5; prod=.18; spec=.55; hrap=55.; mokro=.8; odb=.20; meko=.05; crno=.2;
  } else { /* philadelphia sir */
    float t=fbm(vU.xz*vec2(4.,2.6)); n=normalize(n+.34*vec3(t-.5,sum(vU.xz*vec2(5.,3.)+9.)-.5,0.));
    alb=vec3(.97,.955,.90)*(.94+.09*t); omot=.6; sss=vec3(1.,.93,.8); spec=.2; hrap=22.; odb=.04;
  }
#endif
#ifdef M_TANJIR
  /* crvena glazura s mrežom pukotina, kao na njihovom tanjiru */
  vec2 q=vU.xz*1.55; q+=.35*vec2(sum(q*2.),sum(q*2.+5.)); float a=abs(sum(q*2.1)-.5),b=abs(sum(q*2.1+31.)-.5);
  float l=min(smoothstep(.045,.012,a)*step(.42,sum(q*1.3+9.)),1.)+smoothstep(.04,.012,b)*step(.5,sum(q*1.1+19.));
  /* dublja glazura: boja potamni kad se gleda ukoso, a na oštrom rubu je tanja i svjetlija */
  alb=mix(vec3(.70,.013,.008),vec3(.86,.040,.018),smoothstep(.38,.52,vU.y))*(.62+.38*clamp(dot(n,v),0.,1.)); alb=mix(alb,vec3(.17,.003,.003),clamp(l,0.,1.)*.62);
  spec=.5; hrap=120.; mokro=1.2; omot=.25; odb=.16; crno=.56; kljuc*=1.25;
#endif
#if defined(M_LOSOS) || defined(M_NORI) || defined(M_POVRCE)
  n=reljef(n,vis); nl=dot(n,uL);
#endif
#ifdef M_NOZ
  /* nož: brušen čelik s kosinom i svijetlom ivicom, crni prsten, drška od svijetlog drveta */
  vec3 celik=vec3(0.); vec2 nu=vec2((2.09-vU.z)/1.08,(1.255-vU.y)/.54);
  float urez=texture(uPis,nu).a, urez2=texture(uPis,nu-vec2(.014,.034)).a;
  if(vU.z>-.43){
    float u=clamp(vU.z/NOZ_D,0.,1.), y0=NOZ_V*pow(clamp((u-.55)/.45,0.,1.),2.3), y1=NOZ_H-(NOZ_H-NOZ_V)*(.35*u+.65*pow(u,5.)), d=vU.y-y0;
    float lice=step(.5,vS.x), kos=lice*step(vS.y,-.03), ploha=lice*(1.-kos);
    float br=.55*sum(vec2(vU.y*33.,vU.z*1.2))+.45*sum(vec2(vU.y*13.+5.,vU.z*.5+2.))-.5; /* tragovi brušenja */
    float kal=smoothstep(.38,.24,d+.12*(sum(vec2(vU.z*2.1,3.))-.5)+.05*(sum(vec2(vU.z*7.,9.))-.5)); /* kaljeni dio kosine */
    celik=mix(mix(vec3(.12,.125,.135),vec3(.27,.28,.295),smoothstep(.6,1.36,vU.y)),mix(vec3(.31,.32,.335),vec3(.52,.53,.54),kal),kos)*(1.+.6*br);
    float t=vU.z-uSjaj+(vU.y-.7)*.6+kos*.55, tr=exp(-t*t*1.6)+.5*exp(-(t-1.9)*(t-1.9)*14.);
    celik+=vec3(.80,.79,.75)*tr*(.72+.7*br)*mix(.85,1.,kos);
    celik=mix(celik,celik*.14,urez*ploha)+vec3(.40)*max(urez2-urez,0.)*ploha;
    celik+=vec3(.42)*lice*smoothstep(.026,.004,abs(vU.y-mix(y0,y1,.46)));
    celik=mix(celik,vec3(1.2,1.18,1.12),lice*smoothstep(.06,.022,d));
    alb=vec3(.17); spec=.5; hrap=30.; odb=.30; omot=.25;
  } else if(vU.z>-1.16){ alb=vec3(.012,.011,.010); spec=.9; hrap=70.; odb=.35; omot=.1; }
  else {
    float g=fbm(vec2(vU.y*5.+vU.x*4.,vU.z*.42+3.)), f=sum(vec2((vU.y+vU.x*.8)*38.,vU.z*1.6));
    alb=mix(vec3(.82,.61,.37),vec3(.62,.40,.20),smoothstep(.30,.75,g))*(.88+.22*f); spec=.16; hrap=22.; omot=.4; odb=.03;
  }
#endif
#ifdef M_STAP
  /* crni lak: dva tanka crvena prstena i uzak odsjaj koji ide cijelom dužinom */
  float pr=smoothstep(.095,.070,abs(vU.x-5.))+smoothstep(.095,.070,abs(vU.x-5.42));
  vec3 hs=normalize(uL+v); hs=normalize(hs-uStO*dot(hs,uStO)); float od=max(dot(n,hs),0.);
  alb=mix(vec3(.012,.010,.010),vec3(.70,.020,.012),min(pr,1.))+vec3(1.,.96,.90)*(.34*pow(od,90.)+.05*pow(od,9.));
  spec=.6; hrap=70.; omot=.3; odb=.40;
#endif
  float w=clamp((nl+omot)/(1.+omot),0.,1.); kljuc*=mix(w*w,w,.6)*s;
  vec3 amb=mix(vec3(.30,.27,.25),vec3(.62,.63,.60),n.y*.5+.5)*.52+vec3(.55,.10,.05)*(.20+.9*uCrv)*clamp(-n.z*.6+.55-.25*n.y,0.,1.)*.55;
#if defined(ZRNO) || defined(M_RIZA)
  vec3 ao=vAo*mix(vec3(1.22,1.,.78),vec3(1.),vAo); /* između zrna je toplo, ne sivo */
#else
  float ao=vAo;
#endif
  vec3 c=alb*(kljuc+amb)*ao;
  float rub=pow(1.-clamp(dot(n,v),0.,1.),3.), sjaj=max(dot(n,normalize(uL+v)),0.);
  c+=sss*alb*((.06+prod)*rub+prod*clamp(nl+.8,0.,1.)*(1.-s))*ao+prolaz;
#if defined(M_LOSOS) || defined(M_POVRCE) || defined(M_TANJIR)
  c+=vec3(1.,.97,.9)*mokro*pow(sjaj,hrap*4.)*s;
#endif
  c+=vec3(1.,.97,.9)*spec*pow(sjaj,hrap)*s*1.1;
#if !defined(ZRNO) && !defined(M_RIZA)
  c+=max(okolina(reflect(-v,n),meko)-crno,0.)*(odb*(.35+.65*rub)+.25*odb*rub)*mix(.55,1.,s)*vAo;
#endif
#ifdef M_NOZ
  c+=celik*mix(.85,1.,s);
#endif
  c=c/(1.+max(max(c.r,max(c.g,c.b))-.82,0.)*.62); o=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.);
#endif
}`;

  /* prevođenje ide u pozadini, najviše dva programa odjednom: stranica je živa odmah, a scena uleti čim je spremna */
  const uPozadini = gl.getExtension('KHR_parallel_shader_compile'), programi = [];
  /* red = dio priče u kojem se program prvi put vidi: 0 nigiri, 1 nori, 2 punjenje, 3 nož, 4 tanjir i štapići. Tim redom se i spremaju */
  const program = (red, v, f, van) => { const P = { red, v, f, van, u: {}, faza: 0 }; programi.push(P); return P; };
  function prevedi(P) {
    const p = P.p = gl.createProgram(); P.faza = 1;
    P.dijelovi = [[gl.VERTEX_SHADER, P.v], [gl.FRAGMENT_SHADER, P.f]].map(([t, s]) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); return x; });
    if (P.van) gl.transformFeedbackVaryings(p, P.van, gl.INTERLEAVED_ATTRIBS);
    gl.linkProgram(p);
  }
  function zavrsi(P) {
    const { p, dijelovi, u } = P; P.faza = 2;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error([gl.getProgramInfoLog(p), ...dijelovi.map((x) => gl.getShaderInfoLog(x))].join('\n'));
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const { name } = gl.getActiveUniform(p, i); u[name.replace('[0]', '')] = gl.getUniformLocation(p, name); }
  }
  /* jedan korak po sličici; tačno je kad su gotovi svi programi do tog reda */
  function prevodi(red) {
    const ovi = programi.filter((P) => P.red <= red), uToku = ovi.filter((P) => P.faza === 1), gotov = uToku.find((P) => !uPozadini || gl.getProgramParameter(P.p, uPozadini.COMPLETION_STATUS_KHR)), novi = ovi.find((P) => !P.faza);
    if (gotov) zavrsi(gotov);
    if (novi && (gotov || uToku.length < (red ? 1 : 2))) prevedi(novi);
    return ovi.every((P) => P.faza === 2);
  }
  const D = (...x) => x.map((i) => `#define ${i}`).join('\n'), PRAZNO = '#version 300 es\nprecision mediump float;void main(){}';
  const RZ = program(0, VERT(D('RACUN')), PRAZNO, ['oP', 'oQ', 'oS']);
  const GZ = program(0, VERT(D('ZRNO')), FRAG(D('ZRNO')));
  const GL = program(0, VERT(D('V_LOSOS', 'V_PUNJENJE')), FRAG(D('M_LOSOS')));
  const GR = program(0, VERT(D('V_TIJELO', 'V_LIST')), FRAG(D('M_RIZA')));
  const GN = program(1, VERT(D('V_LIST')), FRAG(D('M_NORI')));
  const GV = program(2, VERT(D('V_PUNJENJE')), FRAG(D('M_POVRCE')));
  const GT = program(4, VERT(D('V_TANJIR')), FRAG(D('M_TANJIR')));
  const GP = program(0, VERT(D('V_PAPIR')), FRAG(D('PAPIR')));
  const GStap = program(4, VERT(D('V_STAP')), FRAG(D('M_STAP'))), SStap = program(4, VERT(D('SJENA', 'V_STAP')), PRAZNO);
  const SZ = program(0, VERT(D('SJENA', 'ZRNO')), PRAZNO);
  const S1 = program(0, VERT(D('SJENA', 'V_TIJELO', 'V_LOSOS')), PRAZNO);
  const S2 = program(1, VERT(D('SJENA', 'V_LIST', 'V_PUNJENJE', 'V_TANJIR')), PRAZNO);
  /* nož: dužina oštrice, visina kod pete, visina vrha, debljina hrpta */
  const NOZ = { d: 8.4, h: 1.36, v: 0.98, t: 0.17 };
  const GO = program(3, VERT(D('V_NOZ')), FRAG(D('M_NOZ', `NOZ_D ${NOZ.d.toFixed(2)}`, `NOZ_H ${NOZ.h.toFixed(2)}`, `NOZ_V ${NOZ.v.toFixed(2)}`)));
  const SO = program(3, VERT(D('SJENA', 'V_NOZ')), PRAZNO);

  /* ---------- geometrija ---------- */
  const bafer = (d, t = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, gl.STATIC_DRAW); return b; };
  function mreza(p, n, i) {
    const v = gl.createVertexArray(); gl.bindVertexArray(v);
    bafer(new Float32Array(p)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    bafer(new Float32Array(n)); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
    bafer(new Uint16Array(i), gl.ELEMENT_ARRAY_BUFFER); return { v, n: i.length };
  }
  /* mreža u×v tačaka iz funkcije f(a,b) -> [p,n] */
  function povrs(U, V, f, P = [], N = [], I = []) {
    const o = P.length / 3;
    for (let a = 0; a <= U; a++) for (let b = 0; b <= V; b++) { const [p, n] = f(a / U, b / V); P.push(...p); N.push(...n); }
    for (let a = 0; a < U; a++) for (let b = 0; b < V; b++) { const q = o + a * (V + 1) + b; I.push(q, q + 1, q + V + 1, q + 1, q + V + 2, q + V + 1); }
    return [P, N, I];
  }
  const oblikZrna = (a, b) => { /* kratko japansko zrno: punije i malo spljošteno */
    const t = a * Math.PI, f = b * Math.PI * 2, x = -Math.cos(t), r = Math.pow(Math.sin(t), 0.67), d = 0.091 * (1 - 0.12 * x), c = Math.cos(f), s = Math.sin(f);
    return [[x * 0.211, c * r * d * 0.95 - 0.028 * x * x, s * r * d * 1.04], jedV([x * 0.5 * (1 - r * 0.6), c * r * 1.05, s * r * 0.96])];
  };
  const zrno = mreza(...povrs(6, 6, oblikZrna)), zrnoFino = mreza(...povrs(10, 9, oblikZrna)), zrnoSj = mreza(...povrs(4, 4, oblikZrna));
  const TIJELO = [1.74, 0.62, 0.84], EX = 2.7;
  const naTijelu = (d) => { const l = Math.pow(d.reduce((a, c, i) => a + Math.pow(Math.abs(c / TIJELO[i]), EX), 0), -1 / EX), p = d.map((c) => c * l); return [p, jedV(p.map((c, i) => Math.sign(c) * Math.pow(Math.abs(c / TIJELO[i]), EX - 1) / TIJELO[i]))]; };
  const tijelo = mreza(...povrs(16, 24, (a, b) => { const t = a * Math.PI, f = b * Math.PI * 2, [p, n] = naTijelu([-Math.cos(t) + 1e-5, Math.sin(t) * Math.cos(f) + 1e-5, Math.sin(t) * Math.sin(f)]); return [p.map((c) => c * 0.93), n]; }));
  const slab = mreza(...povrs(64, 36, (a, b) => { const u = a * 2 - 1; return [[Math.sign(u) * (1 - Math.pow(1 - Math.abs(u), 1.6)) * 0.999, b * Math.PI * 2, 0], [0, 1, 0]]; }));
  /* list: s po dužini savijanja, x po osi, h visina; normale u lokalnom okviru */
  const list = (h0, h1, w, U) => {
    const L = Math.PI, d = [[], [], []];
    povrs(U, 2, (a, b) => [[(a * 2 - 1) * L, (b - 0.5) * w, h1], [0, 1, 0]], ...d); povrs(U, 2, (a, b) => [[(a * 2 - 1) * L, (b - 0.5) * w, h0], [0, -1, 0]], ...d);
    for (const z of [-1, 1]) { povrs(U, 1, (a, b) => [[(a * 2 - 1) * L, z * w / 2, lin(h0, h1, b)], [z, 0, 0]], ...d); povrs(1, 1, (a, b) => [[z * L, (a - 0.5) * w, lin(h0, h1, b)], [0, 0, z]], ...d); }
    return mreza(...d);
  };
  const nori = list(-0.045, 0, 1.081, 72), podloga = list(0, 0.53, 1.02, 48);
  const sipka = (() => {
    const d = [[], [], []], se = (f) => [Math.cos(f), Math.sin(f)].map((c) => Math.sign(c) * Math.pow(Math.abs(c), 0.6));
    povrs(4, 20, (a, b) => { const f = b * Math.PI * 2; return [[a * 2 - 1, ...se(f)], [0, Math.cos(f), Math.sin(f)]]; }, ...d);
    for (const k of [-1, 1]) povrs(3, 20, (a, b) => { const [y, z] = se(b * Math.PI * 2); return [[k * (1 + 0.03 * (1 - a * a)), y * a, z * a], [k, 0, 0]]; }, ...d);
    return mreza(...d);
  })();
  const tanjir = (() => { /* zaobljeni pravougaonik, profil od dna preko ruba do sredine */
    const X = 8.28, Z = 2.68, T = 88, R = 1.95;
    const prof = [[0.95, -0.42, -0.4, -0.9], [0.08, 0.36, 0.9, -0.3], [0, 0.46, 0.95, 0.3], [0.07, 0.53, 0.2, 0.98], [0.2, 0.51, -0.5, 0.85], [0.55, 0.26, -0.6, 0.8], [1.0, 0.05, -0.35, 0.94], [1.4, 0, 0, 1], [1.95, 0, 0, 1], [2.679, 0, 0, 1]];
    return mreza(...povrs(prof.length - 1, T, (a, b) => {
      const [ins, y, no, ny] = prof[Math.round(a * (prof.length - 1))], f = b * Math.PI * 2, c = Math.cos(f), s = Math.sin(f), r = Math.max(0, R - ins), m = Math.max(ins, R);
      return [[(X - m) * ogr(c * 40, -1, 1) + c * r, y, (Z - m) * ogr(s * 40, -1, 1) + s * r], jedV([c * no, ny, s * no])];
    }));
  })();
  /* štapić: dug konus, y = 0 je vrh; crta se dvaput, lijevi i desni */
  const stapic = (() => {
    const prof = [[0, 0, -9], [0.006, 0.045, -1.6], [0.04, 0.076, -0.5], [0.1, 0.09, -0.06], [0.6, 0.0945, -0.01], [18, 0.235, -0.01], [18, 0, 9]];
    return mreza(...povrs(prof.length - 1, 16, (a, b) => { const [y, r, ny] = prof[Math.round(a * (prof.length - 1))], f = b * Math.PI * 2; return [[Math.cos(f) * r, y, Math.sin(f) * r], jedV([Math.cos(f), ny, Math.sin(f)])]; }));
  })();
  const papir = mreza([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], [0, 1, 2, 0, 2, 3]);

  /* ---------- nož (yanagiba): z od pete (0) do vrha, y od ivice do hrpta, x debljina; kosina je na strani +x ---------- */
  const noz = (() => {
    const d = [[], [], []], { d: DZ, h: HZ, v: YV, t: TZ } = NOZ, U = 44;
    const presjek = (a) => { /* tačke presjeka za mjesto duž oštrice; gušće prema vrhu */
      const u = 1 - Math.pow(1 - a, 1.5), y0 = YV * Math.pow(ogr((u - 0.55) / 0.45), 2.3), y1 = HZ - (HZ - YV) * (0.35 * u + 0.65 * Math.pow(u, 5)), t = TZ * (1 - 0.72 * Math.pow(u, 1.6)) / 2, m = Math.min(0.03, (y1 - y0) * 0.3);
      return { z: u * DZ, k: [[-t, y1], [t, y1], [t, lin(y0, y1, 0.46)], [-t + 0.012, y0 + m], [-t, y0]], nk: jedV([lin(y0, y1, 0.46) - y0 - m + 1e-4, -(2 * t - 0.012), 0]) };
    };
    /* hrbat, ploha, kosina, sječivo, poleđina */
    [[0, 1, [0, 1, 0]], [1, 2, [1, 0, 0]], [2, 3, null], [3, 4, [0.6, -0.8, 0]], [4, 0, [-1, 0, 0]]].forEach(([i, j, n]) => povrs(U, 1, (a, b) => { const { z, k, nk } = presjek(a), p = b ? k[j] : k[i]; return [[p[0], p[1], z], n || nk]; }, ...d));
    { const { k } = presjek(0); povrs(1, 4, (a, b) => { const y = lin(0, HZ, b), des = y > k[2][1] ? k[2][0] : lin(k[4][0], k[2][0], y / k[2][1]); return [[lin(k[4][0], des, a), y, 0], [0, 0, -1]]; }, ...d); } /* peta */
    /* vrat između oštrice i prstena */
    const vy = [HZ - 0.66, HZ - 0.08], vx = TZ * 0.42;
    for (const s of [-1, 1]) { povrs(1, 1, (a, b) => [[s * vx, lin(...vy, b), lin(-0.42, 0.04, a)], [s, 0, 0]], ...d); povrs(1, 1, (a, b) => [[lin(-vx, vx, b), vy[s > 0 ? 1 : 0], lin(-0.42, 0.04, a)], [0, s, 0]], ...d); }
    /* osmougaone plohe: prsten od roga, pa drška koja se blago širi prema kraju */
    const yc = HZ - 0.42, R = 1 / Math.cos(Math.PI / 8), ugao = (k) => (k - 0.5) * Math.PI / 4;
    const osam = (z0, x0, y0, z1, x1, y1) => { for (let k = 0; k < 8; k++) povrs(1, 1, (a, b) => { const f = ugao(k + b); return [[Math.cos(f) * R * lin(x0, x1, a), yc + Math.sin(f) * R * lin(y0, y1, a), lin(z0, z1, a)], jedV([Math.cos(k * Math.PI / 4) / x0, Math.sin(k * Math.PI / 4) / y0, 0])]; }, ...d); };
    const kapa = (z, x, y, n) => povrs(1, 8, (a, b) => { const f = ugao(b * 8); return [[Math.cos(f) * R * x * a, yc + Math.sin(f) * R * y * a, z], [0, 0, n]]; }, ...d);
    kapa(-0.44, 0.33, 0.40, 1); osam(-0.44, 0.33, 0.40, -1.15, 0.345, 0.415);
    osam(-1.17, 0.34, 0.41, -5.7, 0.41, 0.49); osam(-5.7, 0.41, 0.49, -5.78, 0.36, 0.44); kapa(-5.78, 0.36, 0.44, -1);
    return mreza(...d);
  })();
  /* natpis na oštrici: tekstura iz 2D platna, upisana čim stigne pismo stranice */
  const tPis = gl.createTexture();
  (() => {
    const c = document.createElement('canvas'), x = c.getContext('2d'), pismo = '112px ' + (getComputedStyle(document.documentElement).getPropertyValue('--pismo-naslov').trim() || 'sans-serif'); c.width = 256; c.height = 128;
    const posalji = () => {
      gl.bindTexture(gl.TEXTURE_2D, tPis); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    };
    const upisi = () => { x.font = pismo; x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('着物', 128, 66); posalji(); };
    posalji(); if (document.fonts && document.fonts.load) document.fonts.load(pismo, '着物').then(upisi, upisi); else upisi();
  })();

  /* ---------- zrna: svako ima mjesto u nigiriju (A) i mjesto u rolni (B) ---------- */
  const mob = Math.min(innerWidth, innerHeight) < 600;
  const PO = mob ? 300 : 400, NZ = PO * 10, NIG = mob ? 1000 : 1250, SLOB = mob ? 150 : 260;
  let vRacun, bZrna, sjeme = 7; const sl = () => { sjeme = (sjeme * 16807) % 2147483647; return sjeme / 2147483647; }, sr = () => sl() - 0.5;
  (() => {
    const [A, Aq, B, Bq, Z] = Array.from({ length: 5 }, () => new Float32Array(NZ * 4));
    for (let i = 0; i < NZ; i++) {
      if (i < NIG) {
        const y = 1 - 2 * (i + 0.5) / NIG, r = Math.sqrt(1 - y * y), f = i * 2.399963, [p, n] = naTijelu([y + sr() * 0.05, r * Math.cos(f) + sr() * 0.05, r * Math.sin(f) + sr() * 0.05]), d = 0.975 + sl() * 0.075;
        A.set([p[0] * d, p[1] * d, p[2] * d, 1], i * 4); Aq.set(qOsi([sr(), sr(), sr()], n.map((c) => c + sr() * 0.12)), i * 4);
      } else if (i < NIG + SLOB) { A.set([sl(), sl(), sl(), 2], i * 4); Aq.set(qOsi([sr(), sr(), sr()], [sr(), sl(), sr()]), i * 4); } else { A.set([sr() * 2.4, sr() * 0.6, sr() * 0.8, 0], i * 4); Aq.set([0, 0, 0, 1], i * 4); }
      Z.set([sl(), sl(), sl(), sl()], i * 4);
    }
    /* zrna iz nigirija završe rasuta po cijeloj rolni */
    const red = Array.from({ length: NZ }, (_, i) => i); for (let i = NZ - 1; i > 0; i--) { const j = Math.floor(sl() * (i + 1)); [red[i], red[j]] = [red[j], red[i]]; }
    const LICE = Math.round(PO * 0.31);
    for (let k = 0; k < 10; k++) for (let j = 0; j < PO; j++) {
      const i = red[k * PO + j]; let s, x, h, q;
      if (j < LICE * 2) { /* presjek komada, s obje strane */
        const z = j < LICE ? 1 : -1, m = j % LICE, r = Math.sqrt(lin(0.25, 0.7225, (m + 0.5) / LICE)); s = ((m * 2.399963 + k) % (Math.PI * 2)) - Math.PI; h = 1 - r; x = z * (0.515 + sl() * 0.035);
        const f = r > 0.66 ? (sl() < 0.5 ? 1 : -1) * (Math.PI / 2 + sr() * 0.8) : sl() * 6.283; /* uz rub leže uzduž, da ne probiju nori */
        q = qOsi([sr() * 0.4, Math.cos(f), Math.sin(f)], [z, sr() * 0.4, sr() * 0.4]);
      } else {
        const m = j - LICE * 2, f = sl() * 6.283; s = (((m * 0.7548777 + k * 0.37) % 1) - 0.5) * 6.24; x = ((m * 0.5698403 + k * 0.11) % 1) - 0.5; h = 0.52 + sl() * 0.06;
        if (m % 4 === 0) { s = (m % 8 ? 1 : -1) * 3.13; h = 0.15 + sl() * 0.36; } /* ivice lista */
        q = qOsi([Math.cos(f), sr() * 0.4, Math.sin(f)], [sr() * 0.4, 1, sr() * 0.4]);
      }
      B.set([s, x, h, k], i * 4); Bq.set(q, i * 4);
    }
    /* ulaz: podaci o zrnu; izlaz: gotov položaj, koji onda čitaju i sjena i slika */
    vRacun = gl.createVertexArray(); gl.bindVertexArray(vRacun);
    [A, Aq, B, Bq, Z].forEach((d, i) => { bafer(d); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 0, 0); });
    gl.bindVertexArray(null); bZrna = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bZrna); gl.bufferData(gl.ARRAY_BUFFER, NZ * 40, gl.DYNAMIC_COPY);
    for (const m of [zrno, zrnoFino, zrnoSj]) { gl.bindVertexArray(m.v); gl.bindBuffer(gl.ARRAY_BUFFER, bZrna); [[4, 0], [4, 16], [2, 32]].forEach(([n, o], i) => { gl.enableVertexAttribArray(2 + i); gl.vertexAttribPointer(2 + i, n, gl.FLOAT, false, 40, o); gl.vertexAttribDivisor(2 + i, 1); }); }
    gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null);
  })();

  /* ---------- sjena ---------- */
  const VS = mob ? 1024 : 1536, tSj = gl.createTexture(), fSj = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, tSj); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, VS, VS);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fSj); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tSj, 0); gl.drawBuffers([gl.NONE]); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  /* sitno pomoćno platno, s istim brojem uzoraka kao pravo: na njemu se odrade prvi crteži, koji znaju zastati */
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); const uzoraka = gl.getParameter(gl.SAMPLES), fProba = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fProba);
  for (const [m, f] of [[gl.COLOR_ATTACHMENT0, gl.RGBA8], [gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24]]) { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, uzoraka, f, 8, 8); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, m, gl.RENDERBUFFER, r); }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const L = jedV([-0.42, 0.66, 0.74]), Lx = jedV([L[2], 0, -L[0]]), Ly = krst(L, Lx);

  /* ---------- stanje ---------- */
  const KRAJ = 4.25; /* dužina priče, prije slijetanja */
  const REZ0 = 3.205, REZP = 0.052; /* prvi rez i razmak između rezova: nož je na dnu tačno u REZ0 + i * REZP */
  const T = window.KIMONO && window.KIMONO.traka;
  const rijeci = [...document.querySelectorAll('.hero-korak span')].map((n) => [n, ...n.dataset.od.split(' ').map(Number)]), ime = $('.hero-ime'), dno = $('.hero-dno'), vrh = $('.vrh'), more = $('.hero-more');
  let W = 1, H = 1, SH = 1, LET = 0.86; /* širina, visina platna, visina scene, koliko ekrana traje slijetanje */
  let q = 0, qc = 0, vrijeme = 0, uvod = 0, uvodSunca = 0;
  let radi = false, zadnje = 0, sletio = null, slijetanje = 0, zadnjiPpu = 100, pomak = [0, 0];
  let okret = 0, vOkret = 0, udar = 0, vUdar = 0, hvatanje = null, misX = 9, misY = 9, misJ = 0, misCx = 9, misCy = 9, pogX = 0, pogY = 0, pogCx = 0, pogCy = 0;
  let spremno = false, stupanj = 0, ograda = null, kadrova = 0, cekanje = 0, trajalo = 0, sve = 0; /* stupanj: koji se dio priče upravo sprema, SVI = sve je tu */ const pocetak = performance.now();
  const komQ = new Float32Array(40), komP = new Float32Array(30), gust = [1, 1]; /* gustoća piksela: mirni kadar, priča */
  let faza = 1, prosjek = 0.016, nova = false, ceka = 22, prije = 0, proba = false, zakazan = 0, dobrih = 0, zadnja = 1; const dizao = [0, 0]; /* 1 = oštrina upravo podignuta, 2 = više se ne diže */

  function mjere() {
    W = document.documentElement.clientWidth; H = platno.clientHeight || innerHeight; SH = scena.clientHeight || innerHeight || 1;
    LET = Math.min(0.86, 0.97 - vrh.offsetHeight / SH); /* na niskom ekranu sleti ranije: gotovo je čim traka dođe pod zaglavlje */
    const g = Math.min(devicePixelRatio || 1, mob ? 1.75 : 1.5) * gust[faza], s = Math.round(W * g), v = Math.round(H * g);
    if (platno.width !== s || platno.height !== v) { platno.width = s; platno.height = v; }
  }

  /* sve što prizor treba znati za mjesto v u priči */
  function racunaj(v) {
    const usko = W < 900, s = { v, usko };
    s.ulaz = 1 - dio(uvod, 0.15, 2.1); s.vih = Math.max(s.ulaz, dio(v, 0.16, 0.95)); s.pad = ogr((v - 1.2) / 0.85); s.punj = ogr((v - 2.08) / 0.62); s.zatv = dio(v, 2.72, 3.22);
    s.k = v < 1.7 ? kk(v, [[0.75, 1.7], [1.25, 0]]) : s.zatv; s.yof = s.k < 1 ? s.k * s.k : 1 / s.k; s.tan = dio(v, 3.42, 4.0);
    s.crv = dio(v, 0.45, 0.95) * (1 - dio(v, 3.35, 3.9));

    /* kadar: položaj na ekranu, veličina i ugao */
    const p0 = usko ? Math.min(W * 0.88, H * 0.6) / 4.5 : Math.min(W * 0.5, H * 0.94) / 4.5, pV = usko ? H / 17 : H / 12;
    const pL = usko ? Math.min(H * 0.66 / 11.4, W / 8.6) : Math.min(W * 0.62 / 11, H * 0.80 / 8), pT = usko ? Math.min(H * 0.66 / 16.8, W / 12.6) : Math.min(W * 0.62 / 14.5, H * 0.8 / 12);
    s.ppu = kk(v, [[0.1, p0], [0.95, pV], [1.35, pL], [2.6, pL], [3.2, pL * 1.06], [3.95, pT]]);
    s.ex = kk(v, usko ? [[0.1, W * 0.485], [0.9, W * 0.5], [1.35, W * 0.46], [3.4, W * 0.46], [4.0, W * 0.5]] : [[0.1, W * 0.53], [0.9, W * 0.5], [1.35, W * 0.56], [3.4, W * 0.56], [4.0, W * 0.54]]);
    s.ey = kk(v, usko ? [[0.1, SH * 0.5], [0.9, SH * 0.47], [1.35, SH * 0.46], [4.0, SH * 0.5]] : [[0.1, SH * 0.535], [0.9, SH * 0.5], [1.35, SH * 0.47], [4.0, SH * 0.5]]);
    s.D = kk(v, [[0.1, 13], [0.9, 15], [1.4, 24], [3.4, 26], [4.0, 60]]);
    const a = usko ? 62 : 14, njih = 1 - dio(v, 3.4, 4.2);
    let rz = kk(v, [[1.0, -a - 24], [1.5, -a], [2.6, -a + 5], [3.3, -a - 4], [4.0, usko ? -62 : -28]]);
    let rx = kk(v, [[1.0, 20], [1.5, 52], [2.2, 44], [3.0, 26], [3.4, 34], [4.05, 86]]) + (Math.sin(vrijeme * 0.7) * 2.2 + pogY * 9) * njih;
    const ry = kk(v, [[1.0, -60], [1.5, -10], [2.4, -14], [3.1, -30], [3.5, -22], [4.0, 0]]) + (Math.sin(vrijeme * 0.5) * 3 + okret * 40 + pogX * 12) * njih;

    /* slijetanje: prati stvarno mjesto tanjira na traci */
    s.traka = T ? T.mjesto() : null; s.e = T ? dio(v, KRAJ - 0.02, KRAJ + LET) : 0;
    if (s.e > 0) {
      const { e, traka: c } = s, m = c.S / 509;
      s.ex = lin(s.ex, c.x, e); s.ey = lin(s.ey, c.y - 6.5 * m, e); s.ppu = Math.exp(lin(Math.log(s.ppu), Math.log(30 * m), e)) * (1 + Math.sin(Math.PI * e) * 0.28);
      rz = lin(rz, -35, e); rx = lin(rx, 90, e); s.D = lin(s.D, 90, e);
    }
    s.MAp = [0, Math.sin(vrijeme * 0.9) * 0.05 - 0.12, 0];
    s.MAq = zxy(-13 + Math.sin(vrijeme * 0.6) * 1.6, 27 + Math.sin(vrijeme * 0.8) * 2 + pogY * 14 + v * 30, -27 + Math.sin(vrijeme * 0.45) * 6 + okret * 70 + pogX * 22 - v * 60);
    s.MBq = zxy(rz, rx, ry);

    /* deset komada: jedna rolna, pa rezovi, pa red po red na tanjir */
    const slog = ogr((v - 3.55) / 0.56), KW = 1.08, od = [], trz = [];
    for (let i = 0; i < 9; i++) { const r = ogr((v - REZ0 - i * REZP) / 0.1); od.push((1 - (1 - r) * (1 - r)) * 0.42); trz.push(Math.sin(Math.PI * r)); }
    const uk = od.reduce((x, y) => x + y, 0); let po = 0;
    for (let i = 0; i < 10; i++) {
      const x0 = (i - 4.5) * KW + po - uk / 2, lij = trz[i - 1] || 0, des = trz[i] || 0; if (i < 9) po += od[i];
      const t = mek(ogr(slog * 1.8 - i * 0.085)), kol = i >> 1;
      komP.set([lin(x0, (kol - 2) * 1.97, t), lin(Math.max(lij, des) * 0.09, 0.56, t) + Math.sin(Math.PI * t) * (1.7 + 0.12 * i), lin(0, i % 2 ? 0.95 : -0.95, t)], i * 3);
      komQ.set(slerp(qo(0, 0, 1, (lij - des) * 0.13), qm(qo(0, 1, 0, (i * 2.4) % 6.283 - 1.2), qo(0, 0, 1, Math.PI / 2)), t), i * 4);
    }

    /* nož: uleti odozgo desno, u svakom rezu se spusti i povuče kroz rolnu, pa izleti kud je i došao */
    s.noz = null;
    if (v > 3.05 && v < 3.73) {
      const f = (v - REZ0) / REZP, i = ogr(Math.floor(f), -1, 8), t = ogr(f - i), mj = (j) => { j = ogr(j, 0, 8); let p = (j - 4) * KW + od[j] / 2 - uk / 2; while (j--) p += od[j]; return p; };
      const dolje = i > 7 ? 0 : Math.pow(ogr((t - 0.58) / 0.42), 1.7), gore = (i < 0 ? 1 : 1 - Math.pow(1 - ogr(t / 0.36), 2)) * (1 - dolje), naprijed = (i < 0 ? 1 : mek(ogr((t - 0.1) / 0.48))) * (1 - dolje);
      const ul = ogr((v - 3.055) / 0.128), iz = ogr((v - REZ0 - 8.25 * REZP) / 0.09), van = Math.pow(1 - ul, 1.6) + Math.pow(iz, 1.7), okr = 1 - mek(ul) + mek(iz);
      const dohvat = lin(5.2, 2.9, naprijed), nagib = lin(-4, 14, ogr(f / 8)) + lin(6, -6, naprijed) + 18 * okr, smjer = usko ? [0, 14, -2] : [0, 6, -12];
      const qn = qm(qo(0, 1, 0, (usko ? -28 : -62) * St * okr), qm(qo(1, 0, 0, nagib * St), qo(0, 0, 1, -10 * St * okr))), k = rotV(qn, [0, 0, dohvat]);
      const c = [lin(mj(i), mj(i + 1), mek(ogr((t - 0.2) / 0.42))), lin(-1.08, 1.5, gore), 0];
      s.noz = { p: c.map((x, j) => x + smjer[j] * van - k[j]), q: qn, sjaj: dohvat - 1.2 + (1 - mek(ul)) * 6.5 + iz * 6 };
    }

    /* štapići: uhvate deseti komad na kraju rolne (3.77), prenesu ga i spuste na tanjir (4.09), malo se rašire i odu iz kadra (4.24).
       Hvat i pravac drške zadati su u okviru komada, pa se komad u njima nikad ne pomjeri; nagib se mijenja samo oko ose hvata. */
    s.stap = null;
    if (v > 3.6) {
      const n = mek(ogr((v - 3.77) / 0.32)), m = 1 - n, A = [4.5 * KW + uk / 2, 0, 0], B = [A[0] + 1.6, 4.6, -1.4], C = [4.9, 5.4, 1.5], E = [3.94, 0.56, 0.95];
      const q9 = slerp([0, 0, 0, 1], qm(qo(0, 1, 0, (usko ? -25 : -85) * St), qo(0, 0, 1, Math.PI / 2)), n), p9 = E.map((e, j) => m * m * m * A[j] + 3 * m * m * n * B[j] + 3 * m * n * n * C[j] + n * n * n * e);
      komP.set(p9, 27); komQ.set(q9, 36);
      if (v < 4.24) {
        const smjer = (usko ? -25 : -45) * St, nagib = lin(8, 50, n) * St, hv = [0, -Math.sin(smjer), Math.cos(smjer)], dr = [Math.sin(nagib), Math.cos(nagib) * Math.cos(smjer), Math.cos(nagib) * Math.sin(smjer)];
        const ul = 1 - ogr((v - 3.655) / 0.1), iz = ogr((v - 4.115) / 0.125), put = ul * ul * 13 + iz * iz * 15, osa = rotV(q9, dr), vis = rotV(q9, [0.2, 0, 0]);
        s.stap = { p: p9.map((c, j) => c + vis[j] + osa[j] * put), q: qm(q9, qOsi(hv, dr)), o: rotV(s.MBq, osa), r: 1.16 + 0.5 * (1 - dio(v, 3.725, 3.77)) + 0.26 * dio(v, 4.09, 4.12) };
      }
    }

    /* losos pada na rižu, a na skrol odleti prema gledaocu */
    const sp = ogr((uvod - 1.25) / 0.62), pl = 1 - sp * sp, od2 = dio(v, 0.1, 0.62), t = uvod - 1.87, sk = t > 0 ? Math.exp(-t * 6) * Math.sin(t * 22) * 0.09 : 0;
    s.losos = od2 < 0.99 && sp > 0; s.slabP = [od2 * 3.2 + pl * 0.6, pl * 7.5 + od2 * 8.5 + sk, od2 * 3.5]; s.slabQ = zxy(od2 * 70 + pl * 22, -od2 * 120, od2 * 60);
    s.drap = mek(ogr((uvod - 1.55) / 0.4)) * (1 - dio(v, 0.08, 0.3));
    s.sire = ogr(1 - s.vih * 2.6) * (1 - Math.min(1, udar * 0.7));
    s.broj = v < 0.16 && !s.ulaz ? NIG + SLOB : NZ; /* dok nigiri miruje, ostala zrna se ne vide */
    s.lr = kk(v, [[0.2, 5.4], [0.9, 11], [1.5, 8.6], [3.35, 8.6], [3.7, 13], [4.2, 13]]);
    s.papirZ = kk(v, [[0.1, -3.3], [0.55, -10], [1.5, -10], [2.1, -4.6], [3.2, -4.6], [3.5, -13], [3.85, -13], [4.2, -3.4]]);
    s.papir = 1 - s.crv * 0.35 - 0.35 * dio(v, KRAJ + LET - 0.46, KRAJ + LET);
    return s;
  }

  /* ---------- crtanje ---------- */
  function nacrtaj(s, proba) {
    const { v } = s;
    const u1 = { uK: s.k, uYof: s.yof, uT: vrijeme, uVih: s.vih, uPad: s.pad, uDrap: s.drap, uZatv: s.zatv, uPunj: s.punj, uOkret: v, uUdar: udar, uSire: s.sire, uLr: s.lr, uPapirZ: s.papirZ, uCrv: s.crv, uPapir: s.papir };
    const u3 = { uMAp: s.MAp, uMBp: [0, 0, 0], uSlab: s.slabP, uTanj: [(1 - s.tan) * -6, (1 - s.tan) * -16, 0], uMis: [misX, misY, misJ * (1 - dio(v, 3.2, 3.6))], uL: L, uLx: Lx, uLy: Ly, uKp: komP };
    const u4 = { uMAq: s.MAq, uMBq: s.MBq, uSlabQ: s.slabQ, uKq: komQ, uVid: [s.ppu * 2 / W, s.ppu * 2 / H, s.D, 0] };
    if (s.noz) { u1.uSjaj = s.noz.sjaj; u3.uNoz = s.noz.p; u4.uNozQ = s.noz.q; }
    if (s.stap) { u1.uStR = s.stap.r; u3.uStP = s.stap.p; u3.uStO = s.stap.o; u4.uStQ = s.stap.q; }
    const uzmi = ({ p, u }) => {
      gl.useProgram(p);
      for (const n in u1) if (u[n]) gl.uniform1f(u[n], u1[n]);
      for (const n in u3) if (u[n]) gl.uniform3fv(u[n], u3[n]);
      for (const n in u4) if (u[n]) gl.uniform4fv(u[n], u4[n]);
      if (u.uPomak) gl.uniform2f(u.uPomak, s.ex / W * 2 - 1, 1 - s.ey / H * 2);
      if (u.uSj) gl.uniform1i(u.uSj, 0);
    };
    const crtaj = ({ u }, m, vrsta, n = 1, prvi = 0) => { if (u.uVrsta) gl.uniform1i(u.uVrsta, vrsta); if (u.uPrvi) gl.uniform1i(u.uPrvi, prvi); gl.bindVertexArray(m.v); gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0, n); };
    const listovi = (P, r) => { gl.uniform1f(P.u.uSpusti, r); crtaj(P, r ? podloga : nori, 3, 10); };
    const ok = (...x) => x.every((P) => P.faza === 2); /* dio koji se još prevodi pojavi se čim stigne */
    const imaNori = v > 0.7 && ok(GN, S2), imaPodlogu = s.pad > 0.02 && ok(S2), imaPunjenje = s.punj > 0.01 && ok(GV, S2), imaTanjir = s.tan > 0.01 && ok(GT, S2), imaTijelo = s.sire > 0.02, imaNoz = s.noz && ok(GO, SO), imaStap = s.stap && ok(GStap, SStap);

    /* 1. položaj svakog zrna, jednom */
    uzmi(RZ); gl.bindVertexArray(vRacun); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, bZrna); gl.enable(gl.RASTERIZER_DISCARD);
    gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, s.broj); gl.endTransformFeedback(); gl.disable(gl.RASTERIZER_DISCARD); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);

    /* 2. sjena iz pravca svjetla */
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fSj); gl.viewport(0, 0, VS, VS); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    uzmi(SZ); crtaj(SZ, zrnoSj, 0, s.broj);
    if (s.losos || imaTijelo) { uzmi(S1); if (s.losos) crtaj(S1, slab, 2); if (imaTijelo) crtaj(S1, tijelo, 1); }
    if (imaNori) { uzmi(S2); listovi(S2, 0); if (imaPodlogu) listovi(S2, 1); if (imaPunjenje) crtaj(S2, sipka, 4, 40); if (imaTanjir) crtaj(S2, tanjir, 5); }
    if (imaNoz) { uzmi(SO); crtaj(SO, noz, 7); }
    if (imaStap) { uzmi(SStap); crtaj(SStap, stapic, 9, 2); }
    gl.disable(gl.POLYGON_OFFSET_FILL);

    /* 3. slika: prvo ono što je najbliže, da se zaklonjeno ne boji uzalud */
    gl.bindFramebuffer(gl.FRAMEBUFFER, proba ? fProba : null); gl.viewport(0, 0, proba ? 8 : platno.width, proba ? 8 : platno.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tSj);
    if (imaNoz) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tPis); gl.activeTexture(gl.TEXTURE0); uzmi(GO); gl.uniform1i(GO.u.uPis, 1); crtaj(GO, noz, 7); }
    if (imaStap) { uzmi(GStap); crtaj(GStap, stapic, 9, 2); }
    if (s.losos || imaPunjenje) { uzmi(GL); if (s.losos) crtaj(GL, slab, 2); if (imaPunjenje) crtaj(GL, sipka, 4, 10); }
    if (imaPunjenje) { uzmi(GV); crtaj(GV, sipka, 4, 30, 10); }
    uzmi(GZ); crtaj(GZ, s.broj < NZ ? zrnoFino : zrno, 0, s.broj);
    if (imaTijelo || imaPodlogu) { uzmi(GR); if (imaTijelo) crtaj(GR, tijelo, 1); if (imaPodlogu) listovi(GR, 1); }
    if (imaNori) { uzmi(GN); listovi(GN, 0); }
    if (imaTanjir) { uzmi(GT); crtaj(GT, tanjir, 5); }
    /* sjena na papiru zadnja: boji samo ono što predmeti nisu pokrili */
    gl.depthFunc(gl.LEQUAL); uzmi(GP); crtaj(GP, papir, 6); gl.bindVertexArray(null);
  }

  /* ---------- sunce, naslov i natpisi ---------- */
  function rasporedi(s) {
    const { v, usko, traka: c } = s, tu = uvod - 1.87, udarac = (t) => (t > 0 ? Math.exp(-6.5 * t) * Math.sin(17 * t) : 0); /* tu: vrijeme od pada lososa */
    const slova = ime.slova || (ime.slova = [...ime.querySelectorAll('b')].map((n) => ({ n, z: '' })));
    if (ime.mjera !== W + 'x' + SH) { /* mjesta slova u miru, mjere se samo kad se promijeni ekran */
      if (!ime.mjera) { const css = ime.getAnimations({ subtree: true }); ime.sama = !css.length || css.some((a) => a.currentTime > 500); if (!ime.sama) css.forEach((a) => a.cancel()); }
      ime.mjera = W + 'x' + SH; ime.style.setProperty('--sir', W + 'px'); ime.em = parseFloat(getComputedStyle(ime).fontSize);
      for (const l of slova) { l.x = ime.offsetLeft + l.n.offsetLeft + l.n.offsetWidth / 2; l.y = ime.offsetTop + l.n.offsetTop + l.n.offsetHeight / 2; }
      ime.dva = slova[4].y > slova[3].y + ime.em * 0.3; /* naslov u dva reda */
    }
    const dva = ime.dva, m0 = dva ? Math.min(W * 1.47, SH * 0.7) : usko ? Math.min(W * 1.2, SH * 0.66) : Math.min(SH * 0.92, W * 0.56), cx = W * (dva ? 0.62 : usko ? 0.52 : 0.53), cy = SH * (dva ? 0.465 : usko ? 0.45 : 0.5), sve = Math.hypot(W, SH) * 2.7;
    let sw = m0, sx = cx - pogX * 14, sy = cy - pogY * 10, so = 0;
    if (c) { /* sunce prekrije ekran, pa se spusti tačno na mjesto sunca iza trake */
      const kr = dio(v, 3.4, 4.15);
      sw = v < 2 ? Math.exp(lin(Math.log(m0), Math.log(sve), dio(v, 0.3, 0.95))) : Math.exp(lin(Math.log(sve), Math.log(c.sw), kr));
      sx = lin(sx, c.sx, kr); if (v >= 2) sy = lin(sy, c.sy - scena.getBoundingClientRect().top, kr); so = v * 22 * (1 - kr);
    }
    sunce.style.transform = `translate3d(${sx}px,${sy + (1 - mek(ogr(uvodSunca / 1.1))) * SH * 0.7}px,0) scale(${sw / 900 * (1 + 0.03 * udarac(tu))}) rotate(${so}deg)`;
    vrh.classList.toggle('na-suncu', s.crv > 0.6); vrh.classList.toggle('nad-scenom', v < KRAJ + 0.3);
    /* slova su dio istog vihora: ubaci ih spolja jedno po jedno, losos ih pri padu odgurne od sebe, a na skrol odlete sa zrnima */
    const tl = ime.sama ? 9 : Math.max(uvod, uvodSunca - 0.9), odlet = ogr((v - 0.05) / 0.5) ** 2, van = Math.hypot(W, SH) * 0.8;
    slova.forEach((l, i) => {
      const u = (tl - 0.16 - i * 0.1) * 8, ul = u > 0 ? Math.exp(-u) * (Math.cos(u) + Math.sin(u)) : 1;
      const dx = l.x - s.ex, dy = l.y - s.ey, r = Math.hypot(dx, dy) || 1, b = udarac(tu - r / (W * 3 + 900));
      const f = odlet * 0.5 - ul * 0.55, k = 1 + (van * (ul + odlet) + ime.em * 0.12 * b) / r, co = Math.cos(f) * k, si = Math.sin(f) * k;
      const z = `translate3d(${(dx * co - dy * si - dx).toFixed(1)}px,${(dx * si + dy * co - dy).toFixed(1)}px,0) rotate(${(f / St + Math.sign(dx) * b * 4).toFixed(2)}deg)`;
      if (z !== l.z) l.n.style.transform = l.z = z;
    });
    ime.style.visibility = odlet < 1 ? '' : 'hidden'; dno.style.setProperty('--iz', ogr(v / 0.28).toFixed(3)); dno.inert = v > 0.3; more.style.opacity = (0.42 - 0.32 * s.crv).toFixed(3);
    for (const [n, o, d] of rijeci) n.classList.toggle('na', v > o && v < d);
  }

  /* prvi crtež svakog programa zna zastati, pa se odradi unaprijed, jedan prizor po sličici.
     Nigiri ide prvi i scena odmah kreće, a ostali dijelovi se spremaju dok se on gleda, redom kojim se vide.
     PROBE: prizor na kojem se dio isproba. DOKLE: dokle priča smije dok se taj dio sprema */
  const PROBE = [0, 1.4, 2.6, 3.3, 3.9], DOKLE = [0.6, 0.6, 2.05, 3, 3.4], SVI = PROBE.length;
  function pripremi() {
    if (++kadrova < 3 || (stupanj && uvod < 2.2 && qc < 0.05)) return; /* dok nigiri ulijeće ne radi se ništa drugo, osim ako neko već skrola */
    if (!prevodi(stupanj)) return;
    if (!ograda) {
      const u = uvod; uvod = 9; nacrtaj(racunaj(PROBE[stupanj]), true); uvod = u;
      cekanje = 0; ograda = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); return;
    }
    if (gl.clientWaitSync(ograda, 0, 0) === gl.TIMEOUT_EXPIRED && ++cekanje < 120) return;
    gl.deleteSync(ograda); ograda = null; sve = Math.round(performance.now() - pocetak);
    if (!stupanj) { spremno = true; trajalo = sve; }
    if (++stupanj === SVI) dizao[0] = dizao[1] = 0; /* dok se spremalo, zastoji su možda oborili oštrinu */
  }

  function kadar(dt) {
    vrijeme += dt; uvodSunca += dt; if (spremno) uvod += dt;
    /* povlačenje i udar su opruge */
    if (!hvatanje) { vOkret += (-okret * 14 - vOkret * 3.2) * dt; okret += vOkret * dt; }
    vUdar += (-udar * 60 - vUdar * 9.5) * dt; udar = Math.max(0, udar + vUdar * dt); if (udar === 0 && vUdar < 0) vUdar *= -0.25;
    const m = Math.min(1, dt * 9); misX += (misCx - misX) * m; misY += (misCy - misY) * m; misJ += ((misCx < 9 ? 1 : 0) - misJ) * Math.min(1, dt * 5);
    pogX += (pogCx - pogX) * Math.min(1, dt * 4); pogY += (pogCy - pogY) * Math.min(1, dt * 4);
    const s = racunaj(q); zadnjiPpu = s.ppu; pomak = [s.ex, s.ey];
    if (spremno) nacrtaj(s); rasporedi(s); return s.e;
  }

  /* skrol > mjesto u priči: [mjesto, koliko skrola do njega]. Nož i štapići dobijaju više skrola, jer se tu najviše dešava */
  const TEMPO = [[0, 0], [3.04, 3.04], [3.76, 4.35], [KRAJ, 5.1]], SVE = TEMPO[TEMPO.length - 1][1];
  const poTabeli = (x, a, b) => { let i = 1; while (i < TEMPO.length - 1 && x > TEMPO[i][a]) i++; const A = TEMPO[i - 1], B = TEMPO[i]; return lin(A[b], B[b], (x - A[a]) / (B[a] - A[a])); };
  const DUG = () => hero.offsetHeight / SH - 1; /* ekrana skrola za cijelu priču */
  const mjesto = () => { const y = Math.max(0, -hero.getBoundingClientRect().top / SH), n = DUG(); return y <= n ? poTabeli(y / n * SVE, 1, 0) : KRAJ + (y - n); };
  const skrolZa = (x) => (x <= KRAJ ? poTabeli(x, 0, 1) / SVE * DUG() : DUG() + x - KRAJ) * SH;
  function sleti(da) { if (sletio === da) return; sletio = da; platno.classList.toggle('sletio', da); slijetanje = zadnje; if (T) T.pokazi(da); }
  /* poslije slijetanja scena miruje i ne troši ništa dok se neko ne vrati gore */
  const gotovo = (sad) => stupanj === SVI && sletio && qc > KRAJ + LET - 0.01 && sad - slijetanje > 400;

  function petlja(sad) {
    const dt = ogr((sad - zadnje) / 1000 || 0.016, 0, 0.05); zadnje = sad; qc = mjesto();
    if (stupanj < SVI && qc > DOKLE[stupanj] && qc < KRAJ) qc = DOKLE[stupanj]; /* ko odmah krene dolje, sačeka tu dok sljedeći dio ne stigne */
    if (gotovo(sad)) { q = qc; radi = false; return; }
    if (nova) { nova = false; mjere(); }
    if (stupanj < SVI) { try { pripremi(); } catch (e) { console.error(e); sleti(true); radi = true; return bezScene(); } }
    q += (qc - q) * (1 - Math.exp(-dt * (qc > KRAJ ? 16 : 8.5))); if (!(Math.abs(qc - q) >= 0.0008)) q = qc; /* ovako se i NaN popravi */
    const e = kadar(dt); sleti(T ? !spremno || (stupanj < SVI && qc >= KRAJ) || e >= 0.999 : q > KRAJ + LET - 0.01); /* dok 3D nije spreman, na traci stoji fotografija */
    if (document.hidden) { radi = false; return; }
    if (stupanj === SVI || (spremno && (uvod < 2.2 || q > 0.12))) prilagodi(dt); /* dok se ostatak sprema, mirni kadar se ne mjeri: zastoji nisu do piksela */
    zakazan = requestAnimationFrame(petlja);
  }
  /* slabiji uređaj dobija nešto manje piksela, isti prizor. Mirni kadar i priča imaju svaki svoju gustoću,
     a nova veličina platna se postavlja tek prije sljedećeg crtanja, pa nema treptaja */
  function prilagodi(dt) {
    const f = q < 0.12 && uvod > 2.3 ? 0 : 1; prosjek += (dt - prosjek) * 0.12;
    if (f !== faza) { faza = f; if (ceka < 1e6) { ceka = 22; prije = 0; } nova = gust[0] !== gust[1]; return; }
    if (ceka > 0) { ceka--; return; }
    if (proba) { proba = false; ceka = 1e9; if (prosjek > 0.036) { gust[0] = gust[1] = 0.55; nova = true; } return; } /* ipak je do piksela: ostani na sitnijem */
    if (prosjek <= 0.0212) { /* ide glatko: ako je oštrina ranije spuštena, vraćaj je korak po korak dok uređaj može */
      prije = 0; if (gust[f] < 1 && prosjek < 0.0182 && dizao[f] < 2 && ++dobrih > 100) { dobrih = 0; dizao[f] = 1; zadnja = gust[f]; gust[f] = Math.min(1, zadnja * 1.18); nova = true; ceka = 22; }
      return;
    }
    dobrih = 0; if (dizao[f] === 1) { dizao[f] = 2; gust[f] = Math.min(gust[f], zadnja); nova = true; ceka = 22; return; } /* previše: nazad na zadnju dobru i tu ostani */
    const na30 = Math.abs(prosjek - 0.0333) < 0.0015;
    if (gust[f] > 0.55) { if (na30 && !prije) prije = gust[f]; gust[f] = Math.max(0.55, gust[f] * ogr(Math.sqrt(0.0165 / prosjek), 0.72, 0.93)); nova = true; ceka = 22; }
    else if (na30 && prije) { gust[0] = gust[1] = prije; nova = proba = true; ceka = 45; } /* i s najmanje piksela tačno 30: ekran je vjerovatno ograničen, probaj punu oštrinu */
  }
  const kreni = () => { if (radi) return; radi = true; zadnje = performance.now(); cancelAnimationFrame(zakazan); zakazan = requestAnimationFrame(petlja); };

  /* ---------- ruke ---------- */
  scena.addEventListener('pointermove', (e) => {
    if (hvatanje) { const dx = (e.clientX - hvatanje.x) / Math.max(320, W * 0.5); if (Math.abs(e.clientX - hvatanje.x0) > 8) hvatanje.vukao = true; okret += dx; vOkret = dx / 0.016 * 0.35; hvatanje.x = e.clientX; }
    if (e.pointerType !== 'mouse') return;
    const x = (e.clientX - pomak[0]) / zadnjiPpu, y = (pomak[1] - e.clientY) / zadnjiPpu; if (misCx > 8) { misX = x; misY = y; }
    misCx = x; misCy = y; pogCx = e.clientX / W - 0.5; pogCy = e.clientY / SH - 0.5;
  });
  scena.addEventListener('pointerleave', () => { misCx = misCy = 9; pogCx = pogCy = 0; });
  scena.addEventListener('pointerdown', (e) => { if (!e.button) hvatanje = { x: e.clientX, x0: e.clientX, y0: e.clientY, vukao: false }; });
  addEventListener('pointerup', (e) => { if (!hvatanje) return; const h = hvatanje; hvatanje = null; if (!h.vukao && Math.abs(e.clientY - h.y0) < 8) vUdar = 13; });
  addEventListener('pointercancel', () => { hvatanje = null; });

  /* "Složi roll": sam odvrti priču do trake, a svaki dodir, točkić ili tipka ga prekida */
  const slozi = $('#slozi');
  if (slozi) slozi.onclick = () => {
    const od = scrollY, cilj = Math.max($('#ponuda').getBoundingClientRect().top + od - vrh.offsetHeight, skrolZa(KRAJ + LET + 0.02)), dogadjaji = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    let ide = true, t0 = performance.now(), prosli = t0; const prekini = () => { ide = false; dogadjaji.forEach((d) => removeEventListener(d, prekini)); };
    dogadjaji.forEach((d) => addEventListener(d, prekini, { passive: true }));
    const korak = (t) => {
      if (!ide || hero.classList.contains('bez-3d')) return prekini();
      if (stupanj < SVI && scrollY >= skrolZa(DOKLE[stupanj] - 0.05)) t0 += t - prosli; /* sačekaj ako sljedeći dio još nije spreman */
      prosli = t; const p = ogr((t - t0) / 13000); scrollTo({ top: od + (cilj - od) * lin(p, mek(p), 0.45), behavior: 'instant' }); if (p < 1) requestAnimationFrame(korak); else prekini();
    };
    requestAnimationFrame(korak);
  };

  platno.addEventListener('webglcontextlost', () => { cancelAnimationFrame(zakazan); radi = true; sleti(true); bezScene(); });
  addEventListener('scroll', () => { if (!radi) { qc = mjesto(); if (!gotovo(performance.now())) kreni(); } }, { passive: true });
  addEventListener('resize', () => { if (hero.classList.contains('bez-3d')) return; mjere(); kreni(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !hero.classList.contains('bez-3d')) { radi = false; kreni(); } });
  mjere(); q = qc = mjesto(); if (q > 0.05) uvod = uvodSunca = 9;
  kreni();

  /* za provjere iz alata */
  window.KIMONO = Object.assign(window.KIMONO || {}, { hero: {
    KRAJ, skrol: skrolZa, skoci(x, t = 9) { q = qc = x; uvod = uvodSunca = t; kadar(0); }, stani() { radi = true; }, gustoca(x) { gust[0] = gust[1] = x; ceka = 1e9; mjere(); },
    stanje: () => ({ q, sletio, spremno: stupanj === SVI, dio: stupanj, trajalo, sve, gust: gust.map((x) => +x.toFixed(2)) }),
  } });
})();
