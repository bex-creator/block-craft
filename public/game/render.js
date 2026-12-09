'use strict';
/* =====================================================================
   RENDERER: shaders (terrain / water / sky / volumetric clouds),
   alpha-cutout soft shadow map, bilateral SSAO + FXAA + god rays post-FX,
   atmospheric motes, instanced particles, GPU weather, selection, held item
   ===================================================================== */
const PRESETS = {
  low: { rd: 4, shadow: 0, post: 0, clouds: 0, pr: .75, wind: 0, waves: 0, ultra: 0 },
  medium: { rd: 6, shadow: 0, post: 0, clouds: 1, pr: 1, wind: 0, waves: 1, ultra: 0 },
  high: { rd: 8, shadow: 1024, post: 0, clouds: 1, pr: 1, wind: 1, waves: 1, ultra: 0 },
  ultra: { rd: 10, shadow: 2048, post: 1, clouds: 1, pr: 1, wind: 1, waves: 1, ultra: 1 },
};

const GLSL_SKY = `
uniform vec3 uSkyTop; uniform vec3 uSkyHor; uniform vec3 uSunDir; uniform vec3 uMoonDir;
uniform vec3 uSunColor; uniform float uStars; uniform float uTime; uniform float uUltra; uniform float uRain;
vec3 skyColor(vec3 d){
  float h=clamp(d.y,0.0,1.0);
  vec3 c=mix(uSkyHor,uSkyTop,pow(max(h,0.0001),mix(0.45,0.52,uUltra)));
  if(d.y<0.0) c=mix(uSkyHor,uSkyHor*0.52,clamp(-d.y*3.2,0.0,1.0));
  float sd=max(dot(d,uSunDir),0.0001);
  if(uUltra>0.5){
    float sunLow=exp(-pow(uSunDir.y/0.24,2.0))*(1.0-uRain*0.75);
    float ih=1.0-h; float ih2=ih*ih;
    float horBand=ih2*ih2;
    c+=vec3(1.0,0.42,0.16)*horBand*sunLow*(0.35+0.65*pow(sd,2.5))*0.65;
    float sunDisc=smoothstep(0.99915,0.9995,sd);
    float sunAtten=1.0-uRain*0.72;
    c+=uSunColor*sunAtten*(sunDisc*11.0+pow(sd,420.0)*2.4+pow(sd,28.0)*0.42+pow(sd,5.0)*0.14);
    float md=max(dot(d,uMoonDir),0.0001);
    float moonDisc=smoothstep(0.99935,0.99956,md);
    float crater=1.0;
    if(moonDisc>0.01){
      vec3 mUp=abs(uMoonDir.y)>0.9?vec3(1.0,0.0,0.0):vec3(0.0,1.0,0.0);
      vec3 mR=normalize(cross(mUp,uMoonDir)); vec3 mU=cross(uMoonDir,mR);
      vec2 muv=vec2(dot(d-uMoonDir,mR),dot(d-uMoonDir,mU))*42.0;
      float cr1=sin(muv.x*3.7+1.2)*cos(muv.y*3.1-0.5);
      float cr2=sin((muv.x-muv.y)*5.3)*cos((muv.x+muv.y)*4.7);
      crater=0.82+0.18*clamp(cr1*0.6+cr2*0.4,-1.0,1.0);
    }
    c+=vec3(0.84,0.90,1.0)*(moonDisc*4.2*crater+pow(md,48.0)*0.16+pow(md,8.0)*0.045)*uStars;
  } else {
    c+=uSunColor*(pow(sd,1200.0)*9.0+pow(sd,24.0)*0.35+pow(sd,5.0)*0.10);
    float md=max(dot(d,uMoonDir),0.0001); c+=vec3(0.85,0.9,1.0)*pow(md,1800.0)*3.5*uStars;
  }
  return c;
}`;

const GLSL_SHADOW = `
uniform sampler2D uShadowMap; uniform mat4 uShadowMat; uniform float uShadowOn; uniform float uShadowSize;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(0.06711056,0.00583715)))); }
float shadowAt(vec3 wp, vec3 n, float ndl, float ultra){
  vec4 sc=uShadowMat*vec4(wp+n*mix(0.09,0.065,ultra),1.0);
  vec3 p=sc.xyz/sc.w*0.5+0.5;
  if(p.x<0.0||p.x>1.0||p.y<0.0||p.y>1.0||p.z<0.0||p.z>1.0) return 1.0;
  float tx=1.0/uShadowSize;
  float bias=max(mix(0.0006,0.00045,ultra),mix(0.0022,0.0017,ultra)*(1.0-ndl));
  float s=0.0;
  if(ultra>0.5){
    float rot=ign(gl_FragCoord.xy)*6.2831853;
    float rad=tx*1.65;
    for(int i=0;i<8;i++){
      float fi=float(i);
      float r=sqrt((fi+0.5)*0.125)*rad;
      float a=fi*2.39996323+rot;
      vec2 suv=clamp(p.xy+vec2(cos(a),sin(a))*r,0.0,1.0);
      float d=texture2D(uShadowMap,suv).r;
      s+=(p.z-bias>d)?0.0:1.0;
    }
    s*=0.125;
  } else {
    for(int i=-1;i<=1;i++){for(int j=-1;j<=1;j++){
      vec2 suv=clamp(p.xy+vec2(float(i),float(j))*tx,0.0,1.0);
      float d=texture2D(uShadowMap,suv).r;
      s+=(p.z-bias>d)?0.0:1.0;
    }}
    s/=9.0;
  }
  float edge=smoothstep(0.0,0.09,min(min(p.x,1.0-p.x),min(p.y,1.0-p.y)));
  return mix(1.0,s,edge);
}`;

const TERRAIN_VS = `
attribute vec4 aLight; uniform float uTime; uniform float uWind; uniform float uUltra;
varying vec2 vUv; varying vec4 vL; varying vec3 vW; varying float vSway;
void main(){
  vUv=uv; float raw=aLight.y*255.0+0.5; float bl=floor(raw/16.0)/15.0; float sw=step(8.0,mod(raw,16.0));
  vL=vec4(aLight.x,bl,aLight.z,aLight.w); vSway=sw;
  vec4 wp=modelMatrix*vec4(position,1.0);
  if(sw>0.5&&uWind>0.0){
    float gust=uUltra>0.5?(0.75+0.45*sin(uTime*0.65+wp.x*0.18+wp.z*0.14)):1.0;
    wp.x+=uWind*gust*(sin(uTime*1.7+wp.x*0.6+wp.z*0.4)*0.048+sin(uTime*3.3+wp.y*1.4+wp.x)*0.012*uUltra);
    wp.z+=uWind*gust*(cos(uTime*1.3+wp.z*0.6+wp.x*0.3)*0.048+cos(uTime*2.9+wp.y*1.2+wp.z)*0.012*uUltra);
  }
  vW=wp.xyz; gl_Position=projectionMatrix*viewMatrix*wp;
}`;

const SHADOW_CUTOUT_VS = `
attribute vec4 aLight; uniform float uTime; uniform float uWind;
varying vec2 vUv;
void main(){
  vUv=uv; float raw=aLight.y*255.0+0.5; float sw=step(8.0,mod(raw,16.0));
  vec4 wp=modelMatrix*vec4(position,1.0);
  if(sw>0.5&&uWind>0.0){
    float gust=0.75+0.45*sin(uTime*0.65+wp.x*0.18+wp.z*0.14);
    wp.x+=uWind*gust*(sin(uTime*1.7+wp.x*0.6+wp.z*0.4)*0.048+sin(uTime*3.3+wp.y*1.4+wp.x)*0.012);
    wp.z+=uWind*gust*(cos(uTime*1.3+wp.z*0.6+wp.x*0.3)*0.048+cos(uTime*2.9+wp.y*1.2+wp.z)*0.012);
  }
  gl_Position=projectionMatrix*viewMatrix*wp;
}`;

const SHADOW_CUTOUT_FS = `
uniform sampler2D uAtlas; varying vec2 vUv;
void main(){
  if(texture2D(uAtlas,vUv).a<0.5) discard;
  gl_FragColor=vec4(1.0);
}`;

const TERRAIN_FS = GLSL_SHADOW + `
uniform sampler2D uAtlas; uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar;
uniform vec3 uSunDir; uniform vec3 uMoonDir; uniform vec3 uSunColor; uniform vec3 uAmbient;
uniform vec3 uSkyTop; uniform vec3 uSkyHor; uniform float uMin; uniform float uSunStr;
uniform sampler2D uTintTex; uniform float uCutout; uniform vec3 uCam; uniform float uFlash;
uniform float uUltra; uniform float uRain; uniform float uWet; uniform float uDay; uniform float uMode; uniform float uUnder;
uniform float uTime; uniform vec2 uAtlasTexel; uniform vec2 uTileSize;
varying vec2 vUv; varying vec4 vL; varying vec3 vW; varying float vSway;

float caustics(vec2 p, float t){
  float c1=sin(p.x*2.4+t*1.6+sin(p.y*2.1-t*1.2));
  float c2=sin(p.y*2.8-t*1.4+cos(p.x*2.3+t*1.5));
  float v=1.0-clamp(abs(c1+c2)*0.5,0.0,1.0);
  return v*v*v;
}
void main(){
  vec4 t=texture2D(uAtlas,vUv); if(uCutout>0.5&&t.a<0.5) discard;
  float sky=max(vL.x,0.0), blk=max(vL.y,0.0), ao=vL.z;
  float ti=floor(vL.w*255.0+0.5); vec3 col=t.rgb;
  if(ti>0.5){
    float part=ti>127.5?1.0:0.0;
    vec3 tc=texture2D(uTintTex,vec2((ti-part*128.0+0.5)/128.0,0.5)).rgb*2.0;
    float m=part>0.5?step(t.r+0.001,t.g):1.0;
    col*=mix(vec3(1.0),tc,m);
  }
  vec3 dv=uCam-vW; float dist=length(dv); vec3 V=dist>1e-5?dv/dist:vec3(0.0,1.0,0.0);
  vec3 dp1=dFdx(vW), dp2=dFdy(vW);
  vec3 cr=cross(dp1,dp2);
  vec3 ng=length(cr)>1e-6?normalize(cr):vec3(0.0,1.0,0.0);
  vec3 n=ng;
  float wet=0.0;
  if(uWet>0.01&&uMode<0.5&&uUnder<0.5){
    float skyExp=smoothstep(0.55,0.9,sky);
    wet=uWet*skyExp*mix(0.4,1.0,smoothstep(0.1,0.7,ng.y))*(1.0-vSway*0.75);
    float lum=dot(col,vec3(0.299,0.587,0.114));
    col*=mix(1.0,0.56,wet*(0.62+0.38*(1.0-lum)));
    col*=mix(vec3(1.0),vec3(0.9,0.96,1.06),wet*0.6);
  }

  if(uUltra>0.5&&dist<16.5){
    float bumpFade=smoothstep(16.5,3.0,dist)*(1.0-vSway*0.85);
    if(bumpFade>0.01){
      vec2 tMin=floor(vUv/uTileSize)*uTileSize+uAtlasTexel*0.5;
      vec2 tMax=tMin+uTileSize-uAtlasTexel;
      vec3 lumW=vec3(0.299,0.587,0.114);
      float hR=dot(texture2D(uAtlas,clamp(vUv+vec2(uAtlasTexel.x,0.0),tMin,tMax)).rgb,lumW);
      float hL=dot(texture2D(uAtlas,clamp(vUv-vec2(uAtlasTexel.x,0.0),tMin,tMax)).rgb,lumW);
      float hU=dot(texture2D(uAtlas,clamp(vUv+vec2(0.0,uAtlasTexel.y),tMin,tMax)).rgb,lumW);
      float hD=dot(texture2D(uAtlas,clamp(vUv-vec2(0.0,uAtlasTexel.y),tMin,tMax)).rgb,lumW);
      vec2 duv1=dFdx(vUv), duv2=dFdy(vUv);
      vec3 dp2p=cross(dp2,ng), dp1p=cross(ng,dp1);
      vec3 T=dp2p*duv1.x+dp1p*duv2.x;
      vec3 B=dp2p*duv1.y+dp1p*duv2.y;
      float invM=inversesqrt(max(dot(T,T),dot(B,B))+1e-8);
      T*=invM; B*=invM;
      n=normalize(ng-(T*(hR-hL)+B*(hU-hD))*(0.55*bumpFade));
    }
  }

  float ndl=max(dot(n,uSunDir),0.0);
  float gNdl=max(dot(ng,uSunDir),0.0);
  float sh=1.0;
  if(uShadowOn>0.5&&gNdl>0.0&&dist<72.0) sh=shadowAt(vW,ng,gNdl,uUltra);

  float skyAmt=sky*sqrt(sky);
  float gate=smoothstep(0.5,0.95,sky);
  vec3 amb=uAmbient*skyAmt;
  if(uUltra>0.5&&uMode<0.5){
    float hemi=n.y*0.5+0.5;
    vec3 skyTint=mix(vec3(0.58,0.62,0.70),mix(uSkyHor,uSkyTop,0.35)*0.45+vec3(0.62),hemi);
    amb*=mix(vec3(1.0),skyTint,0.38);
    amb+=uSkyTop*0.08*skyAmt*(1.0-sh*ndl)*uDay;
  }

  vec3 sun=uSunColor*ndl*sh*uSunStr*gate;
  if(uUltra>0.5&&uMode<0.5){
    if(vSway>0.5){
      float sssDot=max(dot(-V,uSunDir),0.0);
      float sss=sssDot*sssDot*sssDot*0.55+0.18;
      sun+=uSunColor*sss*sh*uSunStr*gate*vec3(1.05,1.15,0.65);
    }
    float moonVis=(1.0-uDay)*(1.0-uRain*0.8)*gate;
    float mNdl=max(dot(n,uMoonDir),0.0);
    sun+=vec3(0.18,0.25,0.40)*mNdl*moonVis*0.42;
  }

  float flicker=uUltra>0.5?(0.96+0.04*sin(uTime*7.2+vW.x*2.7+vW.z*3.1)):1.0;
  vec3 blCol=uUltra>0.5?vec3(1.0,0.74,0.44):vec3(1.0,0.80,0.58);
  vec3 bl=blCol*pow(max(blk,0.0001),1.65)*flicker;
  vec3 light=amb+sun+bl*(1.0-min(0.6,dot(amb,vec3(0.33))));
  light=max(light,vec3(uMin)); light+=vec3(uFlash);
  col*=light*ao;

  if(uUltra>0.5){
    vec3 H=normalize(uSunDir+V);
    float rough=mix(0.68,0.14,wet*0.6);
    float specPow=mix(14.0,96.0,1.0-rough);
    float spec=pow(max(dot(n,H),0.0),specPow)*ndl*sh*gate;
    float f1=1.0-clamp(dot(n,V),0.0,1.0); float f2=f1*f1;
    float fres=f2*f2;
    col+=uSunColor*spec*mix(0.08,0.7,wet)*(1.0-vSway);
    if(wet>0.02&&ng.y>0.3){ vec3 R=reflect(-V,n); vec3 sr=mix(uSkyHor,uSkyTop,pow(clamp(R.y,0.0,1.0),0.55))*skyAmt; col=mix(col,sr,clamp(fres*0.65,0.0,0.4)*wet); }
    if(uUnder>0.5&&uMode<0.5&&dist<32.0){
      float cMask=smoothstep(-0.1,0.7,ng.y)*gate*uDay*(1.0-uRain*0.5);
      float ca=caustics(vW.xz*0.75+vW.y*0.18,uTime)*cMask*smoothstep(32.0,1.5,dist);
      col+=vec3(0.28,0.68,0.82)*ca*0.55;
    }
  }

  float f=smoothstep(uFogNear,uFogFar,dist);
  vec3 fogC=uFogColor;
  if(uUltra>0.5&&uMode<0.5&&uUnder<0.5){
    float sd=max(dot(-V,uSunDir),0.0); float sd2=sd*sd;
    float sunIn=sd2*sd2*sd;
    fogC+=uSunColor*sunIn*0.32*(1.0-uRain*0.75)*uDay;
    f=clamp(f+smoothstep(uFogFar*0.25,uFogFar*1.15,dist)*0.12*(1.0-clamp((vW.y-55.0)/60.0,0.0,1.0)),0.0,1.0);
  }
  col=mix(col,fogC,f);
  gl_FragColor=vec4(col,t.a);
}`;

const WATER_VS = `
attribute vec4 aLight; uniform float uTime; uniform float uWave; uniform float uUltra;
varying vec2 vUv; varying vec4 vL; varying vec3 vW;
void main(){
  vUv=uv; vL=vec4(aLight.x,floor((aLight.y*255.0+0.5)/16.0)/15.0,aLight.z,aLight.w);
  vec4 wp=modelMatrix*vec4(position,1.0);
  if(aLight.w*255.0>127.5){
    float w1=sin(wp.x*1.7+uTime*1.6)+sin(wp.z*2.1+uTime*1.3);
    float w2=uUltra>0.5?(sin((wp.x-wp.z)*1.1+uTime*2.1)*0.45):0.0;
    wp.y+=((w1+w2)*0.022-0.02)*uWave;
  }
  vW=wp.xyz; gl_Position=projectionMatrix*viewMatrix*wp;
}`;

const WATER_FS = GLSL_SKY + GLSL_SHADOW + `
uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar; uniform vec3 uAmbient;
uniform float uMin; uniform vec3 uCam; uniform float uWave; uniform vec3 uWaterCol; uniform sampler2D uTintTex;
uniform float uMode; uniform float uUnder; uniform float uDay;
varying vec2 vUv; varying vec4 vL; varying vec3 vW;

float wHash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
vec2 rainRipples(vec2 p, float t){
  vec2 g=floor(p), f=fract(p)-0.5;
  float h=wHash(g);
  float age=fract(t*0.85+h);
  float d=length(f-(vec2(wHash(g+17.0),wHash(g+31.0))-0.5)*0.45);
  float ring=sin((d-age*0.48)*42.0)*exp(-d*9.0)*(1.0-age);
  vec2 dir=d>1e-4?normalize(f):vec2(0.0);
  return dir*ring*0.09;
}
void main(){
  vec3 dv=uCam-vW; float dist=length(dv); vec3 V=dist>1e-5?dv/dist:vec3(0.0,1.0,0.0);
  vec2 p=vW.xz; float t=uTime;
  float dx=cos(p.x*1.3+t*1.1)*1.3+cos((p.x+p.y)*0.8+t*1.5)*0.8+cos(p.x*3.1-t*2.0+p.y*1.2)*1.2;
  float dz=cos(p.y*1.7-t*0.9)*1.7+cos((p.x+p.y)*0.8+t*1.5)*0.8+cos(p.x*1.2+p.y*3.3+t*1.7)*1.3;
  if(uUltra>0.5&&dist<55.0){
    float fade=smoothstep(55.0,4.0,dist);
    dx+=(cos(p.x*5.7-p.y*2.4+t*2.8)*0.65+cos(p.x*9.1+p.y*6.3-t*3.6)*0.32)*fade;
    dz+=(cos(p.y*6.1+p.x*2.9-t*2.5)*0.65+cos(p.y*8.7-p.x*5.9+t*3.4)*0.32)*fade;
  }
  vec3 cr=cross(dFdx(vW),dFdy(vW));
  vec3 fn=length(cr)>1e-6?normalize(cr):vec3(0.0,1.0,0.0);
  vec3 nn=fn;
  if(abs(fn.y)>0.5){
    float sy=fn.y>=0.0?1.0:-1.0;
    vec2 rip=(uUltra>0.5&&uRain>0.05&&uMode<0.5&&dist<28.0)?(rainRipples(p*1.1,t)+rainRipples(p*1.6+4.3,t*1.15))*uRain*smoothstep(28.0,4.0,dist):vec2(0.0);
    nn=normalize(vec3((-dx*0.026*uWave+rip.x)*sy,sy,(-dz*0.026*uWave+rip.y)*sy));
  }
  float ndv=clamp(dot(nn,V),0.0,1.0);
  float f1=1.0-ndv; float f2=f1*f1;
  float fr=mix(0.05,0.96,f2*f2);
  vec3 R=reflect(-V,nn); R.y=abs(R.y)+0.02; R=normalize(R);
  vec3 refl;
  if(uMode>0.5&&uMode<1.5) refl=uFogColor;
  else if(uMode>1.5) refl=mix(vec3(0.03,0.02,0.06),vec3(0.08,0.04,0.14),clamp(R.y*0.5+0.5,0.0,1.0));
  else refl=min(skyColor(R),vec3(2.4));

  float sky=max(vL.x,0.0), blk=max(vL.y,0.0);
  float skyAmt=sky*sqrt(sky);
  vec3 light=max(uAmbient*skyAmt+vec3(1.0,0.76,0.48)*pow(max(blk,0.0001),1.7),vec3(uMin));
  vec3 WC=uWaterCol*(vL.w>0.001?texture2D(uTintTex,vec2((mod(floor(vL.w*255.0+0.5),128.0)+0.5)/128.0,0.5)).rgb*2.0:vec3(1.0));
  vec3 deepCol=uUltra>0.5?mix(WC*vec3(0.45,0.72,0.95),WC*vec3(1.1,1.45,1.38),pow(max(1.0-ndv,0.0001),1.6)):WC;
  vec3 base=deepCol*light;

  float sh=1.0;
  if(uUltra>0.5&&uShadowOn>0.5&&uSunDir.y>0.05&&dist<72.0) sh=shadowAt(vW,fn,max(dot(fn,uSunDir),0.0),uUltra);
  float skyRefl=uMode<0.5?smoothstep(0.0,0.65,sky):0.5;
  vec3 col=mix(base,refl*skyRefl*mix(0.55,1.0,sh),clamp(fr*0.92,0.0,1.0));

  if(uUltra>0.5&&uMode<0.5){
    float gate=smoothstep(0.45,0.9,sky);
    vec3 Hs=normalize(uSunDir+V);
    float sSpec=pow(max(dot(nn,Hs),0.0),220.0)*2.6+pow(max(dot(nn,Hs),0.0),28.0)*0.22;
    col+=uSunColor*sSpec*sh*gate*(1.0-uRain*0.75);
    vec3 Hm=normalize(uMoonDir+V);
    float mSpec=pow(max(dot(nn,Hm),0.0),140.0)*0.55;
    col+=vec3(0.68,0.78,1.0)*mSpec*gate*(1.0-uDay)*(1.0-uRain*0.8);
    float caBase=clamp(0.5+0.5*sin(p.x*3.4+t*1.9)*cos(p.y*3.1-t*1.6),0.0,1.0);
    float ca2=caBase*caBase;
    col+=vec3(0.16,0.44,0.52)*(ca2*ca2)*0.16*(1.0-fr)*sh*gate*uDay;
  }

  float alpha=gl_FrontFacing?mix(0.52,0.95,fr):mix(0.28,0.82,fr);
  float f=smoothstep(uFogNear,uFogFar,dist);
  vec3 fogC=uFogColor;
  if(uUltra>0.5&&uMode<0.5&&uUnder<0.5){
    float sd=max(dot(-V,uSunDir),0.0); float sd2=sd*sd;
    fogC+=uSunColor*(sd2*sd2*sd)*0.3*(1.0-uRain*0.75)*uDay;
  }
  col=mix(col,fogC,f);
  gl_FragColor=vec4(col,alpha);
}`;

const SKY_VS = `varying vec3 vDir; void main(){ vDir=normalize(position); vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position=vec4(p.xy,p.w*0.999999,p.w); }`;

const SKY_FS = GLSL_SKY + `
uniform float uClouds; uniform float uCloudH; uniform float uCover; uniform vec3 uCloudCol;
uniform vec3 uCam; uniform float uMode; uniform vec3 uFogColor; uniform float uFlash;
varying vec3 vDir;
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x),mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),f.x),f.y); }
float fbm(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<4;i++){ s+=a*vnoise(p); p*=2.02; a*=0.5; } return s; }
float fbm3(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<3;i++){ s+=a*vnoise(p); p*=2.04; a*=0.5; } return s; }
void main(){
  vec3 d=normalize(vDir);
  if(uMode>0.5&&uMode<1.5){
    vec3 nc=uFogColor;
    if(uUltra>0.5){
      float em=fbm3(d.xz*3.5+vec2(0.0,uTime*0.03))*smoothstep(-0.2,0.6,d.y);
      nc+=vec3(0.18,0.04,0.01)*em;
    }
    gl_FragColor=vec4(nc,1.0); return;
  }
  vec3 c=skyColor(d);
  if(uStars>0.01&&d.y>0.0){
    vec3 s3=floor(d*165.0);
    float h=fract(sin(dot(s3,vec3(12.9898,78.233,37.719)))*43758.5453);
    if(h>0.9964){
      float tw=0.55+0.45*sin(uTime*2.8+h*400.0);
      vec3 sCol=uUltra>0.5?mix(vec3(0.75,0.85,1.0),vec3(1.0,0.88,0.72),fract(h*91.7)):vec3(1.0);
      c+=sCol*uStars*tw*mix(1.0,1.45,fract(h*43.1));
    }
    if(uUltra>0.5){
      float band=exp(-pow((d.x*0.55+d.z*0.72-d.y*0.42)*3.8,2.0));
      float mw=fbm3(d.xz/(d.y+0.35)*2.4+vec2(1.7,3.2));
      c+=vec3(0.14,0.16,0.28)*band*smoothstep(0.32,0.75,mw)*uStars*smoothstep(0.0,0.28,d.y)*0.55;
    }
  }
  if(uMode>1.5){
    c=mix(vec3(0.03,0.02,0.06),vec3(0.08,0.04,0.14),clamp(d.y*0.5+0.5,0.0,1.0));
    if(uUltra>0.5){
      float neb=fbm(d.xz/(abs(d.y)+0.35)*1.4+vec2(uTime*0.004,-uTime*0.003));
      c+=mix(vec3(0.10,0.02,0.18),vec3(0.22,0.07,0.30),neb)*smoothstep(0.35,0.8,neb)*0.55;
    }
    vec3 s3=floor(d*120.0); float h=fract(sin(dot(s3,vec3(12.9898,78.233,37.719)))*43758.5453);
    if(h>0.985) c+=vec3(0.8,0.7,1.0)*(0.4+0.6*fract(h*77.0));
  }
  if(uClouds>0.5&&d.y>0.018&&uMode<0.5){
    if(uUltra>0.5){
      float t0=uCloudH/d.y;
      float t1=min((uCloudH+62.0)/d.y,t0+280.0);
      float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));
      vec2 wind=vec2(uTime*0.0045,uTime*0.0018);
      float cosT=dot(d,uSunDir);
      float hg=0.14/pow(max(1.22-0.88*cosT,0.06),1.5);
      vec3 cAcc=vec3(0.0); float trans=1.0;
      for(int i=0;i<8;i++){
        float f=(float(i)+jit)*0.125;
        float dist=mix(t0,t1,f);
        vec2 cp=(uCam.xz+d.xz*dist)*0.0085+wind+vec2(f*0.055,-f*0.035);
        float shape=smoothstep(0.0,0.22,f)*smoothstep(1.0,0.32,f);
        float n=fbm(cp)+vnoise(cp*3.2+wind*2.0)*0.12-0.06;
        float dens=smoothstep(uCover,uCover+0.24,n*shape+(shape-0.5)*0.12);
        if(dens>0.005){
          float nSun=fbm3(cp+uSunDir.xz*0.048);
          float occ=clamp((nSun-uCover)*2.6+0.35*(1.0-f),0.0,1.0);
          float lit=exp(-occ*1.75);
          vec3 shCol=mix(uSkyTop*0.55+uSkyHor*0.35,uCloudCol*0.62,0.55);
          vec3 sampleCol=mix(shCol,uCloudCol*1.08,lit)+uSunColor*hg*lit*(1.0-uRain*0.75)*0.24;
          float stepA=1.0-exp(-dens*0.52);
          cAcc+=trans*sampleCol*stepA;
          trans*=1.0-stepA;
          if(trans<0.02) break;
        }
      }
      float fade=smoothstep(0.018,0.16,d.y);
      c=mix(c,cAcc+c*trans,fade*0.96);
    } else if(d.y>0.025){
      float t=uCloudH/d.y; vec2 cp=(uCam.xz+d.xz*t)*0.011+vec2(uTime*0.004,uTime*0.0015);
      float n=fbm(cp); float cov=smoothstep(uCover,uCover+0.16,n);
      float n2=fbm(cp+uSunDir.xz*0.03); float shade=clamp(0.78+(n-n2)*3.0,0.5,1.05);
      float fade=smoothstep(0.025,0.16,d.y); c=mix(c,uCloudCol*shade,cov*fade*0.92);
    }
  }
  c+=vec3(uFlash);
  gl_FragColor=vec4(c,1.0);
}`;

const MOTES_VS = `
attribute vec4 aSeed; uniform vec3 uCam; uniform float uTime; uniform float uMode; uniform float uUnder; uniform float uDay; uniform float uSize;
varying float vAlpha; varying float vSeed;
void main(){
  vec3 box=vec3(26.0,14.0,26.0);
  vec3 drift=uMode>0.5&&uMode<1.5?vec3(sin(uTime*0.7+aSeed.w)*0.6,uTime*0.9+aSeed.y*4.0,cos(uTime*0.6+aSeed.w)*0.6)
    :uUnder>0.5?vec3(sin(uTime*0.8+aSeed.w)*0.4,uTime*0.55,cos(uTime*0.7+aSeed.w)*0.4)
    :vec3(sin(uTime*0.45+aSeed.w)*1.2,sin(uTime*0.6+aSeed.w*2.3)*0.7,cos(uTime*0.4+aSeed.w*1.7)*1.2);
  vec3 p=mod(aSeed.xyz+drift-uCam+box*0.5,box)-box*0.5+uCam;
  vec3 rel=p-uCam; float dist=length(rel);
  float edgeFade=smoothstep(13.0,6.0,dist)*smoothstep(0.8,2.4,dist);
  float pulse=0.45+0.55*sin(uTime*(uDay<0.5?2.8:1.4)+aSeed.w*6.2831);
  vAlpha=edgeFade*pulse; vSeed=aSeed.w;
  vec4 mv=viewMatrix*vec4(p,1.0);
  gl_PointSize=clamp(uSize*(1.0+0.4*fract(aSeed.w*7.3))/max(-mv.z,0.5),1.5,14.0);
  gl_Position=projectionMatrix*mv;
}`;

const MOTES_FS = `
uniform vec3 uColor; uniform float uOpacity;
varying float vAlpha; varying float vSeed;
void main(){
  vec2 q=gl_PointCoord-0.5; float r=dot(q,q); if(r>0.25) discard;
  float g=clamp(1.0-r*4.0,0.0,1.0);
  vec3 col=uColor*(0.85+0.3*fract(vSeed*13.7));
  gl_FragColor=vec4(col,(g*g)*vAlpha*uOpacity);
}`;

/* GPU-wrapped weather shaders (eliminates 900-particle CPU loop & buffer uploads) */
const RAIN_VS = `
attribute vec4 aSeed; uniform vec3 uCam; uniform float uTime;
void main(){
  float yy=mod(aSeed.y-uTime*24.0,22.0);
  vec3 p=vec3(uCam.x+aSeed.x,uCam.y-8.0+yy,uCam.z+aSeed.z);
  p+=vec3(-0.05,0.7,-0.03)*aSeed.w;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.0);
}`;
const RAIN_FS = `
uniform float uOpacity;
void main(){ gl_FragColor=vec4(0.667,0.769,0.933,uOpacity); }`;

const SNOW_VS = `
attribute vec4 aSeed; uniform vec3 uCam; uniform float uTime; uniform float uScale;
void main(){
  float yy=mod(aSeed.y-uTime*2.5,22.0);
  float xx=mod(aSeed.x+sin(uTime+aSeed.w)*0.6+15.0,30.0)-15.0;
  vec3 p=vec3(uCam.x+xx,uCam.y-8.0+yy,uCam.z+aSeed.z);
  vec4 mv=viewMatrix*vec4(p,1.0);
  gl_PointSize=clamp(uScale/max(-mv.z,0.4),1.5,10.0);
  gl_Position=projectionMatrix*mv;
}`;
const SNOW_FS = `
void main(){ gl_FragColor=vec4(1.0,1.0,1.0,0.9); }`;

/* Instanced particle shaders (batches all 320 block/splash cubes into 1 draw call) */
const PART_VS = `
attribute vec3 aColor; attribute float aAlpha;
varying vec3 vCol; varying float vAlpha;
void main(){
  vCol=aColor; vAlpha=aAlpha;
  gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0);
}`;
const PART_FS = `
varying vec3 vCol; varying float vAlpha;
void main(){
  if(vAlpha<=0.004) discard;
  gl_FragColor=vec4(vCol,vAlpha);
}`;

const FS_VS = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }`;

const BRIGHT_FS = `
uniform sampler2D tIn; uniform float thr; varying vec2 vUv;
void main(){
  vec3 c=clamp(texture2D(tIn,vUv).rgb,vec3(0.0),vec3(4.0));
  float l=max(max(c.r,c.g),c.b);
  float knee=0.45;
  float soft=clamp(l-thr+knee,0.0,2.0*knee);
  soft=soft*soft/(4.0*knee+1e-5);
  float contrib=max(soft,l-thr)/max(l,1e-5);
  gl_FragColor=vec4(c*clamp(contrib,0.0,2.5),1.0);
}`;

const BLUR_FS = `
uniform sampler2D tIn; uniform vec2 dir; varying vec2 vUv;
void main(){
  vec3 s=texture2D(tIn,vUv).rgb*0.2270270270;
  s+=(texture2D(tIn,clamp(vUv+dir*1.3846153846,0.001,0.999)).rgb+texture2D(tIn,clamp(vUv-dir*1.3846153846,0.001,0.999)).rgb)*0.3162162162;
  s+=(texture2D(tIn,clamp(vUv+dir*3.2307692308,0.001,0.999)).rgb+texture2D(tIn,clamp(vUv-dir*3.2307692308,0.001,0.999)).rgb)*0.0702702703;
  gl_FragColor=vec4(max(s,vec3(0.0)),1.0);
}`;

const SSAO_FS = `
uniform sampler2D tDepth; uniform vec2 uRes; uniform float uNear; uniform float uFar;
varying vec2 vUv;
float lin(float d){ d=clamp(d,0.0,1.0); return uNear*uFar/max(uFar-d*(uFar-uNear),0.0001); }
void main(){
  float d=texture2D(tDepth,vUv).r;
  float ld=lin(d);
  if(d>=0.9999||ld>85.0){ gl_FragColor=vec4(1.0); return; }
  float ao=0.0;
  float rad=clamp(0.55/max(ld,0.55),0.003,0.045);
  float rot=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))))*6.2831853;
  vec2 asp=vec2(1.0,uRes.x/uRes.y);
  float bias=0.028+ld*0.0045;
  for(int i=0;i<6;i++){
    float fi=float(i);
    float a=rot+fi*1.04719755;
    float r=(0.24+0.76*fract(fi*0.6180339+rot*0.15915))*rad;
    vec2 o=vec2(cos(a),sin(a))*r*asp;
    float sd1=lin(texture2D(tDepth,clamp(vUv+o,0.001,0.999)).r);
    float sd2=lin(texture2D(tDepth,clamp(vUv-o,0.001,0.999)).r);
    float d1=ld-sd1, d2=ld-sd2;
    float w1=smoothstep(1.65,0.14,abs(d1));
    float w2=smoothstep(1.65,0.14,abs(d2));
    float pair=(d1*w1+d2*w2)*0.5;
    ao+=smoothstep(bias,bias+0.26,pair);
  }
  ao/=6.0;
  float occ=1.0-ao*0.44*smoothstep(85.0,8.0,ld);
  gl_FragColor=vec4(vec3(clamp(occ,0.5,1.0)),1.0);
}`;

const AOBLUR_FS = `
uniform sampler2D tIn; uniform sampler2D tDepth; uniform vec2 dir; uniform float uNear; uniform float uFar;
varying vec2 vUv;
float lin(float d){ d=clamp(d,0.0,1.0); return uNear*uFar/max(uFar-d*(uFar-uNear),0.0001); }
void main(){
  float d0=texture2D(tDepth,vUv).r;
  float cd=lin(d0);
  if(d0>=0.9999||cd>85.0){ gl_FragColor=vec4(1.0); return; }
  float sum=texture2D(tIn,vUv).r*0.26;
  float wsum=0.26;
  float thresh=max(0.08+cd*0.022,0.05);
  for(int i=-3;i<=3;i++){
    if(i==0) continue;
    float fi=float(i);
    vec2 suv=clamp(vUv+dir*fi*1.25,0.001,0.999);
    float sd=lin(texture2D(tDepth,suv).r);
    float gw=exp(-fi*fi*0.22);
    float dw=exp(-abs(sd-cd)/thresh);
    float w=gw*dw;
    sum+=texture2D(tIn,suv).r*w;
    wsum+=w;
  }
  gl_FragColor=vec4(vec3(sum/max(wsum,1e-4)),1.0);
}`;

const COMP_FS = `
uniform sampler2D tScene; uniform sampler2D tBloom1; uniform sampler2D tBloom2; uniform sampler2D tBloom3;
uniform sampler2D tDepth; uniform sampler2D tAO; uniform vec2 uRes;
uniform float uBloom; uniform float uSSAO; uniform float uRays; uniform float uTime; uniform float uUnder;
uniform vec2 uSunPos; uniform float uSunVis; uniform vec3 uSunColor;
uniform float uNear; uniform float uFar; uniform float uExposure; uniform vec3 uFogColor; uniform float uDmg; uniform float uHasDepth;
varying vec2 vUv;

float luma(vec3 c){ return dot(c/(vec3(1.0)+c),vec3(0.299,0.587,0.114)); }
vec3 sampleFXAA(vec2 uv){
  vec2 px=1.0/uRes;
  vec3 cM=max(texture2D(tScene,uv).rgb,vec3(0.0));
  vec3 cNW=max(texture2D(tScene,clamp(uv+vec2(-px.x,-px.y),0.001,0.999)).rgb,vec3(0.0));
  vec3 cNE=max(texture2D(tScene,clamp(uv+vec2(px.x,-px.y),0.001,0.999)).rgb,vec3(0.0));
  vec3 cSW=max(texture2D(tScene,clamp(uv+vec2(-px.x,px.y),0.001,0.999)).rgb,vec3(0.0));
  vec3 cSE=max(texture2D(tScene,clamp(uv+vec2(px.x,px.y),0.001,0.999)).rgb,vec3(0.0));
  float lM=luma(cM), lNW=luma(cNW), lNE=luma(cNE), lSW=luma(cSW), lSE=luma(cSE);
  float lMin=min(lM,min(min(lNW,lNE),min(lSW,lSE)));
  float lMax=max(lM,max(max(lNW,lNE),max(lSW,lSE)));
  float range=lMax-lMin;
  if(range<max(0.0312,lMax*0.125)) return cM;
  vec2 dir=vec2(-((lNW+lNE)-(lSW+lSE)),((lNW+lSW)-(lNE+lSE)));
  float dirReduce=max((lNW+lNE+lSW+lSE)*0.03125,0.0078125);
  float rcpDir=1.0/(min(abs(dir.x),abs(dir.y))+dirReduce);
  dir=clamp(dir*rcpDir,vec2(-4.0),vec2(4.0))*px;
  vec3 rA=0.5*(max(texture2D(tScene,clamp(uv+dir*(1.0/3.0-0.5),0.001,0.999)).rgb,vec3(0.0))+max(texture2D(tScene,clamp(uv+dir*(2.0/3.0-0.5),0.001,0.999)).rgb,vec3(0.0)));
  vec3 rB=rA*0.5+0.25*(max(texture2D(tScene,clamp(uv+dir*-0.5,0.001,0.999)).rgb,vec3(0.0))+max(texture2D(tScene,clamp(uv+dir*0.5,0.001,0.999)).rgb,vec3(0.0)));
  float lB=luma(rB);
  return (lB<lMin||lB>lMax)?rA:rB;
}

void main(){
  vec2 uv=vUv;
  if(uUnder>0.5) uv=clamp(uv+vec2(sin(uv.y*28.0+uTime*2.1),cos(uv.x*28.0+uTime*2.4))*0.0028,0.001,0.999);
  vec3 c=sampleFXAA(uv);

  if(uSSAO>0.5){
    float ao=texture2D(tAO,uv).r;
    c*=ao;
  }

  vec3 b=texture2D(tBloom1,uv).rgb*0.36+texture2D(tBloom2,uv).rgb*0.52+texture2D(tBloom3,uv).rgb*0.72;
  c+=b*uBloom;

  if(uRays>0.0&&uSunVis>0.0){
    vec2 dir=uSunPos-uv; float len=length(dir); dir/=max(len,0.0001);
    float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));
    vec3 acc=vec3(0.0); float w=1.0;
    float maxStep=min(len,0.72);
    for(int i=0;i<16;i++){
      vec2 p=uv+dir*((float(i)+jit)*0.0625)*maxStep;
      if(p.x>=0.0&&p.x<=1.0&&p.y>=0.0&&p.y<=1.0){
        if(uHasDepth>0.5){
          float sd=texture2D(tDepth,p).r;
          float skyMask=step(0.99985,sd);
          acc+=mix(vec3(0.0),vec3(0.35)+texture2D(tBloom1,p).rgb*0.95,skyMask)*w;
        } else {
          acc+=texture2D(tBloom1,p).rgb*w;
        }
      }
      w*=0.905;
    }
    vec3 rayTint=mix(vec3(1.0,0.82,0.52),uSunColor*1.15+vec3(0.15,0.08,0.0),0.65);
    c+=acc*0.0625*0.26*uRays*uSunVis*rayTint*smoothstep(1.35,0.0,len);
    float fl=max(1.0-len*1.3,0.0); float fl2=fl*fl;
    float flare=(fl2*fl2*fl)*uSunVis*0.07;
    c+=rayTint*flare;
  }

  c=max(c,vec3(0.0))*uExposure;
  c=(c*(2.51*c+0.03))/(c*(2.43*c+0.59)+0.14);
  c=pow(max(c,vec3(0.0001)),vec3(0.96));
  float l=dot(c,vec3(0.2126,0.7152,0.0722));
  c=clamp(mix(vec3(l),c,1.06),0.0,1.0);
  vec3 shGrade=vec3(0.96,0.99,1.05);
  vec3 hiGrade=vec3(1.03,1.01,0.97);
  c*=mix(shGrade,hiGrade,smoothstep(0.15,0.85,l));
  c=mix(c,c*c*(3.0-2.0*c),0.08);

  if(uUnder>0.5) c=mix(c,c*vec3(0.50,0.86,1.22),0.58);
  vec2 q=vUv-0.5;
  c*=1.0-dot(q,q)*0.28;
  c+=vec3(uDmg*0.35,0.0,0.0)*dot(q,q)*4.0;

  float dith=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))))-0.5)/255.0;
  gl_FragColor=vec4(clamp(c+dith,0.0,1.0),1.0);
}`;

const TINTC3 = [[1, 1, 1], [.57, .80, .33], [.45, .72, .28], [.33, .82, .14], [.42, .52, .28], [.78, .74, .38], [.55, .72, .58], [.52, .72, .42]];
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const lerp3To = (out, a, b, t) => { out[0] = lerp(a[0], b[0], t); out[1] = lerp(a[1], b[1], t); out[2] = lerp(a[2], b[2], t); return out; };
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const BLOCKCOL = {};
function blockColor(id) {
  if (BLOCKCOL[id]) return BLOCKCOL[id]; const b = BLOCKS[id]; if (!b) return [.5, .5, .5]; const ti = b.tx[2]; const g = ATLAS_CV.getContext('2d'); const d = g.getImageData((ti % AC) * 16, Math.floor(ti / AC) * 16, 16, 16).data; let r = 0, gg = 0, bb = 0, n = 0;
  for (let i = 0; i < 1024; i += 4) if (d[i + 3] > 100) { r += d[i]; gg += d[i + 1]; bb += d[i + 2]; n++; } n = n || 1; let col = [r / n / 255, gg / n / 255, bb / n / 255];
  if (b.tint) col = [col[0] * .55, col[1] * .8, col[2] * .33]; return BLOCKCOL[id] = col;
}
const ICONTEX = {};
function iconTex(id) { if (ICONTEX[id]) return ICONTEX[id]; const t = new THREE.TextureLoader().load(iconURL(id)); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; return ICONTEX[id] = t; }


const UPS = { off: 1, quality: 1 / 1.3, balanced: 1 / 1.5, performance: 1 / 2, ultra: 1 / 3 };
/* FSR 1.0-style spatial upscaler: EASU (edge-adaptive 12-tap) + RCAS (contrast-adaptive sharpening). Works in the display-referred LDR image. */
const EASU_FS = `
uniform sampler2D tIn; uniform vec2 uInSize; uniform vec2 uOutSize; varying vec2 vUv;
vec3 tapAt(vec2 fp, vec2 o){ return texture2D(tIn,(fp+o+0.5)/uInSize).rgb; }
float lumaOf(vec3 c){ return c.b*0.5+(c.r*0.5+c.g); }
void easuTap(inout vec3 aC,inout float aW,vec2 off,vec2 dir,vec2 len,float lob,float clp,vec3 c){
  vec2 v=vec2(dot(off,dir),dot(off,vec2(-dir.y,dir.x))); v*=len; float d2=min(dot(v,v),clp);
  float wB=0.4*d2-1.0; float wA=lob*d2-1.0; wB*=wB; wA*=wA; wB=1.5625*wB-0.5625; float w=wB*wA; aC+=c*w; aW+=w;
}
void easuSet(inout vec2 dir,inout float len,vec2 pp,float wgt,float lA,float lB,float lC,float lD,float lE){
  float dc=lD-lC,cb=lC-lB; float lenX=max(abs(dc),abs(cb)); lenX=lenX>0.0?1.0/lenX:0.0; float dirX=lD-lB; dir.x+=dirX*wgt;
  lenX=clamp(abs(dirX)*lenX,0.0,1.0); lenX*=lenX; len+=lenX*wgt;
  float ec=lE-lC,ca=lC-lA; float lenY=max(abs(ec),abs(ca)); lenY=lenY>0.0?1.0/lenY:0.0; float dirY=lE-lA; dir.y+=dirY*wgt;
  lenY=clamp(abs(dirY)*lenY,0.0,1.0); lenY*=lenY; len+=lenY*wgt;
}
void main(){
  vec2 ip=gl_FragCoord.xy*(uInSize/uOutSize)-0.5; vec2 fp=floor(ip); vec2 pp=ip-fp;
  vec3 b=tapAt(fp,vec2(0.0,-1.0)),c=tapAt(fp,vec2(1.0,-1.0)),e=tapAt(fp,vec2(-1.0,0.0)),f=tapAt(fp,vec2(0.0,0.0)),g=tapAt(fp,vec2(1.0,0.0)),h=tapAt(fp,vec2(2.0,0.0));
  vec3 i=tapAt(fp,vec2(-1.0,1.0)),j=tapAt(fp,vec2(0.0,1.0)),k=tapAt(fp,vec2(1.0,1.0)),l=tapAt(fp,vec2(2.0,1.0)),n=tapAt(fp,vec2(0.0,2.0)),o=tapAt(fp,vec2(1.0,2.0));
  float bL=lumaOf(b),cL=lumaOf(c),eL=lumaOf(e),fL=lumaOf(f),gL=lumaOf(g),hL=lumaOf(h),iL=lumaOf(i),jL=lumaOf(j),kL=lumaOf(k),lL=lumaOf(l),nL=lumaOf(n),oL=lumaOf(o);
  vec2 dir=vec2(0.0); float len=0.0;
  easuSet(dir,len,pp,(1.0-pp.x)*(1.0-pp.y),bL,eL,fL,gL,jL);
  easuSet(dir,len,pp,pp.x*(1.0-pp.y),cL,fL,gL,hL,kL);
  easuSet(dir,len,pp,(1.0-pp.x)*pp.y,fL,iL,jL,kL,nL);
  easuSet(dir,len,pp,pp.x*pp.y,gL,jL,kL,lL,oL);
  vec2 dir2=dir*dir; float dirR=dir2.x+dir2.y; bool zro=dirR<(1.0/32768.0); dirR=inversesqrt(max(dirR,1e-9)); dirR=zro?1.0:dirR; dir.x=zro?1.0:dir.x; dir*=vec2(dirR);
  len=len*0.5; len*=len; float stretch=(dir.x*dir.x+dir.y*dir.y)/max(abs(dir.x),abs(dir.y));
  vec2 len2=vec2(1.0+(stretch-1.0)*len,1.0-0.5*len); float lob=0.5+((0.25-0.04)-0.5)*len; float clp=1.0/lob;
  vec3 min4=min(min(f,g),min(j,k)),max4=max(max(f,g),max(j,k));
  vec3 aC=vec3(0.0); float aW=0.0;
  easuTap(aC,aW,vec2(0.0,-1.0)-pp,dir,len2,lob,clp,b); easuTap(aC,aW,vec2(1.0,-1.0)-pp,dir,len2,lob,clp,c);
  easuTap(aC,aW,vec2(-1.0,1.0)-pp,dir,len2,lob,clp,i); easuTap(aC,aW,vec2(0.0,1.0)-pp,dir,len2,lob,clp,j);
  easuTap(aC,aW,vec2(0.0,0.0)-pp,dir,len2,lob,clp,f); easuTap(aC,aW,vec2(-1.0,0.0)-pp,dir,len2,lob,clp,e);
  easuTap(aC,aW,vec2(1.0,1.0)-pp,dir,len2,lob,clp,k); easuTap(aC,aW,vec2(2.0,1.0)-pp,dir,len2,lob,clp,l);
  easuTap(aC,aW,vec2(2.0,0.0)-pp,dir,len2,lob,clp,h); easuTap(aC,aW,vec2(1.0,0.0)-pp,dir,len2,lob,clp,g);
  easuTap(aC,aW,vec2(1.0,2.0)-pp,dir,len2,lob,clp,o); easuTap(aC,aW,vec2(0.0,2.0)-pp,dir,len2,lob,clp,n);
  gl_FragColor=vec4(clamp(aC/max(aW,1e-5),min4,max4),1.0);
}`;
const RCAS_FS = `
uniform sampler2D tIn; uniform vec2 uTexel; uniform float uSharp; varying vec2 vUv;
void main(){
  vec3 e=texture2D(tIn,vUv).rgb; vec3 b=texture2D(tIn,vUv+vec2(0.0,-uTexel.y)).rgb,d=texture2D(tIn,vUv+vec2(-uTexel.x,0.0)).rgb,f=texture2D(tIn,vUv+vec2(uTexel.x,0.0)).rgb,h=texture2D(tIn,vUv+vec2(0.0,uTexel.y)).rgb;
  vec3 mn4=min(min(b,d),min(f,h)),mx4=max(max(b,d),max(f,h)); vec3 hitMin=mn4/(4.0*mx4+1e-4); vec3 hitMax=(1.0-mx4)/(4.0*mn4-4.0-1e-4);
  vec3 lobeRGB=max(-hitMin,hitMax); float lobe=max(-0.1875,min(max(lobeRGB.r,max(lobeRGB.g,lobeRGB.b)),0.0))*uSharp;
  gl_FragColor=vec4(clamp((lobe*(b+d+f+h)+e)/(4.0*lobe+1.0),0.0,1.0),1.0);
}`;

/* ---------- dynamic rain puddles ---------- */
const PUDDLE_VS = `
attribute vec4 aData; attribute vec4 aState; uniform vec3 uCam;
varying vec3 vW; varying vec4 vData; varying vec4 vState;
void main(){ vec4 wp=modelMatrix*vec4(position,1.0); wp.y+=length(uCam-wp.xyz)*0.00018; vW=wp.xyz; vData=aData; vState=aState; gl_Position=projectionMatrix*viewMatrix*wp; }`;
const PUDDLE_FS = GLSL_SKY + `
uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar; uniform vec3 uAmbient; uniform vec3 uCam; uniform float uMode; uniform float uPRain;
varying vec3 vW; varying vec4 vData; varying vec4 vState;
float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h21(i),h21(i+vec2(1.0,0.0)),f.x),mix(h21(i+vec2(0.0,1.0)),h21(i+vec2(1.0,1.0)),f.x),f.y); }
vec3 ripple(vec2 p,float t,float sc){
  vec2 g=floor(p*sc),f=fract(p*sc)-0.5; float h=h21(g); float age=fract(t*0.9+h);
  vec2 q=f-(vec2(h21(g+17.0),h21(g+31.0))-0.5)*0.5; float d=length(q); float rr=age*0.55;
  float ring=sin((d-rr)*46.0)*exp(-d*9.0)*(1.0-age)*(1.0-smoothstep(rr,rr+0.12,d));
  vec2 dir=d>1e-4?q/d:vec2(0.0); return vec3(dir*ring,abs(ring));
}
void main(){
  float level=vState.x, vis=vState.y; vec2 q=vW.xz-vData.xy; float rad=vData.z, seed=vData.w;
  float r=length(q)/rad;
  float n=vn(q*1.35+seed*13.7)*0.55+vn(q*3.7+seed*5.1)*0.28+vn(q*9.0+seed)*0.10-0.46;   // irregular shoreline
  float edge=level*1.08-r+n*0.75;
  float mask=smoothstep(0.0,0.2,edge);
  float rim=smoothstep(-0.3,0.0,edge)*(1.0-mask);                                          // dark wet ground around the water
  float a=mask*mix(0.34,0.88,smoothstep(0.0,0.9,edge))*vis; float rimA=rim*0.36*min(1.0,level*1.6)*vis;
  if(a<0.01&&rimA<0.01) discard;
  vec3 dv=uCam-vW; float dist=length(dv); vec3 V=dist>1e-5?dv/dist:vec3(0.0,1.0,0.0);
  vec3 r1=ripple(vW.xz,uTime,3.1)*uPRain, r2=ripple(vW.xz+7.3,uTime*1.13,5.2)*uPRain;
  vec2 wob=vec2(sin(vW.x*3.1+uTime*0.9)+sin(vW.z*2.3-uTime*0.7),cos(vW.z*3.7+uTime*0.8)+cos(vW.x*2.9-uTime*1.1))*0.007;
  vec3 N=normalize(vec3((r1.x+r2.x)*0.6+wob.x,1.0,(r1.y+r2.y)*0.6+wob.y)); N=normalize(mix(vec3(0.0,1.0,0.0),N,smoothstep(70.0,8.0,dist)));
  float ndv=clamp(dot(N,V),0.0,1.0); float f1=1.0-ndv; float f2=f1*f1; float fr=mix(0.05,1.0,f2*f2);
  vec3 R=reflect(-V,N); R.y=abs(R.y)+0.02; R=normalize(R);
  vec3 refl; if(uMode>0.5&&uMode<1.5) refl=uFogColor; else if(uMode>1.5) refl=vec3(0.06,0.04,0.12); else refl=min(skyColor(R),vec3(2.2));
  vec3 base=vec3(0.03,0.055,0.07)*(0.35+uAmbient*0.9);
  vec3 col=mix(base,refl,clamp(fr*0.95+0.12,0.0,0.96));
  vec3 Hs=normalize(uSunDir+V); col+=uSunColor*pow(max(dot(N,Hs),0.0),mix(150.0,420.0,uUltra))*mix(0.8,2.0,uUltra)*(1.0-uRain*0.7);
  col+=refl*(r1.z+r2.z)*0.3*smoothstep(50.0,6.0,dist);
  vec3 outc=col; float alpha=a;
  if(rimA>a){ outc=vec3(0.015,0.025,0.035)*(0.4+uAmbient); alpha=rimA; }
  float f=smoothstep(uFogNear,uFogFar,dist); outc=mix(outc,uFogColor,f);
  gl_FragColor=vec4(outc,alpha*(1.0-f*0.5));
}`;
const DIR4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
class PuddleSystem {
  constructor(R) {
    this.R = R; this.NP = 128; this.CPP = 16; this.OUT = 76; this.t = 0; this.spawnAcc = 0; this.chk = 0; this.chkI = 0; this.splashAcc = 0; this.lastW = null; this.active = 0;
    const NC = this.NP * this.CPP, NV = NC * 4; this.pos = new Float32Array(NV * 3); this.dat = new Float32Array(NV * 4); this.st = new Float32Array(NV * 4);
    const idx = new Uint16Array(NC * 6); for (let i = 0; i < NC; i++) { const v = i * 4; idx.set([v, v + 1, v + 2, v, v + 2, v + 3], i * 6); }
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aData', new THREE.BufferAttribute(this.dat, 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aState', new THREE.BufferAttribute(this.st, 4).setUsage(THREE.DynamicDrawUsage)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.mat = new THREE.ShaderMaterial({ vertexShader: PUDDLE_VS, fragmentShader: PUDDLE_FS, uniforms: Object.assign({}, R.U, { uPRain: { value: 0 } }), transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = .5; this.mesh.visible = false; R.gTrans.add(this.mesh);
    this.pool = []; for (let i = 0; i < this.NP; i++) this.pool.push({ slot: i, on: false, cells: [], cx: 0, cz: 0, by: 0, top: 1, rad: 1, seed: 0, level: 0, cap: 1, fill: 1, dry: 1, vis: 1, acc: 0, dist: 0, dying: false });
  }
  clearSlot(p) { const a = p.slot * this.CPP * 4; this.pos.fill(0, a * 3, (a + this.CPP * 4) * 3); this.dat.fill(0, a * 4, (a + this.CPP * 4) * 4); this.st.fill(0, a * 4, (a + this.CPP * 4) * 4); p.on = false; p.cells.length = 0; this.active--; this.geo.attributes.position.needsUpdate = this.geo.attributes.aData.needsUpdate = this.geo.attributes.aState.needsUpdate = true; }
  reset() { for (const p of this.pool) if (p.on) this.clearSlot(p); this.active = 0; this.mesh.visible = false; }
  topOf(b) { return b.shape === 'path' ? .9375 : 1; }
  suitable(W, x, y, z) {
    const id = W.get(x, y, z); if (!id) return false; const b = BLOCKS[id]; if (!b || b.liquid || b.trans || b.cut || !b.op || (b.shape && b.shape !== 'path') || /wool|hay|leaves|snow|ice|sponge|farmland|carpet/.test(b.name)) return false;
    const a = W.get(x, y + 1, z); if (a) { const ab = BLOCKS[a]; if (!ab || !(ab.cross || ab.shape === 'cross')) return false; }
    if ((W.light(x, y + 1, z) >> 4) < 13) return false; const bi = W.biomeAt(x, z); return !(BI[bi] && BI[bi].snow);
  }
  trySpawn(W, px, pz, inten) {
    const ang = Math.random() * 6.2832, r = 5 + Math.sqrt(Math.random()) * (this.OUT - 8), x = Math.floor(px + Math.cos(ang) * r), z = Math.floor(pz + Math.sin(ang) * r);
    const c = W.chunk(x >> 4, z >> 4); if (!c || !c.ready) return; const y = c.hm[((z & 15) << 4) | (x & 15)]; if (y < 2 || !this.suitable(W, x, y, z)) return;
    let sum = 0, cnt = 0; for (let k = 0; k < 8; k++) { const a = k * .785, xx = Math.floor(x + .5 + Math.cos(a) * 3.5), zz = Math.floor(z + .5 + Math.sin(a) * 3.5), cc = W.chunk(xx >> 4, zz >> 4); if (cc && cc.ready) { sum += cc.hm[((zz & 15) << 4) | (xx & 15)]; cnt++; } }
    const low = cnt ? sum / cnt - y : 0; const sand = BLOCKS[W.get(x, y, z)].name.includes('sand') ? .45 : 1; if (Math.random() > Math.min(1, Math.max(.07, .3 + .3 * low)) * sand) return; // basins collect water
    for (const o of this.pool) if (o.on && !o.dying && Math.hypot(o.cx - x - .5, o.cz - z - .5) < o.rad + 1.4) return;
    const rad = .85 + Math.random() * Math.random() * 2.4 + Math.max(0, low) * .12, top = this.topOf(BLOCKS[W.get(x, y, z)]), cells = [[x, z]], seen = new Set([x + ',' + z]);
    for (let i = 0; i < cells.length && cells.length < this.CPP; i++) for (const [dx, dz] of DIR4) {
      const nx = cells[i][0] + dx, nz = cells[i][1] + dz, k = nx + ',' + nz; if (seen.has(k) || cells.length >= this.CPP) continue; seen.add(k);
      if (Math.hypot(nx - x, nz - z) > rad * 1.15 + .5 || !W.isLoaded(nx, nz) || !this.suitable(W, nx, y, nz) || this.topOf(BLOCKS[W.get(nx, y, nz)]) !== top) continue; cells.push([nx, nz]);
    }
    let p = this.pool.find(o => !o.on); if (!p) { let w = null; for (const o of this.pool) if (!w || o.level + (o.dist < 30 ? 1 : 0) < w.level + (w.dist < 30 ? 1 : 0)) w = o; if (!w || w.level > .5 && w.dist < 45) return; this.clearSlot(w); p = w; }
    let mx = 0, mz = 0; for (const c2 of cells) { mx += c2[0] + .5; mz += c2[1] + .5; } mx /= cells.length; mz /= cells.length;
    Object.assign(p, { on: true, cells, cx: mx + (Math.random() - .5) * .3, cz: mz + (Math.random() - .5) * .3, by: y, top, rad: Math.max(.8, Math.min(rad, Math.sqrt(cells.length) * .75 + .35)), seed: Math.random() * 100, level: 0, cap: Math.min(1, .55 + Math.max(0, low) * .12 + Math.random() * .35), fill: .7 + Math.random() * .6, dry: .75 + Math.random() * .6, vis: .78 + Math.random() * .22, acc: 0, dist: 0, dying: false });
    this.active++; this.writeGeo(p);
  }
  writeGeo(p) {
    const a = p.slot * this.CPP * 4, y = p.by + p.top + .012;
    for (let k = 0; k < this.CPP; k++) for (let v = 0; v < 4; v++) {
      const i = a + k * 4 + v; if (k >= p.cells.length) { this.pos.fill(0, i * 3, i * 3 + 3); this.dat.fill(0, i * 4, i * 4 + 4); continue; }
      const c = p.cells[k]; this.pos[i * 3] = c[0] + (v === 1 || v === 2 ? 1 : 0); this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = c[1] + (v >= 2 ? 1 : 0);
      this.dat[i * 4] = p.cx; this.dat[i * 4 + 1] = p.cz; this.dat[i * 4 + 2] = p.rad; this.dat[i * 4 + 3] = p.seed; this.st[i * 4] = p.level; this.st[i * 4 + 1] = p.vis;
    }
    const G2 = this.geo.attributes; G2.position.needsUpdate = G2.aData.needsUpdate = G2.aState.needsUpdate = true;
  }
  writeState(p) { const a = p.slot * this.CPP * 4, end = a + p.cells.length * 4; for (let i = a; i < end; i++) this.st[i * 4] = p.level; return [a * 4, end * 4]; }
  update(dt, ctx) {
    const R = this.R, W = ctx && ctx.world; this.t += dt; const rain = ctx ? ctx.rain || 0 : 0, inten = rain > .06 ? Math.min(1, rain) * (ctx.thunder ? 1 : .62) : 0; this.mat.uniforms.uPRain.value = inten;
    if (!W || W.dim !== 0) { if (this.active) this.reset(); return; } if (W !== this.lastW) { this.reset(); this.lastW = W; }
    if (!this.active && (inten <= .08 || R.cfgPuddles === false)) return;
    const px = ctx.px, pz = ctx.pz, maxActive = Math.floor(this.NP * (.3 + .7 * inten));
    if (inten > .08 && R.cfgPuddles !== false) { this.spawnAcc += dt * (2 + inten * 10); let tr = 0; while (this.spawnAcc >= 1 && tr++ < 8) { this.spawnAcc -= 1; if (this.active < maxActive || this.active < this.NP * .3) this.trySpawn(W, px, pz, inten); } this.spawnAcc = Math.min(this.spawnAcc, 4); }
    const dryBase = .0045 * (.45 + R.dayF * 1.25);
    let dirtyMin = Infinity, dirtyMax = -1;
    for (const p of this.pool) {
      if (!p.on) continue; p.dist = Math.hypot(p.cx - px, p.cz - pz); p.acc += dt; const interval = p.dist < 20 ? .033 : p.dist < 40 ? .12 : p.dist < 70 ? .4 : 1.2; if (p.acc < interval) continue; const h = p.acc; p.acc = 0;
      if (p.dist > this.OUT + 14) p.dying = true;
      if (inten > .05 && !p.dying) { const tgt = p.cap * (.4 + .6 * inten); p.level = p.level < tgt ? Math.min(tgt, p.level + h * (.004 + .012 * inten) * p.fill) : Math.max(tgt, p.level - h * .002); } else p.level -= h * (p.dying ? .3 : dryBase * p.dry);
      if (p.level <= 0) { this.clearSlot(p); continue; }
      const [s0, s1] = this.writeState(p); if (s0 < dirtyMin) dirtyMin = s0; if (s1 > dirtyMax) dirtyMax = s1;
    }
    if (dirtyMax > dirtyMin) {
      const attr = this.geo.attributes.aState;
      if (attr.updateRange) { attr.updateRange.offset = dirtyMin; attr.updateRange.count = dirtyMax - dirtyMin; }
      attr.needsUpdate = true;
    }
    this.chk += dt; if (this.chk > .35) { this.chk = 0; for (let n = 0; n < 6; n++) { const p = this.pool[this.chkI++ % this.NP]; if (!p.on || p.dying) continue; for (const c of p.cells) if (!W.isLoaded(c[0], c[1]) || !this.suitable(W, c[0], p.by, c[1])) { p.dying = true; break; } } }
    this.mesh.visible = this.active > 0;
    if (inten > .1 && this.active) { this.splashAcc += dt * inten * 22; let guard = 0; while (this.splashAcc >= 1 && guard++ < 6) { this.splashAcc -= 1; const p = this.pool[Math.random() * this.NP | 0]; if (!p.on || p.level < .3 || p.dist > 22) continue; const c = p.cells[Math.random() * p.cells.length | 0]; R.emit(c[0] + Math.random(), p.by + p.top + .03, c[1] + Math.random(), [.8, .9, 1], 2, 1.6, .035, .32, 10); } }
  }
}

class Renderer {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); this.gl = canvas;
    this.up = { mode: 'off', scale: 1, sharp: .5 }; this.upRT = null; this.OW = 1; this.OH = 1; this.wet = 0;
    this.upCaps = r.capabilities.isWebGL2 && (r.capabilities.maxTextureSize || 0) >= 2048 ? { ok: true, reason: '' } : { ok: false, reason: 'requires WebGL 2 with at least 2048px render targets' };
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(70, 1, 0.06, 700); this.scene.add(this.cam);
    this.gSolid = new THREE.Group(); this.gTrans = new THREE.Group(); this.gFx = new THREE.Group(); this.scene.add(this.gSolid, this.gTrans, this.gFx);
    const atlasCanvas = buildAtlas();
    this.atlas = new THREE.CanvasTexture(atlasCanvas); this.atlas.magFilter = THREE.NearestFilter; this.atlas.minFilter = THREE.NearestFilter; this.atlas.generateMipmaps = false;
    const aw = Math.max(16, atlasCanvas.width || 256), ah = Math.max(16, atlasCanvas.height || 256);
    this.fogN = 60; this.fogF = 120; this.preset = 'high'; this.P = PRESETS.high; this.shRT = null; this.shSize = 2048; this.postRT = null; this.W = 1; this.H = 1; this.time = 0;
    const V3 = (a, b, c) => new THREE.Vector3(a, b, c);
    this._camDir = V3(0, 0, -1);
    this._sunTmp = V3(0, 1, 0);
    this._sunProj = V3(0, 0, 0);
    this._shLd = V3(0, 1, 0);
    this._shUp = V3(0, 1, 0);
    this._shRight = V3(1, 0, 0);
    this._shUpv = V3(0, 1, 0);
    this._shCenter = V3(0, 0, 0);
    this._visSaved = [];
    this._cTop = [0, 0, 0]; this._cHor = [0, 0, 0]; this._cGray = [0, 0, 0]; this._cSun = [0, 0, 0]; this._cAmb = [0, 0, 0]; this._cCloud = [0, 0, 0];
    this.adaptExp = 1.05;
    this.U = {
      uAtlas: { value: this.atlas }, uAtlasTexel: { value: new THREE.Vector2(1 / aw, 1 / ah) }, uTileSize: { value: new THREE.Vector2(16 / aw, 16 / ah) },
      uTime: { value: 0 }, uWind: { value: 1 }, uUltra: { value: 0 }, uRain: { value: 0 }, uDay: { value: 1 },
      uFogColor: { value: V3(.6, .75, .95) }, uFogNear: { value: 60 }, uFogFar: { value: 120 }, uSunDir: { value: V3(0, 1, 0) }, uMoonDir: { value: V3(0, -1, 0) }, uSunColor: { value: V3(1, .95, .85) },
      uAmbient: { value: V3(1, 1, 1) }, uMin: { value: .06 }, uSunStr: { value: .25 }, uShadowMap: { value: null }, uShadowMat: { value: new THREE.Matrix4() }, uShadowOn: { value: 0 }, uShadowSize: { value: 2048 },
      uTintTex: { value: TINT_TEX }, uCam: { value: V3() }, uFlash: { value: 0 },
      uSkyTop: { value: V3(.3, .5, .9) }, uSkyHor: { value: V3(.7, .8, 1) }, uStars: { value: 0 }, uWave: { value: 1 }, uWaterCol: { value: V3(.07, .26, .42) },
      uMode: { value: 0 }, uUnder: { value: 0 }, uWet: { value: 0 },
    };
    const mkMat = (vs, fs, extra, o) => new THREE.ShaderMaterial(Object.assign({ vertexShader: vs, fragmentShader: fs, uniforms: Object.assign({}, this.U, extra || {}), extensions: { derivatives: true } }, o || {}));
    this.matSolid = mkMat(TERRAIN_VS, TERRAIN_FS, { uCutout: { value: 1 } });
    this.matTrans = mkMat(TERRAIN_VS, TERRAIN_FS, { uCutout: { value: 0 } }, { transparent: true, depthWrite: false });
    this.matWater = mkMat(WATER_VS, WATER_FS, {}, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
    // sky (rendered after opaque terrain at renderOrder 0.2 so hardware Early-Z skips volumetric clouds behind terrain)
    this.skyU = Object.assign({}, this.U, { uClouds: { value: 1 }, uCloudH: { value: 160 }, uCover: { value: .5 }, uCloudCol: { value: V3(1, 1, 1) } });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(450, 32, 16), new THREE.ShaderMaterial({ vertexShader: SKY_VS, fragmentShader: SKY_FS, uniforms: this.skyU, side: THREE.BackSide, depthWrite: false, depthTest: true }));
    this.sky.renderOrder = 0.2; this.sky.frustumCulled = false; this.scene.add(this.sky);
    // lights for entities
    this.amb = new THREE.AmbientLight(0xffffff, .7); this.dirL = new THREE.DirectionalLight(0xffffff, .5); this.scene.add(this.amb, this.dirL);
    // shadow cam & materials
    this.shCam = new THREE.OrthographicCamera(-40, 40, 40, -40, 1, 320);
    this.shMat = new THREE.MeshBasicMaterial({ colorWrite: false });
    this.shCutoutMat = new THREE.ShaderMaterial({
      vertexShader: SHADOW_CUTOUT_VS, fragmentShader: SHADOW_CUTOUT_FS,
      uniforms: { uAtlas: this.U.uAtlas, uTime: this.U.uTime, uWind: this.U.uWind },
      colorWrite: false,
    });
    this.shR = 40;
    // post-processing
    this.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.fsScene = new THREE.Scene(); this.fsScene.matrixWorldAutoUpdate = false;
    this.fsMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); this.fsMesh.frustumCulled = false; this.fsScene.add(this.fsMesh);
    this.brightMat = new THREE.ShaderMaterial({ vertexShader: FS_VS, fragmentShader: BRIGHT_FS, uniforms: { tIn: { value: null }, thr: { value: .85 } }, depthTest: false, depthWrite: false });
    this.blurMat = new THREE.ShaderMaterial({ vertexShader: FS_VS, fragmentShader: BLUR_FS, uniforms: { tIn: { value: null }, dir: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false });
    this.ssaoMat = new THREE.ShaderMaterial({ vertexShader: FS_VS, fragmentShader: SSAO_FS, uniforms: { tDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uNear: { value: .06 }, uFar: { value: 700 } }, depthTest: false, depthWrite: false });
    this.aoBlurMat = new THREE.ShaderMaterial({ vertexShader: FS_VS, fragmentShader: AOBLUR_FS, uniforms: { tIn: { value: null }, tDepth: { value: null }, dir: { value: new THREE.Vector2() }, uNear: { value: .06 }, uFar: { value: 700 } }, depthTest: false, depthWrite: false });
    this.compMat = new THREE.ShaderMaterial({
      vertexShader: FS_VS, fragmentShader: COMP_FS, depthTest: false, depthWrite: false,
      uniforms: {
        tScene: { value: null }, tBloom1: { value: null }, tBloom2: { value: null }, tBloom3: { value: null },
        tDepth: { value: null }, tAO: { value: null }, uRes: { value: new THREE.Vector2(1, 1) },
        uBloom: { value: .45 }, uSSAO: { value: 1 }, uRays: { value: 1 }, uTime: { value: 0 }, uUnder: { value: 0 },
        uSunPos: { value: new THREE.Vector2(.5, .5) }, uSunVis: { value: 0 }, uSunColor: this.U.uSunColor,
        uNear: { value: .06 }, uFar: { value: 700 }, uExposure: { value: 1 }, uFogColor: this.U.uFogColor, uDmg: { value: 0 }, uHasDepth: { value: 0 },
      }
    });
    this.easuMat = new THREE.ShaderMaterial({ vertexShader: FS_VS, fragmentShader: EASU_FS, uniforms: { tIn: { value: null }, uInSize: { value: new THREE.Vector2(1, 1) }, uOutSize: { value: new THREE.Vector2(1, 1) } }, depthTest: false, depthWrite: false });
    this.rcasMat = new THREE.ShaderMaterial({ vertexShader: FS_VS, fragmentShader: RCAS_FS, uniforms: { tIn: { value: null }, uTexel: { value: new THREE.Vector2(1, 1) }, uSharp: { value: .5 } }, depthTest: false, depthWrite: false });
    // fx objects
    this.sel = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)), new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: .75 })); this.sel.visible = false; this.sel.renderOrder = 3; this.gFx.add(this.sel);
    this.crackTex = []; for (let s = 0; s < 10; s++) { const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d'); const rr = rng32(99); g.fillStyle = 'rgba(0,0,0,.75)'; for (let i = 0; i < 6 + s * 9; i++) { const x = (rr() * 16) | 0, y = (rr() * 16) | 0; g.fillRect(x, y, 1 + (rr() < .3 ? 1 : 0), 1); } const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; this.crackTex.push(t); }
    this.crack = new THREE.Mesh(new THREE.BoxGeometry(1.01, 1.01, 1.01), new THREE.MeshBasicMaterial({ map: this.crackTex[0], transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); this.crack.visible = false; this.crack.renderOrder = 3; this.gFx.add(this.crack);
    this.initParticles(); this.initWeather(); this.initMotes(); this.initHand(); this.puddles = new PuddleSystem(this);
    this.dayF = 1; this.rainF = 0; this.flash = 0; this.under = false; this.dimMode = 0; this.sunDirV = V3(0, 1, 0);
  }
  /* ----- quality / size ----- */
  applyPreset(name) {
    this.preset = name; const P = this.P = PRESETS[name];
    this.U.uWind.value = P.wind; this.U.uWave.value = P.waves; this.U.uUltra.value = P.ultra ? 1 : 0;
    this.skyU.uClouds.value = (P.clouds && CFG.clouds) ? 1 : 0;
    const maxTex = this.r.capabilities.maxTextureSize || 2048;
    this.shSize = P.shadow ? Math.min(P.shadow, maxTex) : 1024;
    if (this.shRT) {
      if (this.shRT.depthTexture) this.shRT.depthTexture.dispose();
      this.shRT.dispose(); this.shRT = null; this.U.uShadowMap.value = null;
    }
    if (P.shadow) {
      const depthType = this.r.capabilities.isWebGL2 ? THREE.UnsignedIntType : THREE.UnsignedShortType;
      this.shRT = new THREE.WebGLRenderTarget(this.shSize, this.shSize, { depthBuffer: true, stencilBuffer: false });
      this.shRT.depthTexture = new THREE.DepthTexture(this.shSize, this.shSize, depthType);
      this.shRT.depthTexture.minFilter = THREE.NearestFilter; this.shRT.depthTexture.magFilter = THREE.NearestFilter;
      this.U.uShadowMap.value = this.shRT.depthTexture; this.U.uShadowSize.value = this.shSize;
      this.shR = P.ultra ? 46 : 36;
      this.shCam.left = -this.shR; this.shCam.right = this.shR; this.shCam.top = this.shR; this.shCam.bottom = -this.shR; this.shCam.updateProjectionMatrix();
    }
    this.U.uSunStr.value = P.ultra ? .68 : (P.shadow ? .55 : .22);
    this.resize();
  }
  setUpscale(mode, sharp) {
    const m = this.upCaps.ok && UPS[mode] ? mode : 'off'; this.up.sharp = clamp(sharp, 0, 1); if (m !== this.up.mode) { this.up.mode = m; this.up.scale = UPS[m]; this.resize(); }
  }
  upInfo() {
    if (!this.upCaps.ok) return 'Upscaling unavailable on this device: ' + this.upCaps.reason + '.';
    if (this.up.mode === 'off') return 'Native resolution — upscaler disabled. When enabled the method is an FSR 1.0-style spatial upscaler (EASU edge-adaptive scaling + RCAS sharpening). It uses no temporal history, so there is no ghosting.';
    return `Method: FSR 1.0-style spatial upscaler (EASU + RCAS, WebGL 2) · rendering ${this.W}×${this.H} → output ${this.OW}×${this.OH} (${Math.round(this.up.scale * 100)}% scale). HUD & text are drawn by the browser at full output resolution. DLSS / FSR 2+ / TAA are not available in WebGL.`;
  }
  runUpscale(src) {
    const r = this.r, e = this.easuMat.uniforms; e.tIn.value = src.texture; e.uInSize.value.set(src.width, src.height); e.uOutSize.value.set(this.OW, this.OH); this.fsMesh.material = this.easuMat;
    if (this.up.sharp > .01) { r.setRenderTarget(this.upRT.mid); r.render(this.fsScene, this.fsCam); const u = this.rcasMat.uniforms; u.tIn.value = this.upRT.mid.texture; u.uTexel.value.set(1 / this.OW, 1 / this.OH); u.uSharp.value = this.up.sharp; this.fsMesh.material = this.rcasMat; }
    r.setRenderTarget(null); r.render(this.fsScene, this.fsCam);
  }
  resize() {
    const upOn = this.up.mode !== 'off', nat = Math.min(window.devicePixelRatio || 1, 2); let ow, oh, w, h;
    if (upOn) { ow = Math.max(2, Math.floor(window.innerWidth * nat)); oh = Math.max(2, Math.floor(window.innerHeight * nat)); w = Math.max(2, Math.round(ow * this.up.scale)); h = Math.max(2, Math.round(oh * this.up.scale)); }
    else { const dpr = Math.min((window.devicePixelRatio || 1) * this.P.pr, 2); ow = w = Math.max(2, Math.floor(window.innerWidth * dpr)); oh = h = Math.max(2, Math.floor(window.innerHeight * dpr)); }
    this.r.setPixelRatio(1); this.r.setSize(ow, oh, false); this.OW = ow; this.OH = oh; this.W = w; this.H = h; this.cam.aspect = ow / oh; this.cam.updateProjectionMatrix();
    if (this.upRT) { this.upRT.lo.dispose(); this.upRT.mid.dispose(); this.upRT = null; }
    if (upOn) {
      const o = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, type: THREE.UnsignedByteType, depthBuffer: true, stencilBuffer: false };
      const lo = new THREE.WebGLRenderTarget(w, h, o); if (!this.P.post) lo.samples = 4; // MSAA at the internal resolution (post-FX presets use FXAA in the composite instead)
      this.upRT = { lo, mid: new THREE.WebGLRenderTarget(ow, oh, Object.assign({}, o, { depthBuffer: false })) };
    }
    if (this.postRT) {
      if (this.postRT.sc && this.postRT.sc.depthTexture) this.postRT.sc.depthTexture.dispose();
      for (const k in this.postRT) this.postRT[k].dispose();
      this.postRT = null;
      const u = this.compMat.uniforms; u.tScene.value = u.tDepth.value = u.tBloom1.value = u.tBloom2.value = u.tBloom3.value = u.tAO.value = null;
    }
    if (this.P.post) {
      const half = this.r.capabilities.isWebGL2 && !!(this.r.extensions.get('EXT_color_buffer_float') || this.r.extensions.get('EXT_color_buffer_half_float'));
      const depthOk = this.r.capabilities.isWebGL2 || !!this.r.extensions.get('WEBGL_depth_texture');
      const o = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, type: half ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: true, stencilBuffer: false };
      const bo = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, type: half ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false, stencilBuffer: false };
      const aoO = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, type: THREE.UnsignedByteType, depthBuffer: false, stencilBuffer: false };
      const sc = new THREE.WebGLRenderTarget(w, h, o);
      if (depthOk) {
        sc.depthTexture = new THREE.DepthTexture(w, h, this.r.capabilities.isWebGL2 ? THREE.UnsignedIntType : THREE.UnsignedShortType);
        sc.depthTexture.minFilter = THREE.NearestFilter; sc.depthTexture.magFilter = THREE.NearestFilter;
      }
      const mk = (d, opts = bo) => new THREE.WebGLRenderTarget(Math.max(2, w >> d), Math.max(2, h >> d), opts);
      this.postRT = { sc, a: mk(1), b: mk(1), c: mk(2), d: mk(2), e: mk(3), f: mk(3), ao1: mk(1, aoO), ao2: mk(1, aoO) };
    }
  }
  setWetState(w) { this.wet = w; this.U.uWet.value = w; if (this.puddles) this.puddles.reset(); }
  /* ----- chunks ----- */
  setChunk(c, g) {
    const old = c.meshes; if (old) for (const k in old) { if (old[k]) { old[k].parent.remove(old[k]); old[k].geometry.dispose(); } }
    const m = { solid: null, trans: null, water: null };
    const mkm = (geo, mat, grp, ro = 0) => { if (!geo) return null; const me = new THREE.Mesh(geo, mat); me.position.set(c.cx * 16, 0, c.cz * 16); me.matrixAutoUpdate = false; me.updateMatrix(); me.renderOrder = ro; grp.add(me); return me; };
    m.solid = mkm(g.solid, this.matSolid, this.gSolid, 0);
    m.water = mkm(g.water, this.matWater, this.gTrans, 1);
    m.trans = mkm(g.trans, this.matTrans, this.gTrans, 2);
    c.meshes = m;
  }
  removeChunk(c) { const old = c.meshes; if (old) for (const k in old) if (old[k]) { old[k].parent.remove(old[k]); old[k].geometry.dispose(); } c.meshes = null; }
  /* ----- sky & atmosphere ----- */
  updateSky(t, rain, thunder, dim, under, lava, dt) {
    this.time += dt; this.dimMode = dim; this.under = !!under; this.rainF = rain;
    { const inten = rain > .06 ? Math.min(1, rain) * (thunder ? 1 : .7) : 0, dayK = smooth(-.12, .22, Math.sin((t / 24000) * Math.PI * 2));
      if (dim !== 0) this.wet = 0; else if (inten > 0) this.wet = Math.min(1, this.wet + dt * (.02 + .05 * inten)); else this.wet = Math.max(0, this.wet - dt * (.0035 + .009 * dayK)); this.U.uWet.value = this.wet; }
    const U = this.U, ang = (t / 24000) * Math.PI * 2; const sun = this._sunTmp.set(Math.cos(ang), Math.sin(ang), .28).normalize(); const h = sun.y;
    const day = smooth(-.12, .22, h), sunset = Math.exp(-Math.pow(h / .17, 2)); this.sunDirV.copy(sun); this.dayF = day;
    const top = lerp3To(this._cTop, [.012, .016, .045], [.22, .42, .86], day);
    const hor = lerp3To(this._cHor, [.03, .04, .09], [.62, .78, .98], day);
    lerp3To(hor, hor, [1, .5, .24], sunset * .8 * (1 - rain * .7));
    lerp3To(top, top, [.5, .36, .55], sunset * .25);
    const gray = lerp3To(this._cGray, [.04, .045, .06], [.55, .58, .63], day);
    lerp3To(top, top, gray, rain * .85);
    lerp3To(hor, hor, [lerp(gray[0], .7, .4), lerp(gray[1], .72, .4), lerp(gray[2], .76, .4)], rain * .85);
    const sunCol = lerp3To(this._cSun, [1, .55, .3], [1, .95, .84], smooth(0, .4, h)); const sunI = day * (1 - rain * .75);
    const amb = lerp3To(this._cAmb, [.1, .13, .26], [1, 1, 1], day);
    lerp3To(amb, amb, [amb[0] * .75, amb[1] * .78, amb[2] * .85], rain * .6);
    lerp3To(amb, amb, [1, .88, .75], sunset * .35 * (day > .05 ? 1 : 0));
    let fogNear = this.fogN, fogFar = this.fogF, f0 = hor[0], f1 = hor[1], f2 = hor[2], mode = 0, minL = .05;
    if (dim === 1) { f0 = .22; f1 = .045; f2 = .03; top[0] = hor[0] = f0; top[1] = hor[1] = f1; top[2] = hor[2] = f2; amb[0] = .75; amb[1] = .5; amb[2] = .42; minL = .32; mode = 1; fogNear = 6; fogFar = Math.min(this.fogF, 110); }
    else if (dim === 2) { f0 = .05; f1 = .03; f2 = .08; amb[0] = .55; amb[1] = .5; amb[2] = .7; minL = .3; mode = 2; fogNear = this.fogF * .5; }
    if (under) { f0 = .06; f1 = .22; f2 = .4; fogNear = .5; fogFar = 22; }
    if (lava) { f0 = .7; f1 = .2; f2 = .03; fogNear = .2; fogFar = 3.5; }
    this.flash = Math.max(0, this.flash - dt * 2.2);
    U.uSunDir.value.copy(sun); U.uMoonDir.value.copy(sun).multiplyScalar(-1); U.uSunColor.value.set(sunCol[0] * sunI, sunCol[1] * sunI, sunCol[2] * sunI);
    U.uAmbient.value.set(amb[0], amb[1], amb[2]); U.uFogColor.value.set(f0, f1, f2); U.uFogNear.value = fogNear; U.uFogFar.value = fogFar; U.uMin.value = Math.max(minL, CFG.nightVision ? .5 : 0);
    U.uSkyTop.value.set(top[0], top[1], top[2]); U.uSkyHor.value.set(hor[0], hor[1], hor[2]); U.uStars.value = (dim === 0 ? (1 - day) * (1 - rain) : 0); U.uTime.value = this.time; U.uFlash.value = this.flash * .8;
    U.uMode.value = mode; U.uUnder.value = under ? 1 : 0; U.uRain.value = rain; U.uDay.value = day;
    const su = this.skyU; su.uCover.value = .55 - rain * .3;
    const cDay = lerp3To(this._cCloud, [1, 1, 1], [1, .75, .6], sunset * .6);
    lerp3To(cDay, [.12, .13, .2], cDay, day);
    su.uCloudCol.value.set(cDay[0], cDay[1], cDay[2]); if (rain > 0) su.uCloudCol.value.multiplyScalar(1 - rain * .4);
    this.amb.intensity = .55 + (dim === 0 ? .1 : .25); this.amb.color.setRGB(amb[0] * .9 + .1, amb[1] * .9 + .1, amb[2] * .9 + .1); this.dirL.intensity = .55 * sunI * (dim === 0 ? 1 : 0); this.dirL.position.copy(sun).multiplyScalar(50);
    this.entLight = dim === 0 ? lerp(.22, 1, day) * (1 - rain * .3) : (dim === 1 ? .8 : .7);
    const shOn = this.P.shadow && this.shRT && dim === 0 && h > .08 && !under; this.U.uShadowOn.value = shOn ? 1 : 0; this.shadowActive = !!shOn;
  }
  /* ----- frame ----- */
  render(dt, ctx) {
    const cam = this.cam, r = this.r; this.U.uCam.value.copy(cam.position); this.sky.position.copy(cam.position); this.skyU.uCam.value.copy(cam.position);
    this.updateWeather(dt, ctx); this.updateMotes(); this.updateHand(dt, ctx); this.puddles.update(dt, ctx);
    if (this.shadowActive && this.shRT) this.renderShadow();
    if (this.P.post && this.postRT) {
      const pr = this.postRT; r.setRenderTarget(pr.sc); r.clear(); r.render(this.scene, cam);
      const bl = (inp, out, dx, dy) => { this.blurMat.uniforms.tIn.value = inp.texture; this.blurMat.uniforms.dir.value.set(dx / out.width, dy / out.height); this.fsMesh.material = this.blurMat; r.setRenderTarget(out); r.render(this.fsScene, this.fsCam); };
      // 3-scale soft-knee bloom
      this.brightMat.uniforms.tIn.value = pr.sc.texture; this.brightMat.uniforms.thr.value = .98 + (1 - this.dayF) * .05; this.fsMesh.material = this.brightMat; r.setRenderTarget(pr.a); r.render(this.fsScene, this.fsCam);
      bl(pr.a, pr.b, 1, 0); bl(pr.b, pr.a, 0, 1);
      bl(pr.a, pr.c, 1, 0); bl(pr.c, pr.d, 0, 1); bl(pr.d, pr.c, 1, 0); bl(pr.c, pr.d, 0, 1);
      bl(pr.d, pr.e, 1, 0); bl(pr.e, pr.f, 0, 1); bl(pr.f, pr.e, 1, 0); bl(pr.e, pr.f, 0, 1);
      // half-res SSAO + separable bilateral edge-preserving blur
      const hasDepth = !!pr.sc.depthTexture;
      if (hasDepth) {
        const su = this.ssaoMat.uniforms; su.tDepth.value = pr.sc.depthTexture; su.uRes.value.set(pr.ao1.width, pr.ao1.height); su.uNear.value = cam.near; su.uFar.value = cam.far;
        this.fsMesh.material = this.ssaoMat; r.setRenderTarget(pr.ao1); r.render(this.fsScene, this.fsCam);
        const au = this.aoBlurMat.uniforms; au.tDepth.value = pr.sc.depthTexture; au.uNear.value = cam.near; au.uFar.value = cam.far;
        au.tIn.value = pr.ao1.texture; au.dir.value.set(1 / pr.ao2.width, 0); this.fsMesh.material = this.aoBlurMat; r.setRenderTarget(pr.ao2); r.render(this.fsScene, this.fsCam);
        au.tIn.value = pr.ao2.texture; au.dir.value.set(0, 1 / pr.ao1.height); this.fsMesh.material = this.aoBlurMat; r.setRenderTarget(pr.ao1); r.render(this.fsScene, this.fsCam);
      }
      // smooth eye adaptation (brighter in dark caves, balanced in sunlight)
      const localL = ctx && ctx.handLight !== undefined ? ctx.handLight : 1;
      const targetExp = this.dimMode === 0 ? lerp(1.22, 1.02, smooth(.18, .92, localL * (.35 + .65 * this.dayF))) : 1.12;
      this.adaptExp = lerp(this.adaptExp, targetExp, Math.min(1, dt * 1.8));
      // final composite
      const u = this.compMat.uniforms;
      u.tScene.value = pr.sc.texture; u.tDepth.value = pr.sc.depthTexture; u.tAO.value = pr.ao1.texture;
      u.tBloom1.value = pr.a.texture; u.tBloom2.value = pr.d.texture; u.tBloom3.value = pr.f.texture;
      u.uRes.value.set(this.W, this.H); u.uTime.value = this.time; u.uUnder.value = this.under ? 1 : 0; u.uNear.value = cam.near; u.uFar.value = cam.far;
      u.uSSAO.value = hasDepth ? 1 : 0; u.uHasDepth.value = hasDepth ? 1 : 0;
      u.uBloom.value = .24 + (1 - this.dayF) * .22; u.uExposure.value = this.adaptExp; u.uDmg.value = ctx ? ctx.dmg || 0 : 0;
      cam.getWorldDirection(this._camDir);
      const sunDot = this.sunDirV.dot(this._camDir);
      const sp = this._sunProj.copy(this.sunDirV).multiplyScalar(200).add(cam.position).project(cam);
      u.uSunPos.value.set(sp.x * .5 + .5, sp.y * .5 + .5);
      const sunFade = smooth(.05, .5, sunDot);
      u.uSunVis.value = (sunDot > .05 && sp.z < 1 && this.dayF > .04 && this.dimMode === 0 && !this.under) ? this.dayF * (1 - this.rainF * .85) * sunFade : 0;
      this.fsMesh.material = this.compMat; const ft = this.upRT ? this.upRT.lo : null; r.setRenderTarget(ft); r.render(this.fsScene, this.fsCam); this.renderHand(ft); if (this.upRT) this.runUpscale(this.upRT.lo);
    } else { const ft = this.upRT ? this.upRT.lo : null; r.setRenderTarget(ft); r.render(this.scene, cam); this.renderHand(ft); if (this.upRT) this.runUpscale(this.upRT.lo); }
  }
  renderShadow() {
    const r = this.r, cam = this.shCam, R = this.shR, S = this.shSize;
    const ld = this._shLd.copy(this.sunDirV).normalize();
    const up = Math.abs(ld.y) > .95 ? this._shUp.set(1, 0, 0) : this._shUp.set(0, 1, 0);
    const right = this._shRight.crossVectors(ld, up).normalize();
    const upv = this._shUpv.crossVectors(right, ld).normalize();
    const c = this.cam.position, tex = 2 * R / S;
    const a = Math.round(c.dot(right) / tex) * tex, b = Math.round(c.dot(upv) / tex) * tex, dd = c.dot(ld);
    const center = this._shCenter.set(0, 0, 0).addScaledVector(right, a).addScaledVector(upv, b).addScaledVector(ld, dd);
    cam.position.copy(center).addScaledVector(ld, 160); cam.up.copy(upv); cam.lookAt(center); cam.updateMatrixWorld(true);
    this.U.uShadowMat.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    if (this.P.ultra) {
      const ch = this.scene.children, saved = this._visSaved, handVis = this.hand ? this.hand.visible : false;
      saved.length = ch.length;
      for (let i = 0; i < ch.length; i++) saved[i] = ch[i].visible;
      if (this.hand) this.hand.visible = false;
      r.setRenderTarget(this.shRT); r.clear(false, true, false);
      const prevAC = r.autoClear; r.autoClear = false;
      // Pass 1: terrain chunks with alpha-cutout & wind sway (dappled leaf shadows)
      for (let i = 0; i < ch.length; i++) ch[i].visible = (ch[i] === this.gSolid) && saved[i];
      this.scene.overrideMaterial = this.shCutoutMat; r.render(this.scene, cam);
      // Pass 2: dynamic entities into the same shadow depth buffer
      for (let i = 0; i < ch.length; i++) { const o = ch[i]; ch[i].visible = saved[i] && o !== this.gSolid && o !== this.gTrans && o !== this.gFx && o !== this.sky; }
      this.scene.overrideMaterial = this.shMat; r.render(this.scene, cam);
      this.scene.overrideMaterial = null; r.autoClear = prevAC;
      for (let i = 0; i < ch.length; i++) ch[i].visible = saved[i];
      if (this.hand) this.hand.visible = handVis;
      r.setRenderTarget(null);
    } else {
      const vis0 = this.gTrans.visible, vis1 = this.gFx.visible, vis2 = this.sky.visible;
      this.gTrans.visible = false; this.gFx.visible = false; this.sky.visible = false; if (this.hand) this.hand.visible = false;
      this.scene.overrideMaterial = this.shMat; r.setRenderTarget(this.shRT); r.clear(false, true, false); r.render(this.scene, cam); this.scene.overrideMaterial = null;
      this.gTrans.visible = vis0; this.gFx.visible = vis1; this.sky.visible = vis2; if (this.hand) this.hand.visible = true; r.setRenderTarget(null);
    }
  }
  /* ----- selection / crack ----- */
  setSelection(sel, world) {
    if (!sel) { this.sel.visible = false; return; } const id = world.get(sel.x, sel.y, sel.z), b = BLOCKS[id]; if (!b) { this.sel.visible = false; return; }
    let box = [0, 0, 0, 1, 1, 1]; if (b.shape && !b.liquid) { const bs = shapeBoxes(b, world.getMeta(sel.x, sel.y, sel.z), (dx, dy, dz) => BLOCKS[world.get(sel.x + dx, sel.y + dy, sel.z + dz)], false); if (bs.length) { box = bs[0].slice(); for (const q of bs) { box[0] = Math.min(box[0], q[0]); box[1] = Math.min(box[1], q[1]); box[2] = Math.min(box[2], q[2]); box[3] = Math.max(box[3], q[3]); box[4] = Math.max(box[4], q[4]); box[5] = Math.max(box[5], q[5]); } } else box = [.25, 0, .25, .75, .8, .75]; }
    this.sel.visible = true; this.sel.scale.set((box[3] - box[0]) / 1, (box[4] - box[1]) / 1, (box[5] - box[2]) / 1); this.sel.position.set(sel.x + (box[0] + box[3]) / 2, sel.y + (box[1] + box[4]) / 2, sel.z + (box[2] + box[5]) / 2);
    this.crack.scale.copy(this.sel.scale); this.crack.position.copy(this.sel.position);
  }
  setCrack(stage) { if (stage < 0) { this.crack.visible = false; return; } this.crack.visible = true; this.crack.material.map = this.crackTex[Math.min(9, stage)]; this.crack.material.needsUpdate = true; }
  /* ----- ambient atmospheric motes (Ultra) ----- */
  initMotes() {
    const N = 220, pos = new Float32Array(N * 3), seed = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) {
      seed[i * 4] = Math.random() * 26; seed[i * 4 + 1] = Math.random() * 14; seed[i * 4 + 2] = Math.random() * 26; seed[i * 4 + 3] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    this.moteMat = new THREE.ShaderMaterial({
      vertexShader: MOTES_VS, fragmentShader: MOTES_FS,
      uniforms: {
        uCam: this.U.uCam, uTime: this.U.uTime, uMode: this.U.uMode, uUnder: this.U.uUnder, uDay: this.U.uDay,
        uColor: { value: new THREE.Vector3(1, .95, .75) }, uOpacity: { value: .45 }, uSize: { value: 26 },
      },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.motes = new THREE.Points(geo, this.moteMat);
    this.motes.frustumCulled = false; this.motes.visible = false; this.motes.renderOrder = 3;
    this.gFx.add(this.motes);
  }
  updateMotes() {
    const on = !!(this.P.ultra && CFG.particles);
    this.motes.visible = on; if (!on) return;
    const u = this.moteMat.uniforms;
    if (this.dimMode === 1) { u.uColor.value.set(1.2, .45, .12); u.uOpacity.value = .78; u.uSize.value = 34; }
    else if (this.dimMode === 2) { u.uColor.value.set(.78, .48, 1.15); u.uOpacity.value = .68; u.uSize.value = 30; }
    else if (this.under) { u.uColor.value.set(.55, .92, 1.0); u.uOpacity.value = .42; u.uSize.value = 24; }
    else if (this.dayF < .45) { u.uColor.value.set(.78, 1.15, .38); u.uOpacity.value = .75 * (1 - this.rainF * .85); u.uSize.value = 36; }
    else { u.uColor.value.set(1.05, .92, .62); u.uOpacity.value = .16 * (1 - this.rainF * .9); u.uSize.value = 20; }
  }
  /* ----- particles (single InstancedMesh = 1 draw call) ----- */
  initParticles() {
    const N = 320;
    this.parts = []; this.partCol = new Float32Array(N * 3); this.partAlpha = new Float32Array(N);
    this._pObj = new THREE.Object3D(); this.activeParts = 0;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.setAttribute('aColor', new THREE.InstancedBufferAttribute(this.partCol, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAlpha', new THREE.InstancedBufferAttribute(this.partAlpha, 1).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({ vertexShader: PART_VS, fragmentShader: PART_FS, transparent: true });
    this.partMesh = new THREE.InstancedMesh(geo, mat, N);
    this.partMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.partMesh.frustumCulled = false; this.partMesh.renderOrder = 3; this.partMesh.visible = false; this.partMesh.count = 0;
    this.gFx.add(this.partMesh);
    for (let i = 0; i < N; i++) {
      this._pObj.scale.set(0, 0, 0); this._pObj.updateMatrix(); this.partMesh.setMatrixAt(i, this._pObj.matrix);
      this.parts.push({ life: 0, x: 0, y: 0, z: 0, rx: 0, s: 0, vx: 0, vy: 0, vz: 0, g: 1, max: 1 });
    }
    this.pi = 0;
  }
  emit(x, y, z, col, n, spd = 2, size = .1, life = .8, grav = 14) {
    if (!CFG.particles) return;
    const N = this.parts.length, o = this._pObj;
    for (let i = 0; i < n; i++) {
      const idx = this.pi++ % N, p = this.parts[idx];
      if (p.life <= 0) this.activeParts++;
      p.life = p.max = life * (.6 + Math.random() * .8);
      p.vx = (Math.random() - .5) * spd; p.vy = Math.random() * spd * .8; p.vz = (Math.random() - .5) * spd; p.g = grav;
      p.x = x + (Math.random() - .5) * .5; p.y = y + (Math.random() - .5) * .5; p.z = z + (Math.random() - .5) * .5;
      p.rx = 0; p.s = size * (.6 + Math.random() * .8);
      this.partCol[idx * 3] = col[0] * (.8 + Math.random() * .4);
      this.partCol[idx * 3 + 1] = col[1] * (.8 + Math.random() * .4);
      this.partCol[idx * 3 + 2] = col[2] * (.8 + Math.random() * .4);
      this.partAlpha[idx] = 1;
      o.position.set(p.x, p.y, p.z); o.rotation.set(0, 0, 0); o.scale.set(p.s, p.s, p.s); o.updateMatrix();
      this.partMesh.setMatrixAt(idx, o.matrix);
      if (idx + 1 > this.partMesh.count) this.partMesh.count = idx + 1;
    }
    const g = this.partMesh.geometry;
    g.attributes.aColor.needsUpdate = true; g.attributes.aAlpha.needsUpdate = true;
    this.partMesh.instanceMatrix.needsUpdate = true; this.partMesh.visible = true;
  }
  emitBlock(x, y, z, id, n = 12) { this.emit(x + .5, y + .5, z + .5, blockColor(id), n, 4, .12, .9); }
  updateParticles(dt) {
    if (!this.activeParts) return;
    const o = this._pObj, N = this.parts.length;
    let maxSlot = -1;
    for (let i = 0; i < N; i++) {
      const p = this.parts[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        this.activeParts--; this.partAlpha[i] = 0;
        o.scale.set(0, 0, 0); o.updateMatrix(); this.partMesh.setMatrixAt(i, o.matrix);
        continue;
      }
      maxSlot = i;
      p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += dt * 4;
      this.partAlpha[i] = Math.min(1, p.life / p.max * 2);
      o.position.set(p.x, p.y, p.z); o.rotation.set(p.rx, 0, 0); o.scale.set(p.s, p.s, p.s); o.updateMatrix();
      this.partMesh.setMatrixAt(i, o.matrix);
    }
    this.partMesh.count = maxSlot + 1;
    this.partMesh.visible = this.activeParts > 0;
    this.partMesh.geometry.attributes.aAlpha.needsUpdate = true;
    this.partMesh.instanceMatrix.needsUpdate = true;
  }
  /* ----- weather (GPU-driven) ----- */
  initWeather() {
    const N = 900;
    const rainSeed = new Float32Array(N * 8), snowSeed = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) {
      const sx = Math.random() * 30 - 15, sy = Math.random() * 22, sz = Math.random() * 30 - 15;
      rainSeed[i * 8] = sx; rainSeed[i * 8 + 1] = sy; rainSeed[i * 8 + 2] = sz; rainSeed[i * 8 + 3] = 0;
      rainSeed[i * 8 + 4] = sx; rainSeed[i * 8 + 5] = sy; rainSeed[i * 8 + 6] = sz; rainSeed[i * 8 + 7] = 1;
      snowSeed[i * 4] = sx; snowSeed[i * 4 + 1] = sy; snowSeed[i * 4 + 2] = sz; snowSeed[i * 4 + 3] = i;
    }
    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
    this.rainGeo.setAttribute('aSeed', new THREE.BufferAttribute(rainSeed, 4));
    this.rainMat = new THREE.ShaderMaterial({ vertexShader: RAIN_VS, fragmentShader: RAIN_FS, uniforms: { uCam: this.U.uCam, uTime: this.U.uTime, uOpacity: { value: .45 } }, transparent: true, depthWrite: false });
    this.rain = new THREE.LineSegments(this.rainGeo, this.rainMat); this.rain.frustumCulled = false; this.rain.visible = false; this.rain.renderOrder = 3; this.gFx.add(this.rain);

    this.snowGeo = new THREE.BufferGeometry();
    this.snowGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    this.snowGeo.setAttribute('aSeed', new THREE.BufferAttribute(snowSeed, 4));
    this.snowMat = new THREE.ShaderMaterial({ vertexShader: SNOW_VS, fragmentShader: SNOW_FS, uniforms: { uCam: this.U.uCam, uTime: this.U.uTime, uScale: { value: 45 } }, transparent: true, depthWrite: false });
    this.snow = new THREE.Points(this.snowGeo, this.snowMat); this.snow.frustumCulled = false; this.snow.visible = false; this.snow.renderOrder = 3; this.gFx.add(this.snow);

    this.bolt = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xeeeeff })); this.bolt.visible = false; this.bolt.frustumCulled = false; this.bolt.renderOrder = 3; this.gFx.add(this.bolt); this.boltT = 0;
  }
  updateWeather(dt, ctx) {
    const rain = ctx ? ctx.rain : 0, snowy = ctx ? ctx.snowy : false; this.rainF = rain;
    const on = rain > .05 && this.dimMode === 0 && !this.under;
    this.rain.visible = on && !snowy; this.snow.visible = on && snowy;
    if (on && !snowy) this.rainMat.uniforms.uOpacity.value = .15 + rain * .4;
    if (on && snowy) this.snowMat.uniforms.uScale.value = this.H * .065;
    if (this.boltT > 0) { this.boltT -= dt; if (this.boltT <= 0) this.bolt.visible = false; }
  }
  lightning(x, z) {
    const pts = []; let px = x, pz = z; for (let y = 140; y > 20; y -= 8) { pts.push(new THREE.Vector3(px, y, pz)); px += (Math.random() - .5) * 8; pz += (Math.random() - .5) * 8; }
    this.bolt.geometry.dispose(); this.bolt.geometry = new THREE.BufferGeometry().setFromPoints(pts); this.bolt.visible = true; this.boltT = .25; this.flash = 1;
  }
  /* ----- held item (3D, first person) ----- */
  initHand() {
    this.handScene = new THREE.Scene(); this.handCam = new THREE.PerspectiveCamera(58, 1.6, .02, 8); this.handScene.add(this.handCam);
    this.hand = new THREE.Group(); this.handScene.add(this.hand); this.handOn = true; this.heldCache = new Map();
    this.handItem = -1; this.pendItem = 0; this.swing = 0; this.handMats = [];
    this.hb = { ph: 0, amt: 0, sx: 0, sy: 0, ya: null, pa: null, land: 0, landAmt: 0, fv: 0, wasGround: true, peakVy: 0, low: 1, bowK: 0, eatK: 0, t: 0 };
    const L = new THREE.Vector3(.35, .8, .5).normalize();
    const shadedBox = (w, h, d, col) => {
      const g = new THREE.BoxGeometry(w, h, d), n = g.attributes.normal, ca = new Float32Array(n.count * 3);
      for (let i = 0; i < n.count; i++) { const k = .5 + .5 * Math.max(0, n.getX(i) * L.x + n.getY(i) * L.y + n.getZ(i) * L.z); ca[i * 3] = ca[i * 3 + 1] = ca[i * 3 + 2] = k; }
      g.setAttribute('color', new THREE.BufferAttribute(ca, 3)); const m = new THREE.MeshBasicMaterial({ color: col, vertexColors: true }); m.userData.base = new THREE.Color(col); this.handMats.push(m); return new THREE.Mesh(g, m);
    };
    this.pose = new THREE.Group(); this.hand.add(this.pose);
    this.arm = new THREE.Group(); this.pose.add(this.arm);
    const skin = shadedBox(.17, .17, .26, 0xc58c64), cuff = shadedBox(.2, .2, .1, 0x2f64a8), sleeve = shadedBox(.21, .21, .9, 0x3a7ec2);
    skin.position.z = .02; cuff.position.z = .2; sleeve.position.z = .7; this.arm.add(skin, cuff, sleeve); this.arm.rotation.set(.62, .3, .04); this.arm.rotation.order = 'YXZ';
    this.holder = new THREE.Group(); this.pose.add(this.holder);
    this.itemMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }); this.blockMat = new THREE.MeshBasicMaterial({ map: this.atlas, vertexColors: true, alphaTest: .45 });
    this.itemMat.userData.base = new THREE.Color(1, 1, 1); this.blockMat.userData.base = new THREE.Color(1, 1, 1); this.handMats.push(this.itemMat, this.blockMat);
    this.heldMesh = null; this.kind = 'empty';
  }
  heldGeometry(id) {
    if (this.heldCache.has(id)) return this.heldCache.get(id);
    const it = ITEMS[id], b = it && it.block ? BLOCKS[it.block] : null; let res;
    if (b && !FLATSHAPES.has(b.shape)) {
      const g = new THREE.BoxGeometry(1, b.shape === 'slab' ? .5 : 1, 1), uv = g.attributes.uv, col = new Float32Array(uv.count * 3), shadeF = [.8, .66, 1, .5, .9, .72];
      const tn = b.tint === 'grass' ? TINTC3[1] : b.tint ? TINTC3[2] : null;
      for (let f = 0; f < 6; f++) {
        const ti = (f === 4 && b.frontI !== undefined && b.fm === 'h') ? b.frontI : b.tx[f], T0 = tileUV(ti), t = tn && (b.tint !== 'grass' || f === 2) ? tn : [1, 1, 1];
        for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, T0[0] + uv.getX(i) * T0[2], T0[1] + uv.getY(i) * T0[3]); col[i * 3] = t[0] * shadeF[f]; col[i * 3 + 1] = t[1] * shadeF[f]; col[i * 3 + 2] = t[2] * shadeF[f]; }
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); res = { geo: g, kind: 'block', mat: this.blockMat };
    } else {
      const ti = TEXIDX[(b && b.icon) || it.icon || it.tex || it.name] ?? (b ? b.tx[4] : 0), tool = !!it.tool, pivot = tool ? [2, 14] : [8, 8], tint = b && b.tint ? TINTC3[2] : null;
      const d = ATLAS_CV.getContext('2d').getImageData((ti % AC) * 16, Math.floor(ti / AC) * 16, 16, 16).data, op = (x, y) => x >= 0 && x < 16 && y >= 0 && y < 16 && d[(y * 16 + x) * 4 + 3] > 40;
      const P = [], C = [], I = []; let n = 0; const s = 1 / 16, hz = s * .75;
      const quad = (v, c, k) => { for (const q of v) { P.push(q[0], q[1], q[2]); C.push(c[0] * k, c[1] * k, c[2] * k); } I.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; };
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        if (!op(x, y)) continue; const o = (y * 16 + x) * 4, c = [d[o] / 255 * (tint ? tint[0] : 1), d[o + 1] / 255 * (tint ? tint[1] : 1), d[o + 2] / 255 * (tint ? tint[2] : 1)];
        const x0 = (x - pivot[0]) * s, x1 = x0 + s, y1 = (pivot[1] - y) * s, y0 = y1 - s;
        quad([[x0, y0, hz], [x1, y0, hz], [x1, y1, hz], [x0, y1, hz]], c, 1); quad([[x1, y0, -hz], [x0, y0, -hz], [x0, y1, -hz], [x1, y1, -hz]], c, .74);
        if (!op(x - 1, y)) quad([[x0, y0, -hz], [x0, y0, hz], [x0, y1, hz], [x0, y1, -hz]], c, .62); if (!op(x + 1, y)) quad([[x1, y0, hz], [x1, y0, -hz], [x1, y1, -hz], [x1, y1, hz]], c, .62);
        if (!op(x, y - 1)) quad([[x0, y1, hz], [x1, y1, hz], [x1, y1, -hz], [x0, y1, -hz]], c, .92); if (!op(x, y + 1)) quad([[x0, y0, -hz], [x1, y0, -hz], [x1, y0, hz], [x0, y0, hz]], c, .5);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(C), 3)); g.setIndex(I);
      res = { geo: g, kind: tool ? 'tool' : 'item', mat: this.itemMat };
    }
    this.heldCache.set(id, res); return res;
  }
  setHeld(id) { id = id || 0; this.pendItem = id; if (this.handItem === -1) { this.swapHeld(id); this.hb.low = 1; } }
  swapHeld(id) {
    if (this.heldMesh) { this.holder.remove(this.heldMesh); this.heldMesh = null; }
    this.handItem = id; if (!id || !ITEMS[id]) { this.kind = 'empty'; return; }
    const h = this.heldGeometry(id); this.kind = h.kind; this.heldMesh = new THREE.Mesh(h.geo, h.mat); this.holder.add(this.heldMesh);
    const T = { block: { s: .36, p: [.02, -.04, -.1], r: [.1, -.75, .0] }, tool: { s: .92, p: [.02, .02, -.04], r: [-.1, -.5, .62] }, item: { s: .62, p: [.0, .08, -.1], r: [-.05, -.55, .22] } }[h.kind];
    this.holder.scale.setScalar(T.s); this.holder.position.set(T.p[0], T.p[1], T.p[2]); this.holder.rotation.set(T.r[0], T.r[1], T.r[2]); this.holder.userData.rest = T;
    if (ITEMS[id].tool && ITEMS[id].tool.type === 'bow') { this.holder.rotation.set(0, -.2, -.2); }
  }
  updateHand(dt, ctx) {
    const H = this.hb, c = ctx || {}, l = c.handLight !== undefined ? c.handLight : 1; H.t += dt;
    const target = this.pendItem !== this.handItem ? 1 : 0; H.low += (target - H.low) * Math.min(1, dt * (target ? 22 : 12)); if (target && H.low > .94) this.swapHeld(this.pendItem);
    const sw = this.swing > 0 ? Math.sin((1 - this.swing) * Math.PI) : 0; if (this.swing > 0) this.swing = Math.max(0, this.swing - dt * 4.2);
    const moving = !!c.moving && (c.onGround !== false || c.inWater), sp = c.sprint ? 1.45 : 1; H.amt += ((moving && CFG.bob ? 1 : 0) - H.amt) * Math.min(1, dt * 8); H.ph += dt * (c.sprint ? 13 : 9.5) * (moving ? 1 : .25);
    const bobX = Math.sin(H.ph) * .017 * H.amt * sp, bobY = -Math.abs(Math.cos(H.ph)) * .017 * H.amt * sp, bobR = Math.sin(H.ph) * .02 * H.amt * sp;
    if (H.ya === null) { H.ya = c.yaw || 0; H.pa = c.pitch || 0; } let dy = (c.yaw || 0) - H.ya; if (dy > Math.PI) dy -= 6.2832; if (dy < -Math.PI) dy += 6.2832; const dp = (c.pitch || 0) - H.pa; H.ya = c.yaw || 0; H.pa = c.pitch || 0;
    const dec = Math.exp(-dt * 8); H.sx = clamp(H.sx * dec + dy * .8, -.11, .11); H.sy = clamp(H.sy * dec - dp * .8, -.09, .09);
    const vy = c.vy || 0, g = c.onGround !== false; H.fv += (clamp(vy, -22, 12) * -.0042 - H.fv) * Math.min(1, dt * 9); if (!g) H.peakVy = Math.min(H.peakVy, vy); if (g && !H.wasGround) { H.land = 1; H.landAmt = clamp(-H.peakVy / 14, .15, 1); } if (g) H.peakVy = 0; H.wasGround = g; H.land = Math.max(0, H.land - dt * 3.2);
    const landOff = -Math.sin(H.land * Math.PI) * .05 * H.landAmt;
    H.eatK += ((c.eating ? 1 : 0) - H.eatK) * Math.min(1, dt * 9); H.bowK += ((c.bow > .05 ? 1 : 0) - H.bowK) * Math.min(1, dt * 12);
    const eat = H.eatK, shake = Math.sin(H.t * 24) * .012 * eat, isBlock = this.kind === 'block';
    this.pose.position.set(.34 + bobX + H.sx + shake - sw * (isBlock ? .02 : .24) - eat * .22 - H.bowK * .1, -.31 + bobY + H.sy + H.fv + landOff - H.low * .5 + sw * (isBlock ? -.07 : -.2) + eat * (.2 + Math.sin(H.t * 12) * .012) - H.bowK * .02, -.66 + sw * (isBlock ? -.25 : -.2) + eat * .16 + H.bowK * .1);
    this.pose.rotation.set(sw * (isBlock ? -.35 : -1.05) + H.low * .75 + eat * .55 + H.sy * 1.5, H.sx * 1.4 + sw * -.3 - eat * .3, bobR + sw * (isBlock ? 0 : .5) + eat * .35 - H.sx * .8);
    if (this.kind === 'empty') { this.pose.rotation.x += -sw * .25; }
    for (const m of this.handMats) m.color.copy(m.userData.base).multiplyScalar(l);
  }
  renderHand(target) {
    if (!this.handOn || !this.hand) return; const r = this.r, ac = r.autoClear; this.handCam.aspect = this.OW / this.OH; this.handCam.updateProjectionMatrix();
    r.setRenderTarget(target); r.autoClear = false; r.clearDepth(); r.render(this.handScene, this.handCam); r.autoClear = ac;
  }
}

// Keep the renderer reachable when this file is loaded as an ES module.
if (typeof globalThis !== 'undefined') globalThis.Renderer = Renderer;
