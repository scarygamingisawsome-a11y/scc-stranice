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
  /* kad se iznad ekrana promijeni visina, skrol nadoknađujemo sami; pregledač to ne smije uraditi još jednom */
  const bezSidra = (posao) => { const k = document.documentElement; k.style.overflowAnchor = 'none'; posao(); requestAnimationFrame(() => requestAnimationFrame(() => { k.style.overflowAnchor = ''; })); };
  /* bez 3D-a ostaju naslov, sunce i fotografija istog jela */
  const bezScene = () => bezSidra(() => {
    const p = $('#ponuda'), y = p.getBoundingClientRect().top, d = $('.hero-dno');
    hero.classList.add('bez-3d'); hero.classList.remove('pocetni'); platno.classList.add('sletio'); sunce.style.transform = '';
    /* zaglavlje, naslov, dugmad i natpisi iz stanja scene nazad u obično */
    $('.vrh').classList.remove('na-suncu', 'nad-scenom'); $('.hero-ime').style.visibility = $('.hero-more').style.opacity = ''; d.style.removeProperty('--iz'); d.inert = false;
    document.querySelectorAll('.hero-korak .na').forEach((n) => n.classList.remove('na'));
    /* hero se skrati sa 620 na 100 svh: ko je na traci ili ispod nje ostaje gdje je bio, ko je u priči vraća se na početak */
    scrollBy({ top: y < innerHeight / 2 ? p.getBoundingClientRect().top - y : -scrollY, behavior: 'instant' });
  });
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
  /* listići mesa u ribi: isti raspored koriste oblik odreska i njegova tekstura. Cio broj = masna linija, između je ispupčeno meso */
  const SLOJEVI = `float slojevi(vec2 p){return p.x*2.25+p.y*1.05+.38*p.y*p.y+.26*sin(p.x*1.5+p.y*1.9+.6)+.11*sin(p.y*4.7-p.x*1.4)+.045*sin(p.y*10.5+p.x*4.3);}
float ispup(float f){f=abs(fract(f)-.5)*2.;return 1.-f*f*f*f;}`;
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
uniform float uK,uYof,uT,uVih,uPad,uSpusti,uDrap,uZatv,uPunj,uOkret,uUdar,uSire,uPapirZ,uLr,uList,uKont,uRast;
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
${SLOJEVI}
vec3 gK; /* mjesto na površini odreska: dužina, širina preko ruba, blizina ruba */
vec3 losos(float u,float f){
  float c=cos(f),s=sin(f),a=abs(u);
  float w=.95*pow(max(0.,1.-pow(a,4.4)),.42)*(1.-.07*u)*(1.+.020*sin(u*6.3+1.+c)+.012*sin(u*15.+c*2.4)); /* rezan rub nije ravna linija */
  float t=.185*pow(max(0.,1.-pow(a,9.)),.5)*(1.+.10*sin(u*4.1+2.));
  float cc=sign(c)*pow(abs(c),.74), ss=sign(s)*pow(abs(s),.64);
  vec3 p=vec3(u*2.10+.24*cc*w,ss*t*(1.-.26*cc*cc),cc*w); /* kosi rez */
  gK=vec3(p.x,p.z+sign(c)*.15*(1.-abs(ss)),max(1.-abs(ss),smoothstep(.90,1.,a)));
  p.y+=.026*(ispup(slojevi(gK.xy))-.5)*max(s,0.);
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
    float R=3.2+iA.x*6.; wA=vec3(cos(g)*R*1.25,(iA.z-.5)*8.5+.25*sin(uT*.7+S.x*30.),sin(g)*R*.75-1.5);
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
  /* sve ispod ide u okviru lista norija (y = strana na kojoj leži riža): vihor se podigne iznad lista,
     pa zrno slijeće odozgo i ne može proći kroz njega */
  vec4 uMBi=vec4(-uMBq.xyz,uMBq.w); vec3 la=rot(uMBi,a-uMBp), lb=uKp[k]+rot(qk,pB);
  vec3 lp=mix(la,lb,t2); float iznad=uList*(1.-smoothstep(3.6,6.2,abs(lp.z)))*(1.-smoothstep(5.8,8.4,abs(lp.x)));
  la.y=mix(la.y,.95+.40*abs(la.y),max(iznad,t2)); lp.y=mix(la.y,lb.y,t2*t2)+sin(t2*3.1416)*.9*(1.-t2);
  /* dok se list odmotava, zrno koje mu priđe s bilo koje strane se smanji i nestane prije dodira */
  float hl=lp.y,sl=lp.z; if(uK>.004){vec2 d=vec2(lp.z,1./uK-uYof-lp.y);hl=1./uK-length(d);sl=atan(d.x,d.y)/uK;}
  float nadom=(1.-smoothstep(3.2,3.7,abs(sl)))*(1.-smoothstep(5.5,6.,abs(lp.x)))*(1.-t2)*step(.02,uList);
  float dodir=1.-nadom*(1.-smoothstep(.16,.42,abs(hl)));
  P=uMBp+rot(uMBq,lp);
  vec4 q=mixq(mixq(qA,qV,t1),qB,t2);
  float raz=mix(mix(vA,1.,t1),1.,t2)*dodir;
  /* miš podiže zrna, dodir ih razbaca */
  vec2 dm=P.xy-uMis.xy; float f=exp(-dot(dm,dm)*1.9)*uMis.z*(1.-slob*.6)*(1.-t2*.55)*(1.-uZatv);
  P.xy+=normalize(dm+.0001)*f*(.10+.38*S.x*S.x); P.z+=f*(.12+1.5*S.y*S.y);
  vec3 od=normalize(P-mix(uMAp,uMBp,t2)+.001);
  if(t2>.01){ /* s lista leti samo uvis, a iz zatvorene rolne samo kroz presjek */
    vec3 ol=rot(uMBi,od); ol.y=abs(ol.y)+.5; ol=mix(ol,rot(qk,vec3(sign(iB.y),0.,0.)),uZatv); od=normalize(mix(od,rot(uMBq,ol),t2));
  }
  P+=od*uUdar*(.7+2.6*S.x)*(1.-slob*.5);
  if(uList>.99&&uK<.01){vec3 l=rot(uMBi,P-uMBp);l.y=max(l.y,.34);P=uMBp+rot(uMBq,l);} q=mixq(q,qV,clamp(uUdar*.8+f*.35,0.,.9));
  oP=vec4(P,raz*(.88+.26*S.y)*mix(.83,1.,max(t1,slob))); oQ=q; oS=vec2(max(max(t1*(1.-t2),slob),min(1.,uUdar+f))-2.*slob*(1.-t1)*(1.-t2),S.x);
  gl_Position=vec4(0.,0.,0.,1.); gl_PointSize=1.;
}
#else
void main(){
  vec3 P=vec3(0.,0.,-90.),N=vec3(0.,1.,0.); vAo=1.; vU=vec3(0.); vS=vec2(0.); vM=0;
#ifdef ZRNO
  vec3 ob=vec3(.90+.22*fract(zS.y*37.),.90+.20*fract(zS.y*53.),.90+.20*fract(zS.y*71.));
  /* uz pet oblika svako zrno je još malo svoje: savijeno i na jednom kraju uže */
  vec3 pz=aP,nz=aN; float sv=(fract(zS.y*29.)-.5)*1.5,uz=(fract(zS.y*43.)-.5)*1.7;
  pz.y+=sv*pz.x*pz.x; pz.z*=1.+uz*pz.x; nz.x-=2.*sv*pz.x*nz.y+uz*aP.z*nz.z;
  P=zP.xyz+rot(zQ,pz*ob*zP.w); N=normalize(rot(zQ,nz/ob)); float sl=zS.x<0.?1.:zS.x;
  /* zS.y je i dubina zrna u gomili: dublja zrna i njihove donje strane primaju manje svjetla neba */
  float zak=gl(.42+.34*aN.y+2.8*aP.y+.56*(zS.y-.5)); vec3 la=rot(vec4(-uMAq.xyz,uMAq.w),P-uMAp), lb=rot(vec4(-uMBq.xyz,uMBq.w),P-uMBp);
  zak*=1.-uKont*.72*smoothstep(-.10,.60,la.y-.10*la.z*la.z); /* pod lososom */
  zak*=1.-.55*uPunj*(1.-uZatv)*exp(-pow(max(abs(lb.z+.02)-1.16,0.)*4.2,2.)); /* uz punjenje */
  vAo=mix(mix(.13,1.,zak),1.,sl); vU=aP; vS=vec2(zS.y,fract(zS.y*17.)); vM=int(clamp(sl,0.,1.)*255.);
#ifdef SJENA
  if(zS.x<-.2)P=vec3(0.,0.,-90.); /* slobodna zrna ne prljaju losos sjenama */
#endif
#endif
#ifdef V_TIJELO
  if(uVrsta==1){ P=uMAp+rot(uMAq,aP*uSire); N=rot(uMAq,aN); vU=aP; vAo=.55; vM=1; }
#endif
#ifdef V_LOSOS
  if(uVrsta==2){
    float e=.012; vec3 p=losos(aP.x,aP.y),mj=gK;
    vec3 du=losos(min(aP.x+e,.995),aP.y)-losos(max(aP.x-e,-.995),aP.y), dv=losos(aP.x*.999,aP.y+e*3.)-losos(aP.x*.999,aP.y-e*3.);
    vec3 n=cross(du,dv); n=length(n)<1e-7?vec3(sign(aP.x),0.,0.):normalize(n);
    P=uMAp+rot(uMAq,rot(uSlabQ,p)+uSlab); N=rot(uMAq,rot(uSlabQ,n)); vU=mj; vM=2;
  }
#endif
#ifdef V_LIST
  if(uVrsta==3){ /* nori i podloga od riže: isti list koji se savija */
    int k=gl_InstanceID; float x=aP.y,h=aP.z; bool r=uSpusti>.5;
    if(r){ if(h<.01)h=-.02; else h*=gl(palo(x+uKp[k].x*step(uPunj,.5),.2)*2.4-1.4); x*=mix(1.07,1.,gl(uZatv*6.-5.)); }
    vec3 p;vec4 q; savij(aP.x*(r?.982:1.),x,h,p,q);
    P=uMBp+rot(uMBq,(uKp[k]+rot(uKq[k],p))*uRast); N=rot(uMBq,rot(uKq[k],rot(q,aN))); vU=vec3(aP.x,x+float(k)*1.08,h); vM=r?1:3; vAo=r?.74:1.;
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
  const vec2 K[8]=vec2[8](vec2(.24,.08),vec2(-.33,.36),vec2(.10,-.55),vec2(.42,.55),vec2(-.74,-.12),vec2(.66,-.45),vec2(-.22,.88),vec2(-.42,-.82));
  for(int i=0;i<8;i++)s+=texture(uSj,vec3(vL.xy+K[i]*r,z)); s*=.125;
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
#if defined(M_LOSOS) || defined(ZRNO)
uniform sampler2D uMes,uNag;
/* isto, ali je nagib već zapisan u teksturi, u mjeri površine m */
vec3 nagni(vec3 n,vec2 g,vec2 m){
  vec3 a=dFdx(vP),b=dFdy(vP),x=cross(b,n),y=cross(n,a); float d=dot(a,x);
  return normalize((abs(d)+1e-9)*n-sign(d)*(dot(g,dFdx(m))*x+dot(g,dFdy(m))*y));
}
#endif
/* soba u odsjaju: tamno dole, svijetlo gore, jedan prozor; m = koliko je prozor mek */
vec3 okolina(vec3 d,float m){
  vec3 c=mix(vec3(.10,.085,.075),vec3(.62,.66,.70),smoothstep(-.5,.9,d.y+.25*d.z));
  c=mix(c,mix(c,vec3(.85,.10,.05),.55),uCrv*smoothstep(.5,-.7,d.z)+.35*smoothstep(.2,-.9,d.z));
  float p=max(abs(dot(d,vec3(.8619,.5070,0.))-.06),abs(dot(d,vec3(-.5039,.8638,0.))-.62)*1.3);
#if defined(M_LOSOS) || defined(M_POVRCE)
  c+=vec3(3.6,3.4,3.1)*smoothstep(.24,.03,abs(d.z+.12))*smoothstep(.85,.15,abs(d.x-.05))*step(0.,d.y); /* duga meka lampa iza jela: vlažan sjaj po gornjoj strani */
#endif
#ifdef ZRNO
  c+=vec3(8.5,8.3,7.9)*(smoothstep(.935,.990,dot(d,vec3(-.42,.10,.902)))+.7*smoothstep(.950,.993,dot(d,vec3(.30,-.34,.891)))); /* mala lampa pored gledaoca: tačka sjaja na svakom mokrom zrnu */
#endif
  return c+vec3(5.2,4.9,4.4)*smoothstep(.27+m,.16-m,p)*step(0.,d.z+.4);
}
/* iz stvarne jačine svjetla u boju ekrana: jaka mjesta se stišaju i izblijede umjesto da se odsijeku, a boje ispod ostaju tačne */
vec3 ton(vec3 c){
  float x=min(c.r,min(c.g,c.b)); c-=x<.08?x-6.25*x*x:.04; float p=max(c.r,max(c.g,c.b)); if(p<.76)return c;
  float n=1.-.0576/(p-.52); return mix(vec3(n),c*(n/p),1./(.15*(p-n)+1.));
}
#ifdef M_NORI
uniform sampler2D uNor; /* ispečen list: boja i visina */
#endif
#ifdef M_TANJIR
uniform vec3 uKp[10],uTanj;
#endif
#ifdef PAPIR
uniform sampler2D uPs; /* zamućena sjena */
#endif
void main(){
#ifdef PAPIR
  vec2 kr=abs(vL.xy-.5); float s=(1.-texture(uPs,vL.xy).r)*(1.-smoothstep(.40,.49,max(kr.x,kr.y))); if(s<.004){o=vec4(0.);return;}
  float a=s*uPapir*.40; o=vec4(vec3(.12,.09,.055)*a,a);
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
  float nl=dot(n,uL),hrap=30.,omot=.35,spec=.3,odb=0.,dod=1.,mokro=0.,meko=0.,crno=0.,prod=.10,vis=0.;
  vec3 alb=vec3(.5),sss=vec3(0.),prolaz=vec3(0.),kljuc=vec3(1.27,1.17,1.03);
#ifdef ZRNO
  /* kuhano zrno: mliječna sredina, a gdje je tanko (ivice, krajevi) staklasto, pa se kroz njega vidi ono iza:
     u gomili toplina susjednih zrna, u letu boja pozadine. Površina je mokra i sitno neravna. */
  float uLetu=float(vM)/255., kraj=smoothstep(.07,.21,abs(vU.x));
  vec2 mj=vec2(vU.x,vU.z+vU.y*.75); vec4 te=texture(uMes,mj*1.6+vS*vec2(7.,13.)); float tek=te.b, fin=te.a;
  n=nagni(n,(te.rg-.5019608)*2.4,mj); nl=dot(n,uL); kljuc=vec3(1.17,1.13,1.05);
  float mlijeko=smoothstep(.20,.92,max(dot(n,v),0.)*(1.-.42*kraj)*(.66+.55*tek)+.22*vS.y);
  vec3 iza=mix(vec3(.78,.735,.660),mix(vec3(.66,.66,.55),vec3(.62,.20,.12),uCrv),uLetu*.5);
  alb=mix(iza,mix(vec3(.865,.843,.790),vec3(.915,.900,.862),vS.x),mlijeko)*(.86+.22*fin);
  omot=.62; sss=vec3(1.,.90,.72)*(1.+.6*kraj); prod=.17; spec=(.10+.20*vS.y)*(.4+1.2*fin); hrap=12.+12.*vS.y; odb=.10+.10*vS.y; meko=.40;
#endif
#ifdef M_RIZA
  vec3 z=zbijeno(vec2(vU.x+vU.z*.7,vU.y+vU.z*.9)*4.4);
  alb=mix(vec3(.860,.825,.750),vec3(.63,.525,.39),smoothstep(.06,.46,z.x)); n=reljef(n,.075*sqrt(max(0.,1.-z.x*1.5))); nl=dot(n,uL);
  omot=.55; sss=vec3(1.,.88,.68); prod=.16; spec=.22; hrap=26.; odb=.22; meko=.34;
#endif
#ifdef M_LOSOS
  /* meso je nacrtano jednom u teksturu (boja, vlažnost) i u drugu (nagib površine), pa se ovdje samo čita */
  vec2 mj=vM==2?vU.xy:vec2(vU.x*1.5+vU.z*.5,vU.y*.42+.1), ut=mj*vec2(.2083333,.4)+.5; vec4 te=texture(uMes,ut); alb=te.rgb*te.rgb;
  n=nagni(n,(texture(uNag,ut).rg-.5019608)*2.4,mj); nl=dot(n,uL);
  if(vM==2){ float tanko=clamp(vU.z,0.,1.); prolaz=vec3(1.,.27,.055)*tanko*(.03+.13*clamp(.55-nl,0.,1.)); }
  omot=.50; sss=vec3(1.,.34,.12); prod=.13; spec=.08+.20*te.a; hrap=9.+9.*te.a; mokro=.50*te.a*te.a; odb=.030+.050*te.a; meko=.30; crno=.20; kljuc*=1.06;
#endif
#ifdef M_NORI
  /* presovan list: vlakna su ispečena u teksturu, pa se izdaleka ne mreškaju */
  vec4 te=texture(uNor,vec2(vU.x/6.2832+.5,(vU.y+.6)/11.)); alb=te.rgb*te.rgb*.25; vis=.0062*te.a; float vl=te.a;
  spec=.16+.22*vl; hrap=20.; omot=.12; odb=.10; meko=.16; crno=.10; prolaz=vec3(.012,.026,.008)*clamp(-nl,0.,1.);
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
  alb=mix(vec3(.54,.011,.008),vec3(.74,.034,.018),smoothstep(.38,.52,vU.y))*(.62+.38*clamp(dot(n,v),0.,1.)); alb=mix(alb,vec3(.15,.003,.003),clamp(l,0.,1.)*.42);
  spec=.5; hrap=120.; mokro=1.8; omot=.20; odb=.15; crno=.42;
  for(int i=0;i<10;i++){ /* zaklon ispod svakog komada */
    vec3 d=vU+uTanj-uKp[i]; dod*=1.-.62*exp(-max(length(d.xz)-.90,0.)*3.4-max(-d.y-.62,0.)*2.2);
  }
  dod*=.72+.28*smoothstep(0.,.40,vU.y);
#endif
#if defined(M_LOSOS) || defined(M_POVRCE)
  if(vM>3)dod*=1.-.42*smoothstep(.62,1.05,max(abs(vU.y),abs(vU.z)));
#endif
#if defined(M_NORI) || defined(M_POVRCE)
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
  /* glavno svjetlo: gdje zalazi iza oblika, u materijal najdublje prodire crveno, pa je prelaz topao */
  vec3 om=omot*mix(vec3(1.),sss,.55), w=clamp((nl+om)/(1.+om),0.,1.); kljuc*=mix(w*w,w,.45)*s;
#ifdef M_NORI
  const float crv=.35;
#else
  const float crv=1.;
#endif
  vec3 amb=mix(vec3(.170,.142,.122),vec3(.335,.352,.372),n.y*.5+.5)+crv*vec3(.55,.10,.05)*(.20+.9*uCrv)*clamp(-n.z*.6+.55-.25*n.y,0.,1.)*.40;
  float puni=clamp(dot(n,vec3(-.52,-.02,.854))*1.15-.15,0.,1.);
#if !defined(ZRNO) && !defined(M_RIZA)
  amb+=vec3(.16,.155,.15)*puni*puni;
#endif
  float ao=vAo*dod;
#if defined(ZRNO) || defined(M_RIZA)
  /* riža: svjetlo ne staje na površini nego prolazi kroz zrno i usput gubi najviše plave. Zato su udubljenja topla,
     a tijelo zrna meko i bez oštre granice sjene; neravnine površine ga samo malo razbiju */
#ifdef ZRNO
  vec3 ng=normalize(mix(normalize(vN),n,.75));
#else
  vec3 ng=n;
#endif
  float wg=clamp((dot(ng,uL)*.8+dot(ng,vec3(-.35,.25,.90))*.45+.75)/1.9,0.,1.), D=(1.-ao)*1.42+(1.-wg)*.95+(1.-s)*.24;
  vec3 c=alb*(exp(-vec3(.35,.55,.84)*D)*vec3(1.01,.99,.96)+vec3(.30,.05,.02)*uCrv*clamp(.45-ng.z*.5-ng.y*.4,0.,1.)*ao);
#else
  vec3 c=alb*(kljuc*mix(vec3(1.),vec3(ao),.45)+amb*ao);
#endif
  float nv=clamp(dot(n,v),0.,1.), rub=pow(1.-nv,3.), sjaj=max(dot(n,normalize(uL+v)),0.);
#if !defined(ZRNO) && !defined(M_RIZA)
  c+=sss*alb*((.05+prod)*rub+prod*clamp(nl+.8,0.,1.)*(1.-s))*ao+prolaz;
#endif
  /* sjaj se raširi tamo gdje se površina na jednom pikselu previše savija, pa ne treperi */
  vec3 dn=fwidth(n); float va=min(dot(dn,dn)*.5,.25), h1=2./(2./hrap+va);
#if defined(M_LOSOS) || defined(M_POVRCE) || defined(M_TANJIR)
  float h4=2./(.5/hrap+va); c+=vec3(1.,.97,.9)*mokro*(h4/(hrap*4.))*pow(sjaj,h4)*s;
#endif
  c+=vec3(1.,.96,.88)*spec*1.35*(h1/hrap)*pow(sjaj,h1)*s*mix(1.,ao,.6);
#if defined(ZRNO) || defined(M_RIZA)
  c+=okolina(reflect(-v,n),meko)*odb*(.045+.30*rub*(1.-nv))*mix(.35,1.,ao)*mix(.70,1.,s);
#else
  c+=max(okolina(reflect(-v,n),meko)-crno,0.)*(odb*(.35+.65*rub)+.25*odb*rub)*mix(.50,1.,s)*ao;
#endif
#ifdef M_NOZ
  c+=celik*mix(.85,1.,s);
#endif
  o=vec4(pow(clamp(ton(c),0.,1.),vec3(1./2.2))+(h2(gl_FragCoord.xy)-.5)/255.,1.);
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
  /* crtanje preko cijele slike, bez geometrije */
  const PUNO = '#version 300 es\nout vec2 t;void main(){vec2 p=vec2(gl_VertexID<<1&2,gl_VertexID&2);t=p;gl_Position=vec4(p*2.-1.,0.,1.);}';
  const PN = program(1, PUNO, `#version 300 es
precision highp float; in vec2 t; out vec4 o;
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float sum(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
const mat2 KR=mat2(.8,.6,-.6,.8);
float fbm(vec2 p){float a=sum(p)*.52;p=KR*p*2.03+7.;a+=sum(p)*.30;p=KR*p*2.11+3.;return a+sum(p)*.18;}
void main(){ /* vlakna u dva pravca, tamnija i svjetlija mjesta, sitne rupice */
  vec2 p=vec2((t.x-.5)*6.2832,t.y*11.-.6); float a=fbm(p*4.5),b=fbm(p*1.3+20.),v1=sum(KR*p*vec2(26.,5.)+a*5.),v2=sum(p*vec2(6.,22.)+a*4.+11.),v3=sum(KR*KR*p*vec2(4.,34.)+b*6.),rup=smoothstep(.86,.95,sum(p*14.+3.));
  vec3 c=mix(vec3(.006,.014,.009),vec3(.034,.056,.022),clamp(a*.5+b*.4+v1*.3+v2*.3-.42,0.,1.))+vec3(.018,.028,.010)*smoothstep(.62,.95,max(v1,v2))*(.5+v3*.7);
  c=mix(c,vec3(.10,.14,.05),rup*.5); o=vec4(sqrt(c*4.),clamp(.32*v1+.32*v2+.20*v3+.25*a-.45*rup,0.,1.));
}`);
  /* riba: 0 = boja mesa i vlažnost, 1 = nagib. Riža: 2 = nagib, mliječnost i mrlje na jednom zrnu. Tri mala programa se spreme brže nego jedan veliki */
  const PF = [0, 1, 2].map((i) => program(0, PUNO, `#version 300 es
#define STA ${i}
precision highp float; precision highp int; in vec2 t; out vec4 o;
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float sum(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
const mat2 KR=mat2(.8,.6,-.6,.8);
float fbm(vec2 p){float a=sum(p)*.52;p=KR*p*2.03+7.;a+=sum(p)*.30;p=KR*p*2.11+3.;return a+sum(p)*.18;}
${SLOJEVI}
float faza(vec2 p){return slojevi(p)+.10*(fbm(p*3.1+11.)-.5)+.030*(sum(p*17.)-.5);}
/* vlakna idu od jedne masne linije do druge, u svakom listiću malo drugačije nagnuta */
float vlakna(vec2 p,float f){float id=floor(f),d=p.y-p.x*(.30+.22*(h2(vec2(id,2.))-.5))+.05*sum(p*6.);return .62*sum(vec2(f*1.7+id*5.,d*30.))+.38*sum(vec2(f*4.1+id*3.,d*67.));}
float linija(vec2 p,float f){float id=floor(f+.5),d=abs(f-id),w=mix(.040,.088,h2(vec2(id,3.7)))*(.55+.9*sum(p*vec2(1.6,2.3)+id*4.));return smoothstep(w*1.25,w*.15,d);}
float nit(vec2 p,float f){float g=f*2.+.55*(sum(p*2.3+31.)-.5)+.5,d=abs(g-floor(g+.5));return smoothstep(.085,.02,d)*smoothstep(.52,.78,sum(p*vec2(2.1,2.9)+floor(g+.5)*7.));}
float visina(vec2 p){float f=faza(p),v=vlakna(p,f),m=linija(p,f);
  return .026*ispup(f)+.0048*v*(1.-.7*m)-.0045*m+.034*fbm(p*2.2+3.)+.0060*sum(p*13.+70.)+.0011*sum(p*44.)+.0008*sum(KR*p*83.);}
/* zrno: uzdužne brazde, sitne kvrge od škroba i pokoja rupica */
float zrno(vec2 p){return .0115*fbm(p*11.)+.0016*sum(vec2(p.x*7.,p.y*44.)+2.*sum(p*9.))+.0014*sum(p*52.)+.0008*sum(KR*p*96.)-.0030*smoothstep(.74,.94,sum(p*25.+40.));}
void main(){
#if STA==2
  vec2 p=t/1.6; float a=zrno(p);
    float bl=smoothstep(.25,.75,fbm(p*9.+60.)), mr=.70*fbm(p*13.+5.)+.10*sum(vec2(p.x*9.,p.y*50.))+.20*sum(p*75.);
    o=vec4(vec2(dFdx(a)/dFdx(p.x),dFdy(a)/dFdy(p.y))/2.4+.5019608,bl,mr);
#else
  vec2 p=(t-.5)*vec2(4.8,2.5);
#if STA==1
  float a=visina(p); o=vec4(vec2(dFdx(a)/dFdx(p.x),dFdy(a)/dFdy(p.y))/2.4+.5019608,0.,1.);
#else
  float f=faza(p),v=vlakna(p,f),m=linija(p,f),b=fbm(p*1.7+8.),z=abs(fract(f)-.5)*2.,s=sum(p*57.),c=fbm(p*6.5+17.);
  vec3 k=mix(vec3(.640,.092,.026),vec3(.880,.225,.072),clamp(b*.80+v*.62+c*.45-.50,0.,1.));
  k=mix(k,vec3(.900,.330,.155),smoothstep(.45,1.,z)*.42); k*=.90+.16*s; /* uz masnu liniju je meso svjetlije */
  k=mix(k,vec3(.915,.470,.270),nit(p,f)*.45*(1.-m)); k=mix(k,mix(vec3(.900,.560,.370),vec3(.930,.690,.510),v),m*.86);
  o=vec4(sqrt(k),clamp(.30+.55*v+.35*c-.25*s-.15*m,0.,1.));
#endif
#endif
}`));
  const PS = program(0, PUNO, '#version 300 es\nprecision highp float;precision highp sampler2DShadow;uniform sampler2DShadow uSj;in vec2 t;out vec4 o;void main(){float s=0.;for(int i=0;i<9;i++)s+=texture(uSj,vec3(t+(vec2(i%3,i/3)-1.)*.0026,.9999));o=vec4(s/9.);}');
  const PM = program(0, PUNO, '#version 300 es\nprecision highp float;uniform sampler2D uPs;uniform vec2 uKor;in vec2 t;out vec4 o;void main(){float s=0.,z=0.;for(int i=-6;i<=6;i++){float w=exp(-float(i*i)/16.);s+=w*texture(uPs,t+float(i)*uKor).r;z+=w;}o=vec4(s/z);}');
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
  /* pet oblika kuhanog zrna. d = pola dužine, r = debljina, sp = spljoštenost, su = koliko se sužava, sv = savijenost, uv = uvijenost,
     kl = udubljenje gdje je bila klica, br = grbavost, zl = uzdužni žlijeb, rez = zrno odlomljeno na tom mjestu */
  const OBLICI = [
    { d: 0.206, r: 0.105, sp: 0.88, su: 0.10, sv: 0.018, uv: 0.006, kl: 0.42, br: 0.044, f: 0.4, zl: 0.16 },
    { d: 0.232, r: 0.095, sp: 0.92, su: -0.16, sv: 0.040, uv: 0.018, kl: 0.22, br: 0.050, f: 2.1, zl: 0.10 },
    { d: 0.182, r: 0.113, sp: 0.84, su: 0.17, sv: 0.010, uv: -0.014, kl: 0.50, br: 0.058, f: 3.7, zl: 0.20 },
    { d: 0.218, r: 0.101, sp: 0.86, su: 0.04, sv: -0.028, uv: 0.024, kl: 0.30, br: 0.064, f: 5.2, zl: 0.13 },
    { d: 0.208, r: 0.107, sp: 0.90, su: -0.06, sv: 0.018, uv: -0.010, kl: 0.18, br: 0.054, f: 1.3, zl: 0.17, rez: 0.46 },
  ];
  const oblikZrna = (o) => {
    const tacka = (a, b) => {
      const t = a * Math.PI, f = b * Math.PI * 2, c = Math.cos(f), s = Math.sin(f); let x = -Math.cos(t), r = Math.pow(Math.max(0, Math.sin(t)), 0.60);
      r *= (1 - o.su * x) * (1 + o.br * (Math.sin(3 * f + o.f + x * 2.2) * 0.6 + Math.sin(2 * f - o.f * 2 + x * 3.6)));
      r *= 1 - o.kl * Math.exp(-(((x + 0.80) / 0.24) ** 2)) * Math.max(0, Math.cos(f - 0.7)) ** 2;
      r *= 1 - o.zl * Math.max(0, Math.cos(f - o.f - x * 0.5)) ** 6;
      const y = c * r * o.r * o.sp, z = s * r * o.r; if (o.rez) x = Math.min(x, o.rez + y * 2.4 + z * 0.9 + (x - o.rez) * 0.42);
      return [x * o.d, y - o.sv * x * x, z + o.uv * x * x * x];
    };
    return (a, b) => {
      const e = 0.02, p = tacka(a, b), a0 = ogr(a, 0.05, 0.95), u = tacka(a0 + e, b), v = tacka(a0 - e, b), k = tacka(a0, b + e), m = tacka(a0, b - e), n = jedV(krst(k.map((c, i) => c - m[i]), u.map((c, i) => c - v[i])));
      const kraj = ogr(1 - Math.min(a, 1 - a) / 0.08); return [p, jedV(n.map((c, i) => c * (1 - kraj) + (i ? 0 : (a < 0.5 ? -1 : 1)) * kraj))];
    };
  };
  /* tri gustoće mreže za svaki oblik: izbliza, u priči i za sjenu; polovi su jedna tačka */
  const mrezaZrna = (o, U, V) => {
    const f = oblikZrna(o), P = [], N = [], I = [], dodaj = (a, b) => { const [p, n] = f(a, b); P.push(...p); N.push(...n); };
    dodaj(0, 0); for (let a = 1; a < U; a++) for (let b = 0; b < V; b++) dodaj(a / U, b / V); dodaj(1, 0); const z = P.length / 3 - 1, t = (a, b) => 1 + (a - 1) * V + (b % V);
    for (let b = 0; b < V; b++) { I.push(0, t(1, b), t(1, b + 1), z, t(U - 1, b + 1), t(U - 1, b)); for (let a = 1; a < U - 1; a++) I.push(t(a, b), t(a + 1, b), t(a, b + 1), t(a, b + 1), t(a + 1, b), t(a + 1, b + 1)); }
    return mreza(P, N, I);
  };
  const NO = OBLICI.length, zrno = OBLICI.map((o) => mrezaZrna(o, 7, 7)), zrnoFino = OBLICI.map((o) => mrezaZrna(o, 9, 9)), zrnoSj = OBLICI.map((o) => mrezaZrna(o, 4, 4));
  const TIJELO = [1.74, 0.62, 0.84], EX = 2.7;
  const naTijelu = (d) => { const l = Math.pow(d.reduce((a, c, i) => a + Math.pow(Math.abs(c / TIJELO[i]), EX), 0), -1 / EX), p = d.map((c) => c * l); return [p, jedV(p.map((c, i) => Math.sign(c) * Math.pow(Math.abs(c / TIJELO[i]), EX - 1) / TIJELO[i]))]; };
  const tijelo = mreza(...povrs(16, 24, (a, b) => { const t = a * Math.PI, f = b * Math.PI * 2, [p, n] = naTijelu([-Math.cos(t) + 1e-5, Math.sin(t) * Math.cos(f) + 1e-5, Math.sin(t) * Math.sin(f)]); return [p.map((c) => c * 0.93), n]; }));
  const slab = mreza(...povrs(96, 48, (a, b) => { const u = a * 2 - 1; return [[Math.sign(u) * (1 - Math.pow(1 - Math.abs(u), 1.6)) * 0.999, b * Math.PI * 2, 0], [0, 1, 0]]; }));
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
    povrs(3, 16, (a, b) => { const f = b * Math.PI * 2; return [[a * 2 - 1, ...se(f)], [0, Math.cos(f), Math.sin(f)]]; }, ...d);
    for (const k of [-1, 1]) povrs(2, 16, (a, b) => { const [y, z] = se(b * Math.PI * 2); return [[k * (1 + 0.03 * (1 - a * a)), y * a, z * a], [k, 0, 0]]; }, ...d);
    return mreza(...d);
  })();
  const tanjir = (() => { /* zaobljeni pravougaonik, profil od dna preko ruba do sredine */
    const X = 8.28, Z = 2.68, T = 88, R = 1.95;
    const prof = [[0.95, -0.42, -0.4, -0.9], [0.08, 0.36, 0.9, -0.3], [0, 0.46, 0.95, 0.3], [0.07, 0.53, 0.2, 0.98], [0.2, 0.51, -0.5, 0.85], [0.55, 0.26, -0.6, 0.8], [1.0, 0.05, -0.35, 0.94], [1.4, 0, 0, 1], [1.95, 0, 0, 1], [2.72, 0, 0, 1]]; /* zadnji red malo pređe sredinu, da se dno zatvori bez pukotine */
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
  const PO = mob ? 115 : 160, NZ = PO * 10, NIG = mob ? 640 : 800, SLOB = mob ? 40 : 75;
  let vRacun, bZrna, sjeme = 7; const sl = () => { sjeme = (sjeme * 16807) % 2147483647; return sjeme / 2147483647; }, sr = () => sl() - 0.5;
  (() => {
    const [A, Aq, B, Bq, Z] = Array.from({ length: 5 }, () => new Float32Array(NZ * 4));
    for (let i = 0; i < NZ; i++) {
      if (i < NIG) {
        const y = 1 - 2 * (i + 0.5) / NIG, r = Math.sqrt(1 - y * y), f = i * 2.399963, [p, n] = naTijelu([y + sr() * 0.05, r * Math.cos(f) + sr() * 0.05, r * Math.sin(f) + sr() * 0.05]), dub = sl(), d = 0.945 + dub * 0.115;
        A.set([p[0] * d, p[1] * d, p[2] * d, 1], i * 4); Aq.set(qOsi([sr(), sr(), sr()], n.map((c) => c + sr() * 0.30)), i * 4); Z[i * 4] = dub;
      } else if (i < NIG + SLOB) { A.set([sl(), sl(), sl(), 2], i * 4); /* slobodno zrno */ Aq.set(qOsi([sr(), sr(), sr()], [sr(), sl(), sr()]), i * 4); } else { A.set([sr() * 2.4, sr() * 0.6, sr() * 0.8, 0], i * 4); Aq.set([0, 0, 0, 1], i * 4); }
      Z.set([i < NIG ? Z[i * 4] : sl(), sl(), sl(), sl()], i * 4);
    }
    /* zrna iz nigirija završe rasuta po cijeloj rolni */
    const red = Array.from({ length: NZ }, (_, i) => i); for (let i = NZ - 1; i > 0; i--) { const j = Math.floor(sl() * (i + 1)); [red[i], red[j]] = [red[j], red[i]]; }
    const LICE = Math.round(PO * 0.33);
    for (let k = 0; k < 10; k++) for (let j = 0; j < PO; j++) {
      const i = red[k * PO + j]; let s, x, h, q;
      if (j < LICE * 2) { /* presjek komada, s obje strane */
        const z = j < LICE ? 1 : -1, m = j % LICE, r = Math.sqrt(lin(0.25, 0.7225, (m + 0.5) / LICE)); s = ((m * 2.399963 + k) % (Math.PI * 2)) - Math.PI; h = 1 - r; x = z * (0.505 + Z[i * 4] * 0.045);
        const f = r > 0.66 ? (sl() < 0.5 ? 1 : -1) * (Math.PI / 2 + sr() * 0.8) : sl() * 6.283; /* uz rub leže uzduž, da ne probiju nori */
        q = qOsi([sr() * 0.4, Math.cos(f), Math.sin(f)], [z, sr() * 0.4, sr() * 0.4]);
      } else {
        const m = j - LICE * 2, f = sl() * 6.283; s = (((m * 0.7548777 + k * 0.37) % 1) - 0.5) * 6.24; x = ((m * 0.5698403 + k * 0.11) % 1) - 0.5; h = 0.50 + Z[i * 4] * 0.08;
        if (m % 5 < 3) { s = ((m >> 1) % 2 ? 1 : -1) * (3.09 + sl() * 0.06); h = 0.09 + sl() * 0.41; } /* ivice lista */
        q = qOsi([Math.cos(f), sr() * 0.4, Math.sin(f)], [sr() * 0.4, 1, sr() * 0.4]);
      }
      B.set([s, x, h, k], i * 4); Bq.set(q, i * 4);
    }
    /* ulaz: podaci o zrnu; izlaz: gotov položaj, koji onda čitaju i sjena i slika */
    vRacun = gl.createVertexArray(); gl.bindVertexArray(vRacun);
    [A, Aq, B, Bq, Z].forEach((d, i) => { bafer(d); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 0, 0); });
    gl.bindVertexArray(null); bZrna = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bZrna); gl.bufferData(gl.ARRAY_BUFFER, NZ * 40, gl.DYNAMIC_COPY);
    /* oblici su izmiješani: svako peto zrno je isti oblik, pa svaki oblik čita svoj red kroz isti bafer */
    for (const g of [zrno, zrnoFino, zrnoSj]) g.forEach((m, j) => { gl.bindVertexArray(m.v); gl.bindBuffer(gl.ARRAY_BUFFER, bZrna); [[4, 0], [4, 16], [2, 32]].forEach(([n, o], i) => { gl.enableVertexAttribArray(2 + i); gl.vertexAttribPointer(2 + i, n, gl.FLOAT, false, 40 * NO, o + 40 * j); gl.vertexAttribDivisor(2 + i, 1); }); });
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
  const slicica = (w, h, f, mip) => {
    const t = gl.createTexture(), fb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, mip ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, f, w, h);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return { t, fb, w, h };
  };
  const MP = 128, sP = [slicica(MP, MP, gl.R8), slicica(MP, MP, gl.R8)]; let tNor = null;
  const preko = (P, c) => { gl.bindFramebuffer(gl.FRAMEBUFFER, c.fb); gl.viewport(0, 0, c.w, c.h); gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  /* list norija se nacrta jednom u teksturu, s umanjenim verzijama za daljinu */
  function ispeci() {
    tNor = slicica(mob ? 512 : 1024, mob ? 1024 : 2048, gl.RGBA8, true); gl.disable(gl.DEPTH_TEST); gl.useProgram(PN.p); preko(PN, tNor);
    gl.bindTexture(gl.TEXTURE_2D, tNor.t); gl.generateMipmap(gl.TEXTURE_2D); const a = gl.getExtension('EXT_texture_filter_anisotropic'); if (a) gl.texParameterf(gl.TEXTURE_2D, a.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  }
  let tMeso = null;
  function ispeciMeso() {
    const a = gl.getExtension('EXT_texture_filter_anisotropic'), w = mob ? 1024 : 2048; gl.disable(gl.DEPTH_TEST);
    tMeso = [[w, w / 2], [w, w / 2], [mob ? 256 : 512, mob ? 256 : 512]].map(([x, y], i) => {
      const c = slicica(x, y, gl.RGBA8, true); gl.useProgram(PF[i].p); preko(PF[i], c); gl.bindTexture(gl.TEXTURE_2D, c.t); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
      if (a) gl.texParameterf(gl.TEXTURE_2D, a.TEXTURE_MAX_ANISOTROPY_EXT, mob ? 2 : 4); return c.t;
    });
  }
  const L = jedV([-0.46, 0.70, 0.66]), Lx = jedV([L[2], 0, -L[0]]), Ly = krst(L, Lx);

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
  let faza = 1, stedi = false, red2 = 0, prosjek = 0.016, nova = false, ceka = 22, prije = 0, proba = false, zakazan = 0, dobrih = 0, zadnja = 1; const dizao = [0, 0]; /* 1 = oštrina upravo podignuta, 2 = više se ne diže */

  /* ---------- tri stanja ----------
     POCETAK: vrh stranice, scena živi i čeka skrol.
     PRICA: skrol vodi scenu, u oba smjera.
     ZAVRSENO: tanjir je na traci. Petlja je ugašena i ne pali je ni skrol, ni promjena ekrana, ni povratak iz drugog taba. Iznad trake stoji
     gotova slika početka, a hero se u prvom mirnom trenutku skrati na jedan ekran. Izlaz je samo na vrhu stranice, nazad u POCETAK. */
  let stanje = 'POCETAK', stigao = false, najnize = 0; /* stigao: skrol je bar jednom došao do kraja priče; najnize: najdalje mjesto otad */
  let pocetni = false, odlazak = false, vodi = false, cekaSlozi = false, prst = false, tajmer = 0, tajmerSlike = 0; /* odlazak: link upravo vodi s vrha dolje */
  let natrag = false, ogradaKadra = null, preskoceno = 0, crtanaGust = 1;
  const slika = document.createElement('canvas'); slika.className = 'hero-slika'; slika.setAttribute('aria-hidden', 'true'); slika.width = slika.height = 1; scena.append(slika);

  function mjere() {
    crtanaGust = gust[faza]; W = document.documentElement.clientWidth; H = platno.clientHeight || innerHeight; SH = scena.clientHeight || innerHeight || 1;
    LET = Math.min(0.86, 0.97 - vrh.offsetHeight / SH); /* na niskom ekranu sleti ranije: gotovo je čim traka dođe pod zaglavlje */
    const g = Math.min(devicePixelRatio || 1, mob ? 1.75 : 1.5, Math.sqrt((mob ? 1.15e6 : 2.5e6) / (W * H))) * gust[faza], s = Math.round(W * g), v = Math.round(H * g);
    if (platno.width !== s || platno.height !== v) { platno.width = s; platno.height = v; }
  }

  /* sve što prizor treba znati za mjesto v u priči */
  function racunaj(v) {
    const usko = W < 900, s = { v, usko };
    s.ulaz = 1 - dio(uvod, 0.15, 2.1); s.vih = Math.max(s.ulaz, dio(v, 0.16, 0.95)); s.pad = ogr((v - 1.2) / 0.85); s.punj = ogr((v - 2.08) / 0.62); s.zatv = dio(v, 2.72, 3.22);
    s.k = v < 1.7 ? kk(v, [[0.75, 1.7], [1.25, 0]]) : s.zatv; s.yof = s.k < 1 ? s.k * s.k : 1 / s.k; s.tan = dio(v, 3.42, 4.0);
    s.list = dio(v, 0.45, 0.9);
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
      komP.set([lin(x0, (kol - 2) * 2.13, t), lin(Math.max(lij, des) * 0.09, 0.56, t) + Math.sin(Math.PI * t) * (1.7 + 0.12 * i), lin(0, i % 2 ? 1.06 : -1.06, t)], i * 3);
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
      const n = mek(ogr((v - 3.77) / 0.32)), m = 1 - n, A = [4.5 * KW + uk / 2, 0, 0], B = [A[0] + 1.6, 4.6, -1.4], C = [5.2, 5.4, 1.6], E = [4.26, 0.56, 1.06];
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
    const u1 = { uK: s.k, uYof: s.yof, uT: vrijeme, uVih: s.vih, uPad: s.pad, uDrap: s.drap, uZatv: s.zatv, uPunj: s.punj, uOkret: v, uUdar: udar, uSire: s.sire, uLr: s.lr, uPapirZ: s.papirZ, uCrv: s.crv, uPapir: s.papir, uList: s.list, uRast: dio(v, 0.58, 0.88), uKont: s.losos ? s.drap : 0 };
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
    const zrna = (P, g) => g.forEach((m, j) => crtaj(P, m, 0, Math.ceil((s.broj - j) / NO)));
    const listovi = (P, r) => { gl.uniform1f(P.u.uSpusti, r); crtaj(P, r ? podloga : nori, 3, 10); };
    const ok = (...x) => x.every((P) => P.faza === 2); /* dio koji se još prevodi pojavi se čim stigne */
    const imaNori = v > 0.6 && ok(GN, S2, PN), imaPodlogu = s.pad > 0.02 && ok(S2), imaPunjenje = s.punj > 0.01 && ok(GV, S2), imaTanjir = s.tan > 0.01 && ok(GT, S2), imaTijelo = s.sire > 0.02, imaNoz = s.noz && ok(GO, SO), imaStap = s.stap && ok(GStap, SStap);

    /* 1. položaj svakog zrna, jednom */
    uzmi(RZ); gl.bindVertexArray(vRacun); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, bZrna); gl.enable(gl.RASTERIZER_DISCARD);
    gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, s.broj); gl.endTransformFeedback(); gl.disable(gl.RASTERIZER_DISCARD); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);

    if (imaNori && !tNor) ispeci();
    if (!tMeso) ispeciMeso();
    /* 2. sjena iz pravca svjetla; na slabijem uređaju svaku drugu sličicu, što se ne primijeti */
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS);
    if (proba || !(stedi || natrag) || (++red2 & 1)) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fSj); gl.viewport(0, 0, VS, VS); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    uzmi(SZ); zrna(SZ, zrnoSj);
    if (s.losos || imaTijelo) { uzmi(S1); if (s.losos) crtaj(S1, slab, 2); if (imaTijelo) crtaj(S1, tijelo, 1); }
    if (imaNori) { uzmi(S2); listovi(S2, 0); if (imaPodlogu) listovi(S2, 1); if (imaPunjenje) crtaj(S2, sipka, 4, 40); if (imaTanjir) crtaj(S2, tanjir, 5); }
    if (imaNoz) { uzmi(SO); crtaj(SO, noz, 7); }
    if (imaStap) { uzmi(SStap); crtaj(SStap, stapic, 9, 2); }
    gl.disable(gl.POLYGON_OFFSET_FILL);
    /* sjena na papiru: umanjena i zamućena jednom, pa cijeli ekran čita samo jednu tačku; što je papir dalje, to je mekša */
    gl.disable(gl.DEPTH_TEST); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tSj); gl.useProgram(PS.p); gl.uniform1i(PS.u.uSj, 0); preko(PS, sP[0]);
    gl.useProgram(PM.p); gl.uniform1i(PM.u.uPs, 0); const kor = ogr(-s.papirZ * 0.034 / (2 * s.lr) , 0.9 / MP, 1.6 / MP);
    gl.bindTexture(gl.TEXTURE_2D, sP[0].t); gl.uniform2f(PM.u.uKor, kor, 0); preko(PM, sP[1]); gl.bindTexture(gl.TEXTURE_2D, sP[1].t); gl.uniform2f(PM.u.uKor, 0, kor); preko(PM, sP[0]);
    gl.enable(gl.DEPTH_TEST);
    }

    /* 3. slika: prvo ono što je najbliže, da se zaklonjeno ne boji uzalud */
    gl.bindFramebuffer(gl.FRAMEBUFFER, proba ? fProba : null); gl.viewport(0, 0, proba ? 8 : platno.width, proba ? 8 : platno.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tSj);
    tMeso.forEach((x, i) => { gl.activeTexture(gl.TEXTURE2 + i); gl.bindTexture(gl.TEXTURE_2D, x); }); gl.activeTexture(gl.TEXTURE0);
    if (imaNoz) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tPis); gl.activeTexture(gl.TEXTURE0); uzmi(GO); gl.uniform1i(GO.u.uPis, 1); crtaj(GO, noz, 7); }
    if (imaStap) { uzmi(GStap); crtaj(GStap, stapic, 9, 2); }
    if (s.losos || imaPunjenje) { uzmi(GL); gl.uniform1i(GL.u.uMes, 2); gl.uniform1i(GL.u.uNag, 3); if (s.losos) crtaj(GL, slab, 2); if (imaPunjenje) crtaj(GL, sipka, 4, 10); }
    if (imaPunjenje) { uzmi(GV); crtaj(GV, sipka, 4, 30, 10); }
    uzmi(GZ); gl.uniform1i(GZ.u.uMes, 4); zrna(GZ, s.broj < NZ || s.ppu * platno.width / W > 150 ? zrnoFino : zrno);
    if (imaTijelo || imaPodlogu) { uzmi(GR); if (imaTijelo) crtaj(GR, tijelo, 1); if (imaPodlogu) listovi(GR, 1); }
    if (imaNori) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tNor.t); gl.activeTexture(gl.TEXTURE0); uzmi(GN); gl.uniform1i(GN.u.uNor, 1); listovi(GN, 0); }
    if (imaTanjir) { uzmi(GT); crtaj(GT, tanjir, 5); }
    /* sjena na papiru zadnja: boji samo ono što predmeti nisu pokrili */
    gl.depthFunc(gl.LEQUAL); gl.bindTexture(gl.TEXTURE_2D, sP[0].t); uzmi(GP); gl.uniform1i(GP.u.uPs, 0); crtaj(GP, papir, 6); gl.bindVertexArray(null);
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

  function petlja(sad) {
    qc = mjesto(); stanje = qc > 0 ? 'PRICA' : 'POCETAK';
    if (!stigao && ((stupanj === SVI && sletio) || qc > KRAJ + LET - 0.01)) stigao = true;
    if (stigao) { /* mirno slijetanje se odgleda do kraja (400 ms), a ko se okrene nazad odmah dobija početni prikaz */
      najnize = Math.max(najnize, scrollY); const nazad = najnize - scrollY > (sletio ? 2 : SH * 0.15);
      if (nazad || (sletio && sad - slijetanje > 400)) return okoncaj(nazad);
    }
    /* unazad kroz nedovršenu priču: ne gomilaj kadrove dok grafička ne završi prethodni */
    natrag = qc < q - 0.02;
    if (ogradaKadra) {
      if (natrag && preskoceno < 6 && gl.clientWaitSync(ogradaKadra, 0, 0) === gl.TIMEOUT_EXPIRED) { preskoceno++; zakazan = requestAnimationFrame(petlja); return; }
      gl.deleteSync(ogradaKadra); ogradaKadra = null; preskoceno = 0;
    }
    const dt = ogr((sad - zadnje) / 1000 || 0.016, 0, 0.05); zadnje = sad;
    if (stupanj < SVI && qc > DOKLE[stupanj] && qc < KRAJ) qc = DOKLE[stupanj]; /* ko odmah krene dolje, sačeka tu dok sljedeći dio ne stigne */
    if (nova && !(natrag && gust[faza] > crtanaGust)) { nova = false; mjere(); } /* veće platno sačeka da se skrol smiri */
    if (stupanj < SVI) { try { pripremi(); } catch (e) { return odustani(e); } }
    else if (q === 0 && qc === 0 && uvod > 2.4 && !imaSliku()) snimi();
    q += (qc - q) * (1 - Math.exp(-dt * (qc > KRAJ ? 16 : 8.5))); if (!(Math.abs(qc - q) >= 0.0008)) q = qc; /* ovako se i NaN popravi */
    const e = kadar(dt); if (natrag && spremno) { ogradaKadra = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); }
    sleti((stigao && sletio) || (T ? !spremno || (stupanj < SVI && qc >= KRAJ) || e >= 0.999 : q > KRAJ + LET - 0.01)); /* dok 3D nije spreman, na traci stoji fotografija */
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
    if (proba) { proba = false; ceka = 1e9; if (prosjek > 0.036) { gust[0] = gust[1] = 0.62; nova = true; } return; } /* ipak je do piksela: ostani na sitnijem */
    if (prosjek <= 0.0212) { /* ide glatko: ako je oštrina ranije spuštena, vraćaj je korak po korak dok uređaj može */
      prije = 0; if (gust[f] < 1 && prosjek < 0.0182 && dizao[f] < 2 && ++dobrih > 100) { dobrih = 0; dizao[f] = 1; zadnja = gust[f]; gust[f] = Math.min(1, zadnja * 1.18); nova = true; ceka = 22; }
      return;
    }
    dobrih = 0; if (!stedi) { stedi = true; ceka = 22; return; } /* prvo se uštedi na sjeni, oštrina se dira tek ako to nije dovoljno */
    if (dizao[f] === 1) { dizao[f] = 2; gust[f] = Math.min(gust[f], zadnja); nova = true; ceka = 22; return; } /* previše: nazad na zadnju dobru i tu ostani */
    const na30 = Math.abs(prosjek - 0.0333) < 0.0015;
    if (gust[f] > 0.62) { if (na30 && !prije) prije = gust[f]; gust[f] = Math.max(0.62, gust[f] * ogr(Math.sqrt(0.0165 / prosjek), 0.72, 0.93)); nova = true; ceka = 22; }
    else if (na30 && prije) { gust[0] = gust[1] = prije; nova = proba = true; ceka = 45; } /* i s najmanje piksela tačno 30: ekran je vjerovatno ograničen, probaj punu oštrinu */
  }
  const kreni = () => { if (radi || stanje === 'ZAVRSENO' || stanje === 'BEZ') return; radi = true; zadnje = performance.now(); cancelAnimationFrame(zakazan); zakazan = requestAnimationFrame(petlja); };

  const odustani = (e) => { if (e) console.error(e); cancelAnimationFrame(zakazan); cancelAnimationFrame(ulazak); clearTimeout(tajmer); clearTimeout(tajmerSlike); stanje = 'BEZ'; radi = true; sleti(true); bezScene(); };

  /* ---------- početni prikaz kao gotova slika ---------- */
  const mirno = () => { vrijeme = okret = vOkret = udar = vUdar = misJ = pogX = pogY = red2 = 0; misX = misY = 9; uvod = uvodSunca = 9; natrag = false; };
  function uMiru(posao) { /* nacrtaj početak u mirnoj pozi, pa vrati sve kako je bilo */
    const z = [vrijeme, okret, vOkret, udar, vUdar, misJ, pogX, pogY, red2, misX, misY, uvod, uvodSunca, natrag];
    mirno(); posao(racunaj(0)); [vrijeme, okret, vOkret, udar, vUdar, misJ, pogX, pogY, red2, misX, misY, uvod, uvodSunca, natrag] = z;
  }
  const mjeraSlike = () => W + 'x' + H + 'x' + SH, imaSliku = () => slika.mjera === mjeraSlike();
  function snimi() {
    if (!spremno) return; faza = 0; mjere(); uMiru((s) => nacrtaj(s));
    slika.width = platno.width; slika.height = platno.height; slika.style.width = W + 'px'; slika.style.height = H + 'px'; slika.getContext('2d').drawImage(platno, 0, 0); slika.mjera = mjeraSlike();
  }
  /* zaglavlje prati stvarni položaj heroja, a dugmad se ne vide dok je njihov rub samo ispod zaglavlja */
  let rub = 0; /* donji rub slike se omekša čim se odmakne od dna ekrana, da sjena nema oštar rez; u koracima od 8 px, samo u prvih 80 */
  function zaglavlje() {
    const b = hero.getBoundingClientRect().bottom, r = pocetni ? ogr(Math.ceil((SH - 1 - b) / 8) * 8, 0, 80) : 0;
    if (r !== rub) { rub = r; const m = r ? `linear-gradient(#000 ${SH - r}px,transparent ${SH}px)` : ''; slika.style.webkitMaskImage = m; slika.style.maskImage = m; }
    vrh.classList.remove('na-suncu'); vrh.classList.toggle('nad-scenom', b > SH * 0.7);
    if (pocetni) dno.style.setProperty('--iz', b > vrh.offsetHeight + 1 ? '0' : '1');
  }
  function prikaziPocetak() {
    if (!pocetni) {
      pocetni = true; platno.classList.add('sletio', 'odmah'); if (!imaSliku()) snimi();
      uMiru(rasporedi); hero.classList.add('pocetni');
    }
    zaglavlje();
  }

  /* ---------- visina heroja ---------- */
  /* direktno, ne kao promjenljiva: ona se nasljeđuje, pa bi telefon preračunao stil svakog elementa na stranici */
  const papirY = (y) => { document.body.style.backgroundPosition = y ? '0 ' + y + 'px' : ''; window.KIMONO = Object.assign(window.KIMONO || {}, { papirY: y }); };
  /* 620 na 100 svh, a sadržaj ispod ostaje na istom pikselu; kad je zadat cilj, skrol ide tamo */
  function skrati(cilj) {
    if (hero.classList.contains('skracen')) return;
    bezSidra(() => {
      const p = $('#ponuda'), prije = scrollY, d = devicePixelRatio || 1, visoko = hero.getBoundingClientRect().height;
      hero.style.setProperty('--visak', '0px'); hero.classList.add('skracen');
      const razlika = visoko - hero.getBoundingClientRect().height, cijela = Math.round(razlika * d) / d;
      hero.style.setProperty('--visak', (razlika - cijela).toFixed(4) + 'px'); papirY(-cijela);
      const top = cilj == null ? prije - cijela : cilj === 'traka' ? scrollY + p.getBoundingClientRect().top - vrh.offsetHeight : cilj;
      scrollTo({ top, behavior: 'instant' });
      if (cilj == null) { const pomak = prije - scrollY; hero.style.setProperty('--visak', (razlika - pomak).toFixed(4) + 'px'); papirY(-pomak); } /* pregledač zaokruži skrol, pa visina prati ono što je stvarno pomjereno */
    });
  }
  const produzi = () => bezSidra(() => { const y = scrollY; /* pročitano prije promjene, da ne traži novi raspored */ hero.classList.remove('skracen'); hero.style.removeProperty('--visak'); papirY(0); if (y) scrollTo({ top: 0, behavior: 'instant' }); });

  /* ---------- prelazi između stanja ---------- */
  function okoncaj(odmah) {
    cancelAnimationFrame(zakazan); stanje = 'ZAVRSENO'; radi = false; if (ogradaKadra) { gl.deleteSync(ogradaKadra); ogradaKadra = null; }
    natrag = false; sleti(true); najnize = Math.max(najnize, scrollY); if (odmah) prikaziPocetak();
    if (stupanj < SVI) { uvod = uvodSunca = 9; zakazan = requestAnimationFrame(spremi); }
    miruj();
  }
  /* ko je sišao prije nego što je scena spremna: ostatak se spremi u pozadini, bez crtanja priče */
  function spremi() {
    if (stanje !== 'ZAVRSENO' || stupanj === SVI) return;
    try { pripremi(); if (spremno && !imaSliku()) snimi(); } catch (e) { return odustani(e); }
    zakazan = requestAnimationFrame(spremi);
  }
  /* slika već stoji preko cijelog ekrana, pa se posao podijeli na tri kadra: visina, platno, prvi živi kadar. Na sporom telefonu bi odjednom bio predug */
  let ulazak = 0;
  function naPocetak() {
    if (ulazak) return;
    clearTimeout(tajmer); clearTimeout(tajmerSlike); vodi = false; prikaziPocetak(); produzi();
    ulazak = requestAnimationFrame(() => { faza = 0; nova = false; mjere(); ulazak = requestAnimationFrame(ozivi); });
  }
  function ozivi() {
    ulazak = 0; clearTimeout(tajmer); cancelAnimationFrame(zakazan); odlazak = stigao = false; najnize = 0;
    stanje = 'POCETAK'; q = qc = 0; mirno(); if (ceka < 1e6) ceka = Math.max(ceka, 22);
    sleti(!spremno); kadar(0); /* prvi živi kadar je isti kao slika, pa se zamijene bez treptaja */
    hero.classList.remove('pocetni'); platno.classList.remove('odmah'); pocetni = false; radi = false; kreni();
    if (cekaSlozi) { cekaSlozi = false; odvrti(); }
  }
  /* skrol je stao tek kad 150 ms nema pomaka, prst nije na ekranu i položaj je isti dva kadra zaredom */
  function miruj() {
    clearTimeout(tajmer); tajmer = setTimeout(() => {
      const y = scrollY; if (stanje !== 'ZAVRSENO' || prst) return;
      requestAnimationFrame(() => requestAnimationFrame(() => { if (stanje !== 'ZAVRSENO' || prst || odlazak) return; if (Math.abs(scrollY - y) > 0.5) miruj(); else smiri(); }));
    }, 150);
  }
  function smiri() {
    const b = hero.getBoundingClientRect().bottom, kratak = hero.classList.contains('skracen');
    if (!kratak && pocetni && b >= SH - 1) { scrollTo({ top: 0, behavior: 'instant' }); return naPocetak(); } /* slika već stoji preko cijelog ekrana: prelaz na vrh se ne vidi */
    if (!kratak && (pocetni || b <= vrh.offsetHeight + 1)) { prikaziPocetak(); skrati(); }
    if (hero.classList.contains('skracen') && b > SH / 2) { vodi = true; scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth' }); }
  }
  function naSkrolu() {
    if (ulazak) return; if (stanje !== 'ZAVRSENO') return kreni();
    const y = scrollY; najnize = Math.max(najnize, y); if (y > 1) odlazak = false;
    if (!pocetni && (najnize - y > 2 || hero.getBoundingClientRect().bottom <= vrh.offsetHeight + 1)) prikaziPocetak(); else zaglavlje();
    if (y <= 1 && !odlazak) naPocetak(); else miruj();
  }
  const prekiniVodjenje = () => { if (!vodi) return; vodi = cekaSlozi = false; scrollTo({ top: scrollY, behavior: 'instant' }); miruj(); };
  ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach((d) => addEventListener(d, prekiniVodjenje, { passive: true }));
  ['touchstart', 'touchend', 'touchcancel'].forEach((d) => addEventListener(d, (e) => { prst = e.touches.length > 0; if (!prst && stanje === 'ZAVRSENO') miruj(); }, { passive: true }));

  /* linkovi preskaču priču: hero se prvo skrati, pa pregledač ide pravo na odjeljak */
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href^="#"]'); if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || stanje === 'BEZ') return;
    const c = document.getElementById(a.hash.slice(1)), b = hero.getBoundingClientRect().bottom; if (!c || c === hero || b <= vrh.offsetHeight + 1) return;
    if (hero.classList.contains('skracen')) return;
    const saVrha = pocetni ? b >= SH - 1 : q < 0.3; odlazak = true; cancelAnimationFrame(ulazak); ulazak = 0; if (stanje !== 'ZAVRSENO') okoncaj(true); else prikaziPocetak();
    skrati(saVrha ? 0 : 'traka'); zaglavlje(); clearTimeout(tajmer); setTimeout(() => { if (!odlazak) return; odlazak = false; if (stanje === 'ZAVRSENO') naSkrolu(); }, 900);
  });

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
    if (stanje !== 'ZAVRSENO') return odvrti();
    cekaSlozi = true; if (hero.getBoundingClientRect().bottom >= SH - 1) { scrollTo({ top: 0, behavior: 'instant' }); naPocetak(); } else { vodi = true; scrollTo({ top: 0, behavior: 'smooth' }); }
  };
  function odvrti() {
    const od = scrollY, cilj = Math.max($('#ponuda').getBoundingClientRect().top + od - vrh.offsetHeight, skrolZa(KRAJ + LET + 0.02)), dogadjaji = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    let ide = true, t0 = performance.now(), prosli = t0; const prekini = () => { ide = false; dogadjaji.forEach((d) => removeEventListener(d, prekini)); };
    dogadjaji.forEach((d) => addEventListener(d, prekini, { passive: true }));
    const korak = (t) => {
      if (!ide || hero.classList.contains('bez-3d')) return prekini();
      if (stupanj < SVI && scrollY >= skrolZa(DOKLE[stupanj] - 0.05)) t0 += t - prosli; /* sačekaj ako sljedeći dio još nije spreman */
      prosli = t; const p = ogr((t - t0) / 13000); scrollTo({ top: od + (cilj - od) * lin(p, mek(p), 0.45), behavior: 'instant' }); if (p < 1) requestAnimationFrame(korak); else prekini();
    };
    requestAnimationFrame(korak);
  }

  platno.addEventListener('webglcontextlost', () => { if (stanje !== 'BEZ') odustani(); });
  addEventListener('scroll', naSkrolu, { passive: true });
  addEventListener('resize', () => {
    if (stanje === 'BEZ') return; if (stanje !== 'ZAVRSENO') { mjere(); return kreni(); }
    const w = W, sh = SH, h = H; mjere(); if (w === W && sh === SH && h === H) return; /* samo adresna traka */
    if (pocetni) { uMiru(rasporedi); zaglavlje(); }
    clearTimeout(tajmerSlike); tajmerSlike = setTimeout(() => { if (stanje === 'ZAVRSENO' && !imaSliku()) snimi(); }, 200); miruj(); /* okrenut telefon: jedan kadar za novu sliku, bez petlje */
  });
  /* skraćen hero se pamti samo za osvježavanje i povratak na stranicu, da vraćeni skrol padne na isto mjesto */
  const PAMTI = 'kimono-hero-skracen', zapamti = () => { try { sessionStorage.setItem(PAMTI, hero.classList.contains('skracen') ? String(scrollY) : ''); } catch (e) { /* privatni prozor */ } };
  addEventListener('pagehide', zapamti);
  document.addEventListener('visibilitychange', () => { if (document.hidden) return zapamti(); if (stanje !== 'ZAVRSENO' && stanje !== 'BEZ') { radi = false; kreni(); } });
  let nastavak = ''; try { if (/reload|back_forward/.test((performance.getEntriesByType('navigation')[0] || {}).type)) nastavak = sessionStorage.getItem(PAMTI) || ''; } catch (e) { /* bez pamćenja */ }
  mjere();
  if (nastavak) {
    let dirnuto = false; ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach((d) => addEventListener(d, () => { dirnuto = true; }, { passive: true, once: true }));
    odlazak = true; skrati(+nastavak); okoncaj(true);
    const provjeri = () => setTimeout(() => { if (stanje !== 'ZAVRSENO') return; if (!dirnuto) scrollTo({ top: +nastavak, behavior: 'instant' }); odlazak = false; naSkrolu(); }, 60); /* visina stranice je konačna tek kad se sve učita */
    if (document.readyState === 'complete') provjeri(); else addEventListener('load', provjeri, { once: true });
  } else {
    q = qc = mjesto(); if (q > 0.05) uvod = uvodSunca = 9;
    if (q > KRAJ + LET - 0.01) okoncaj(true); else kreni();
  }

  /* za provjere iz alata */
  window.KIMONO = Object.assign(window.KIMONO || {}, { hero: {
    KRAJ, skrol: skrolZa, skoci(x, t = 9) { q = qc = x; uvod = uvodSunca = t; kadar(0); }, stani() { radi = true; }, gustoca(x) { gust[0] = gust[1] = x; ceka = 1e9; mjere(); },
    stanje: () => ({ stanje, skracen: hero.classList.contains('skracen'), slika: imaSliku(), stedi, zrna: NZ, q, sletio, spremno: stupanj === SVI, dio: stupanj, trajalo, sve, gust: gust.map((x) => +x.toFixed(2)) }),
  } });
})();
