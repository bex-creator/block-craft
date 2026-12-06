'use strict';
/* =====================================================================
   RENDERER: shaders (terrain / water / sky / volumetric clouds),
   alpha-cutout soft shadow map, bilateral SSAO + FXAA + god rays post-FX,
   FSR-style EASU + RCAS upscaling, atmospheric motes, particles, weather,
   selection box, crack overlay, held item
   ===================================================================== */
const PRESETS = {
  low: { rd: 4, shadow: 0, post: 0, clouds: 0, pr: .75, wind: 0, waves: 0, ultra: 0 },
  medium: { rd: 6, shadow: 0, post: 0, clouds: 1, pr: 1, wind: 0, waves: 1, ultra: 0 },
  high: { rd: 8, shadow: 1024, post: 0, clouds: 1, pr: 1, wind: 1, waves: 1, ultra: 0 },
  ultra: { rd: 10, shadow: 3072, post: 1, clouds: 1, pr: 1.25, wind: 1, waves: 1, ultra: 1 },
};

const UPSCALE_MODES = {
  off: { scale: 1.00, sharp: 0.00 },
  ultraQuality: { scale: 0.77, sharp: 0.65 },
  quality: { scale: 0.67, sharp: 0.75 },
  balanced: { scale: 0.59, sharp: 0.82 },
  performance: { scale: 0.50, sharp: 0.90 },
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
    float horBand=pow(1.0-h,4.0);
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
    for(int i=0;i<12;i++){
      float fi=float(i);
      float r=sqrt((fi+0.5)/12.0)*rad;
      float a=fi*2.39996323+rot;
      vec2 suv=clamp(p.xy+vec2(cos(a),sin(a))*r,0.0,1.0);
      float d=texture2D(uShadowMap,suv).r;
      s+=(p.z-bias>d)?0.0:1.0;
    }
    s/=12.0;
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
uniform vec3 uTints[16]; uniform float uCutout; uniform vec3 uCam; uniform float uFlash;
uniform float uUltra; uniform float uRain; uniform float uDay; uniform float uMode; uniform float uUnder;
uniform float uTime; uniform vec2 uAtlasTexel; uniform vec2 uTileSize;
varying vec2 vUv; varying vec4 vL; varying vec3 vW; varying float vSway;

float hash21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float vnoise2(vec2 p){
  vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash21(i),hash21(i+vec2(1.0,0.0)),f.x),mix(hash21(i+vec2(0.0,1.0)),hash21(i+vec2(1.0,1.0)),f.x),f.y);
}
float caustics(vec2 p, float t){
  float c1=sin(p.x*2.4+t*1.6+sin(p.y*2.1-t*1.2));
  float c2=sin(p.y*2.8-t*1.4+cos(p.x*2.3+t*1.5));
  float v=abs(c1+c2)*0.5;
  return pow(clamp(1.0-v,0.0,1.0),3.0);
}
void main(){
  vec4 t=texture2D(uAtlas,vUv); if(uCutout>0.5&&t.a<0.5) discard;
  float sky=max(vL.x,0.0), blk=max(vL.y,0.0), ao=vL.z;
  float ti=floor(vL.w*15.0+0.5); vec3 col=t.rgb;
  if(ti>0.5){
    float part=ti>7.5?1.0:0.0;
    vec3 tc=uTints[int(clamp(ti-part*7.0,0.0,15.0))];
    float m=part>0.5?step(t.r+0.001,t.g):1.0;
    col*=mix(vec3(1.0),tc,m);
  }
  vec3 dv=uCam-vW; float dist=length(dv); vec3 V=dist>1e-5?dv/dist:vec3(0.0,1.0,0.0);
  vec3 dp1=dFdx(vW), dp2=dFdy(vW);
  vec3 cr=cross(dp1,dp2);
  vec3 ng=length(cr)>1e-6?normalize(cr):vec3(0.0,1.0,0.0);
  vec3 n=ng;
  float wet=0.0, puddle=0.0;

  if(uUltra>0.5){
    float bumpFade=smoothstep(26.0,3.5,dist)*(1.0-vSway*0.85);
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
      n=normalize(ng-(T*(hR-hL)+B*(hU-hD))*(1.15*bumpFade));
    }
    if(uRain>0.02&&uMode<0.5&&uUnder<0.5){
      float skyExp=smoothstep(0.68,0.92,sky);
      wet=uRain*skyExp*smoothstep(0.15,0.65,ng.y);
      if(wet>0.01&&ng.y>0.65){
        float pn=vnoise2(vW.xz*0.32)*0.65+vnoise2(vW.xz*0.95)*0.35;
        puddle=smoothstep(0.56-uRain*0.16,0.68-uRain*0.12,pn)*wet*(1.0-vSway);
        if(puddle>0.01){
          vec2 rip=vec2(sin(vW.x*14.0+uTime*8.0)*cos(vW.z*13.0-uTime*7.0),cos(vW.x*12.0-uTime*7.5)*sin(vW.z*15.0+uTime*8.5));
          vec3 pnrm=normalize(vec3(rip.x*0.025*uRain,1.0,rip.y*0.025*uRain));
          n=normalize(mix(n,pnrm,puddle*0.88));
        }
      }
      col*=mix(1.0,0.74,wet*0.65+puddle*0.35);
    }
  }

  float ndl=max(dot(n,uSunDir),0.0);
  float gNdl=max(dot(ng,uSunDir),0.0);
  float sh=1.0;
  if(uShadowOn>0.5&&gNdl>0.0) sh=shadowAt(vW,ng,gNdl,uUltra);

  float skyAmt=pow(max(sky,0.0001),1.5);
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
      float sss=pow(max(dot(-V,uSunDir),0.0),3.0)*0.55+0.18;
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
    float rough=mix(0.68,0.12,max(wet*0.55,puddle));
    float specPow=mix(14.0,96.0,1.0-rough);
    float spec=pow(max(dot(n,H),0.0),specPow)*ndl*sh*gate;
    float fres=pow(1.0-clamp(dot(n,V),0.0,1.0),4.0);
    col+=uSunColor*spec*mix(0.08,0.85,max(wet*0.45,puddle))*(1.0-vSway);
    if(puddle>0.01){
      vec3 R=reflect(-V,n);
      vec3 pRefl=mix(uSkyHor,uSkyTop,pow(clamp(R.y,0.0,1.0),0.55))*skyAmt;
      col=mix(col,pRefl,clamp(fres*0.85+0.12,0.0,0.85)*puddle);
    }
    if(uUnder>0.5&&uMode<0.5){
      float cMask=smoothstep(-0.1,0.7,ng.y)*gate*uDay*(1.0-uRain*0.5);
      float ca=caustics(vW.xz*0.75+vW.y*0.18,uTime)*cMask*smoothstep(32.0,1.5,dist);
      col+=vec3(0.28,0.68,0.82)*ca*0.55;
    }
  }

  float f=smoothstep(uFogNear,uFogFar,dist);
  vec3 fogC=uFogColor;
  if(uUltra>0.5&&uMode<0.5&&uUnder<0.5){
    float sunIn=pow(max(dot(-V,uSunDir),0.0),5.0);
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
  if(aLight.w>0.01){
    float w1=sin(wp.x*1.7+uTime*1.6)+sin(wp.z*2.1+uTime*1.3);
    float w2=uUltra>0.5?(sin((wp.x-wp.z)*1.1+uTime*2.1)*0.45):0.0;
    wp.y+=((w1+w2)*0.022-0.02)*uWave;
  }
  vW=wp.xyz; gl_Position=projectionMatrix*viewMatrix*wp;
}`;

const WATER_FS = GLSL_SKY + GLSL_SHADOW + `
uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar; uniform vec3 uAmbient;
uniform float uMin; uniform vec3 uCam; uniform float uWave; uniform vec3 uWaterCol;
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
  if(uUltra>0.5){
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
  float fr=pow(max(1.0-ndv,0.0001),4.0); fr=mix(0.05,0.96,fr);
  vec3 R=reflect(-V,nn); R.y=abs(R.y)+0.02; R=normalize(R);
  vec3 refl;
  if(uMode>0.5&&uMode<1.5) refl=uFogColor;
  else if(uMode>1.5) refl=mix(vec3(0.03,0.02,0.06),vec3(0.08,0.04,0.14),clamp(R.y*0.5+0.5,0.0,1.0));
  else refl=min(skyColor(R),vec3(2.4));

  float sky=max(vL.x,0.0), blk=max(vL.y,0.0);
  float skyAmt=pow(max(sky,0.0001),1.5);
  vec3 light=max(uAmbient*skyAmt+vec3(1.0,0.76,0.48)*pow(max(blk,0.0001),1.7),vec3(uMin));
  vec3 deepCol=uUltra>0.5?mix(uWaterCol*vec3(0.45,0.72,0.95),uWaterCol*vec3(1.1,1.45,1.38),pow(1.0-ndv,1.6)):uWaterCol;
  vec3 base=deepCol*light;

  float sh=1.0;
  if(uUltra>0.5&&uShadowOn>0.5&&uSunDir.y>0.05) sh=shadowAt(vW,fn,max(dot(fn,uSunDir),0.0),uUltra);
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
    float ca=pow(clamp(0.5+0.5*sin(p.x*3.4+t*1.9)*cos(p.y*3.1-t*1.6),0.0,1.0),4.0);
    col+=vec3(0.16,0.44,0.52)*ca*0.16*(1.0-fr)*sh*gate*uDay;
  }

  float alpha=gl_FrontFacing?mix(0.52,0.95,fr):mix(0.28,0.82,fr);
  float f=smoothstep(uFogNear,uFogFar,dist);
  vec3 fogC=uFogColor;
  if(uUltra>0.5&&uMode<0.5&&uUnder<0.5) fogC+=uSunColor*pow(max(dot(-V,uSunDir),0.0),5.0)*0.3*(1.0-uRain*0.75)*uDay;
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
        float f=(float(i)+jit)/8.0;
        float dist=mix(t0,t1,f);
        vec2 cp=(uCam.xz+d.xz*dist)*0.0085+wind+vec2(f*0.055,-f*0.
