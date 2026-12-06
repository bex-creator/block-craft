'use strict';
/* =====================================================================
   RENDERER: shaders (terrain / water / sky / volumetric clouds),
   alpha-cutout soft shadow map, bilateral SSAO + FXAA + god rays post-FX,
   atmospheric motes, particles, weather, selection box, crack overlay, held item
   ===================================================================== */
const PRESETS = {
  low: { rd: 4, shadow: 0, post: 0, clouds: 0, pr: .75, wind: 0, waves: 0, ultra: 0 },
  medium: { rd: 6, shadow: 0, post: 0, clouds: 1, pr: 1, wind: 0, waves: 1, ultra: 0 },
  high: { rd: 8, shadow: 1024, post: 0, clouds: 1, pr: 1, wind: 1, waves: 1, ultra: 0 },
  ultra: { rd: 10, shadow: 3072, post: 1, clouds: 1, pr: 1.25, wind: 1, waves: 1, ultra: 1 },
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
  float glow=pow(clamp(1.0-r*4.0,0.0,1.0),2.0);
  vec3 col=uColor*(0.85+0.3*fract(vSeed*13.7));
  gl_FragColor=vec4(col,glow*vAlpha*uOpacity);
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
  for(int i=0;i<8;i++){
    float fi=float(i);
    float a=rot+fi*0.78539816;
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
  ao/=8.0;
  float occ=1.0-ao*0.58*smoothstep(85.0,8.0,ld);
  gl_FragColor=vec4(vec3(clamp(occ,0.28,1.0)),1.0);
}`;

const AOBLUR_FS = `
uniform sampler2D tIn; uniform sampler2D tDepth; uniform vec2 dir; uniform float uNear; uniform float uFar;
varying vec2 vUv;
float lin(float d){ d=clamp(d,0.0,1.0); return uNear*uFar/max(uFar-d*(uFar-uNear),0.0001); }
void main(){
  float cd=lin(texture2D(tDepth,vUv).r);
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
    for(int i=0;i<28;i++){
      vec2 p=uv+dir*((float(i)+jit)/28.0)*maxStep;
      if(p.x>=0.0&&p.x<=1.0&&p.y>=0.0&&p.y<=1.0){
        if(uHasDepth>0.5){
          float sd=texture2D(tDepth,p).r;
          float skyMask=step(0.99985,sd);
          acc+=mix(vec3(0.0),vec3(0.35)+texture2D(tBloom1,p).rgb*0.95,skyMask)*w;
        } else {
          acc+=texture2D(tBloom1,p).rgb*w;
        }
      }
      w*=0.945;
    }
    vec3 rayTint=mix(vec3(1.0,0.82,0.52),uSunColor*1.15+vec3(0.15,0.08,0.0),0.65);
    c+=acc*(1.0/28.0)*0.42*uRays*uSunVis*rayTint*smoothstep(1.35,0.0,len);
    float flare=pow(max(1.0-len*1.3,0.0),5.0)*uSunVis*0.18;
    c+=rayTint*flare;
  }

  c=max(c,vec3(0.0))*uExposure;
  c=(c*(2.51*c+0.03))/(c*(2.43*c+0.59)+0.14);
  c=pow(max(c,vec3(0.0001)),vec3(0.96));
  float l=dot(c,vec3(0.2126,0.7152,0.0722));
  c=clamp(mix(vec3(l),c,1.14),0.0,1.0);
  vec3 shGrade=vec3(0.96,0.99,1.05);
  vec3 hiGrade=vec3(1.03,1.01,0.97);
  c*=mix(shGrade,hiGrade,smoothstep(0.15,0.85,l));
  c=mix(c,c*c*(3.0-2.0*c),0.16);

  if(uUnder>0.5) c=mix(c,c*vec3(0.50,0.86,1.22),0.58);
  vec2 q=vUv-0.5;
  c*=1.0-dot(q,q)*0.48;
  c+=vec3(uDmg*0.35,0.0,0.0)*dot(q,q)*4.0;

  float dith=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))))-0.5)/255.0;
  gl_FragColor=vec4(clamp(c+dith,0.0,1.0),1.0);
}`;

const TINTC3 = [[1, 1, 1], [.57, .80, .33], [.45, .72, .28], [.33, .82, .14], [.42, .52, .28], [.78, .74, .38], [.55, .72, .58], [.52, .72, .42]];
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const BLOCKCOL = {};
function blockColor(id) {
  if (BLOCKCOL[id]) return BLOCKCOL[id]; const b = BLOCKS[id]; if (!b) return [.5, .5, .5]; const ti = b.tx[2]; const g = ATLAS_CV.getContext('2d'); const d = g.getImageData((ti % AC) * 16, Math.floor(ti / AC) * 16, 16, 16).data; let r = 0, gg = 0, bb = 0, n = 0;
  for (let i = 0; i < 1024; i += 4) if (d[i + 3] > 100) { r += d[i]; gg += d[i + 1]; bb += d[i + 2]; n++; } n = n || 1; let col = [r / n / 255, gg / n / 255, bb / n / 255];
  if (b.tint) col = [col[0] * .55, col[1] * .8, col[2] * .33]; return BLOCKCOL[id] = col;
}
const ICONTEX = {};
function iconTex(id) { if (ICONTEX[id]) return ICONTEX[id]; const t = new THREE.TextureLoader().load(iconURL(id)); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; return ICONTEX[id] = t; }

class Renderer {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(70, 1, 0.06, 700); this.scene.add(this.cam);
    this.gSolid = new THREE.Group(); this.gTrans = new THREE.Group(); this.gFx = new THREE.Group(); this.scene.add(this.gSolid, this.gTrans, this.gFx);
    const atlasCanvas = buildAtlas();
    this.atlas = new THREE.CanvasTexture(atlasCanvas); this.atlas.magFilter = THREE.NearestFilter; this.atlas.minFilter = THREE.NearestFilter; this.atlas.generateMipmaps = false;
    const aw = Math.max(16, atlasCanvas.width || 256), ah = Math.max(16, atlasCanvas.height || 256);
    this.fogN = 60; this.fogF = 120; this.preset = 'high'; this.P = PRESETS.high; this.shRT = null; this.shSize = 2048; this.postRT = null; this.W = 1; this.H = 1; this.time = 0;
    const V3 = (a, b, c) => new THREE.Vector3(a, b, c);
    this._camDir = V3(0, 0, -1);
    this.adaptExp = 1.05;
    this.U = {
      uAtlas: { value: this.atlas }, uAtlasTexel: { value: new THREE.Vector2(1 / aw, 1 / ah) }, uTileSize: { value: new THREE.Vector2(16 / aw, 16 / ah) },
      uTime: { value: 0 }, uWind: { value: 1 }, uUltra: { value: 0 }, uRain: { value: 0 }, uDay: { value: 1 },
      uFogColor: { value: V3(.6, .75, .95) }, uFogNear: { value: 60 }, uFogFar: { value: 120 }, uSunDir: { value: V3(0, 1, 0) }, uMoonDir: { value: V3(0, -1, 0) }, uSunColor: { value: V3(1, .95, .85) },
      uAmbient: { value: V3(1, 1, 1) }, uMin: { value: .06 }, uSunStr: { value: .25 }, uShadowMap: { value: null }, uShadowMat: { value: new THREE.Matrix4() }, uShadowOn: { value: 0 }, uShadowSize: { value: 2048 },
      uTints: { value: TINTC3.map(a => V3(a[0], a[1], a[2])).concat(Array.from({ length: 8 }, () => V3(1, 1, 1))) }, uCam: { value: V3() }, uFlash: { value: 0 },
      uSkyTop: { value: V3(.3, .5, .9) }, uSkyHor: { value: V3(.7, .8, 1) }, uStars: { value: 0 }, uWave: { value: 1 }, uWaterCol: { value: V3(.07, .26, .42) },
      uMode: { value: 0 }, uUnder: { value: 0 },
    };
    const mkMat = (vs, fs, extra, o) => new THREE.ShaderMaterial(Object.assign({ vertexShader: vs, fragmentShader: fs, uniforms: Object.assign({}, this.U, extra || {}), extensions: { derivatives: true } }, o || {}));
    this.matSolid = mkMat(TERRAIN_VS, TERRAIN_FS, { uCutout: { value: 1 } });
    this.matTrans = mkMat(TERRAIN_VS, TERRAIN_FS, { uCutout: { value: 0 } }, { transparent: true, depthWrite: false });
    this.matWater = mkMat(WATER_VS, WATER_FS, {}, { transparent: true, depthWrite: true, side: THREE.DoubleSide });
    // sky
    this.skyU = Object.assign({}, this.U, { uClouds: { value: 1 }, uCloudH: { value: 160 }, uCover: { value: .5 }, uCloudCol: { value: V3(1, 1, 1) } });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(450, 32, 16), new THREE.ShaderMaterial({ vertexShader: SKY_VS, fragmentShader: SKY_FS, uniforms: this.skyU, side: THREE.BackSide, depthWrite: false, depthTest: false }));
    this.sky.renderOrder = -10; this.sky.frustumCulled = false; this.scene.add(this.sky);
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
    this.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.fsScene = new THREE.Scene(); this.fsMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); this.fsScene.add(this.fsMesh);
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
    // fx objects
    this.sel = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)), new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: .75 })); this.sel.visible = false; this.sel.renderOrder = 3; this.gFx.add(this.sel);
    this.crackTex = []; for (let s = 0; s < 10; s++) { const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d'); const rr = rng32(99); g.fillStyle = 'rgba(0,0,0,.75)'; for (let i = 0; i < 6 + s * 9; i++) { const x = (rr() * 16) | 0, y = (rr() * 16) | 0; g.fillRect(x, y, 1 + (rr() < .3 ? 1 : 0), 1); } const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; this.crackTex.push(t); }
    this.crack = new THREE.Mesh(new THREE.BoxGeometry(1.01, 1.01, 1.01), new THREE.MeshBasicMaterial({ map: this.crackTex[0], transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); this.crack.visible = false; this.crack.renderOrder = 3; this.gFx.add(this.crack);
    this.initParticles(); this.initWeather(); this.initMotes(); this.initHand();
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
      this.shR = P.ultra ? 52 : 36;
      this.shCam.left = -this.shR; this.shCam.right = this.shR; this.shCam.top = this.shR; this.shCam.bottom = -this.shR; this.shCam.updateProjectionMatrix();
    }
    this.U.uSunStr.value = P.ultra ? .68 : (P.shadow ? .55 : .22);
    this.resize();
  }
  resize() {
    const dpr = Math.min((window.devicePixelRatio || 1) * this.P.pr, 2), w = Math.max(2, Math.floor(window.innerWidth * dpr)), h = Math.max(2, Math.floor(window.innerHeight * dpr));
    this.r.setPixelRatio(1); this.r.setSize(w, h, false); this.W = w; this.H = h; this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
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
    const U = this.U, ang = (t / 24000) * Math.PI * 2; const sun = new THREE.Vector3(Math.cos(ang), Math.sin(ang), .28).normalize(); const h = sun.y;
    const day = smooth(-.12, .22, h), sunset = Math.exp(-Math.pow(h / .17, 2)); this.sunDirV.copy(sun); this.dayF = day;
    let top = lerp3([.012, .016, .045], [.22, .42, .86], day), hor = lerp3([.03, .04, .09], [.62, .78, .98], day);
    hor = lerp3(hor, [1, .5, .24], sunset * .8 * (1 - rain * .7)); top = lerp3(top, [.5, .36, .55], sunset * .25);
    const gray = lerp3([.04, .045, .06], [.55, .58, .63], day); top = lerp3(top, gray, rain * .85); hor = lerp3(hor, lerp3(gray, [.7, .72, .76], .4), rain * .85);
    let sunCol = lerp3([1, .55, .3], [1, .95, .84], smooth(0, .4, h)); const sunI = day * (1 - rain * .75);
    let amb = lerp3([.1, .13, .26], [1, 1, 1], day); amb = lerp3(amb, [amb[0] * .75, amb[1] * .78, amb[2] * .85], rain * .6); amb = lerp3(amb, [1, .88, .75], sunset * .35 * (day > .05 ? 1 : 0));
    let fogNear = this.fogN, fogFar = this.fogF, fogCol = hor.slice(), mode = 0, minL = .05;
    if (dim === 1) { fogCol = [.22, .045, .03]; top = hor = fogCol; amb = [.75, .5, .42]; minL = .32; mode = 1; fogNear = 6; fogFar = Math.min(this.fogF, 110); }
    else if (dim === 2) { fogCol = [.05, .03, .08]; amb = [.55, .5, .7]; minL = .3; mode = 2; fogNear = this.fogF * .5; }
    if (under) { fogCol = [.06, .22, .4]; fogNear = .5; fogFar = 22; }
    if (lava) { fogCol = [.7, .2, .03]; fogNear = .2; fogFar = 3.5; }
    this.flash = Math.max(0, this.flash - dt * 2.2);
    U.uSunDir.value.copy(sun); U.uMoonDir.value.copy(sun).multiplyScalar(-1); U.uSunColor.value.set(sunCol[0] * sunI, sunCol[1] * sunI, sunCol[2] * sunI);
    U.uAmbient.value.set(amb[0], amb[1], amb[2]); U.uFogColor.value.set(fogCol[0], fogCol[1], fogCol[2]); U.uFogNear.value = fogNear; U.uFogFar.value = fogFar; U.uMin.value = Math.max(minL, CFG.nightVision ? .5 : 0);
    U.uSkyTop.value.set(top[0], top[1], top[2]); U.uSkyHor.value.set(hor[0], hor[1], hor[2]); U.uStars.value = (dim === 0 ? (1 - day) * (1 - rain) : 0); U.uTime.value = this.time; U.uFlash.value = this.flash * .8;
    U.uMode.value = mode; U.uUnder.value = under ? 1 : 0; U.uRain.value = rain; U.uDay.value = day;
    const su = this.skyU; su.uCover.value = .55 - rain * .3; su.uCloudCol.value.set(...lerp3([.12, .13, .2], lerp3([1, 1, 1], [1, .75, .6], sunset * .6), day)); if (rain > 0) su.uCloudCol.value.multiplyScalar(1 - rain * .4);
    this.amb.intensity = .55 + (dim === 0 ? .1 : .25); this.amb.color.setRGB(amb[0] * .9 + .1, amb[1] * .9 + .1, amb[2] * .9 + .1); this.dirL.intensity = .55 * sunI * (dim === 0 ? 1 : 0); this.dirL.position.copy(sun).multiplyScalar(50);
    this.entLight = dim === 0 ? lerp(.22, 1, day) * (1 - rain * .3) : (dim === 1 ? .8 : .7);
    const shOn = this.P.shadow && this.shRT && dim === 0 && h > .08 && !under; this.U.uShadowOn.value = shOn ? 1 : 0; this.shadowActive = !!shOn;
  }
  /* ----- frame ----- */
  render(dt, ctx) {
    const cam = this.cam, r = this.r; this.U.uCam.value.copy(cam.position); this.sky.position.copy(cam.position); this.skyU.uCam.value.copy(cam.position);
    this.updateWeather(dt, ctx); this.updateMotes(); this.updateHand(dt, ctx);
    if (this.shadowActive && this.shRT) this.renderShadow();
    if (this.P.post && this.postRT) {
      const pr = this.postRT; r.setRenderTarget(pr.sc); r.clear(); r.render(this.scene, cam);
      const bl = (inp, out, dx, dy) => { this.blurMat.uniforms.tIn.value = inp.texture; this.blurMat.uniforms.dir.value.set(dx / out.width, dy / out.height); this.fsMesh.material = this.blurMat; r.setRenderTarget(out); r.render(this.fsScene, this.fsCam); };
      // 3-scale soft-knee bloom
      this.brightMat.uniforms.tIn.value = pr.sc.texture; this.brightMat.uniforms.thr.value = .82 + (1 - this.dayF) * .06; this.fsMesh.material = this.brightMat; r.setRenderTarget(pr.a); r.render(this.fsScene, this.fsCam);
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
      u.uBloom.value = .32 + (1 - this.dayF) * .26; u.uExposure.value = this.adaptExp; u.uDmg.value = ctx ? ctx.dmg || 0 : 0;
      cam.getWorldDirection(this._camDir);
      const sunDot = this.sunDirV.dot(this._camDir);
      const sp = this.sunDirV.clone().multiplyScalar(200).add(cam.position).project(cam);
      u.uSunPos.value.set(sp.x * .5 + .5, sp.y * .5 + .5);
      const sunFade = smooth(.05, .5, sunDot);
      u.uSunVis.value = (sunDot > .05 && sp.z < 1 && this.dayF > .04 && this.dimMode === 0 && !this.under) ? this.dayF * (1 - this.rainF * .85) * sunFade : 0;
      this.fsMesh.material = this.compMat; r.setRenderTarget(null); r.render(this.fsScene, this.fsCam);
    } else { r.setRenderTarget(null); r.render(this.scene, cam); }
  }
  renderShadow() {
    const r = this.r, cam = this.shCam, R = this.shR, S = this.shSize, ld = this.sunDirV.clone().normalize(), up = Math.abs(ld.y) > .95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(ld, up).normalize(), upv = new THREE.Vector3().crossVectors(right, ld).normalize(); const c = this.cam.position, tex = 2 * R / S;
    const a = Math.round(c.dot(right) / tex) * tex, b = Math.round(c.dot(upv) / tex) * tex, dd = c.dot(ld); const center = right.clone().multiplyScalar(a).addScaledVector(upv, b).addScaledVector(ld, dd);
    cam.position.copy(center).addScaledVector(ld, 160); cam.up.copy(upv); cam.lookAt(center); cam.updateMatrixWorld(true);
    this.U.uShadowMat.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    for (const k of [this.matSolid, this.matTrans, this.matWater]) { if (k.uniforms.uShadowMat) k.uniforms.uShadowMat.value = this.U.uShadowMat.value; }
    if (this.P.ultra) {
      const ch = this.scene.children, saved = ch.map(o => o.visible), handVis = this.hand ? this.hand.visible : false;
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
      const vis = [this.gTrans.visible, this.gFx.visible, this.sky.visible]; this.gTrans.visible = false; this.gFx.visible = false; this.sky.visible = false; if (this.hand) this.hand.visible = false;
      this.scene.overrideMaterial = this.shMat; r.setRenderTarget(this.shRT); r.clear(false, true, false); r.render(this.scene, cam); this.scene.overrideMaterial = null;
      this.gTrans.visible = vis[0]; this.gFx.visible = vis[1]; this.sky.visible = vis[2]; if (this.hand) this.hand.visible = true; r.setRenderTarget(null);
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
    else { u.uColor.value.set(1.05, .92, .62); u.uOpacity.value = .32 * (1 - this.rainF * .9); u.uSize.value = 22; }
  }
  /* ----- particles ----- */
  initParticles() {
    this.parts = []; const geo = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 320; i++) { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true })); m.visible = false; m.renderOrder = 3; this.gFx.add(m); this.parts.push({ m, life: 0, vx: 0, vy: 0, vz: 0, g: 1, max: 1 }); }
    this.pi = 0;
  }
  emit(x, y, z, col, n, spd = 2, size = .1, life = .8, grav = 14) {
    if (!CFG.particles) return;
    for (let i = 0; i < n; i++) {
      const p = this.parts[this.pi++ % this.parts.length]; p.life = p.max = life * (.6 + Math.random() * .8); p.vx = (Math.random() - .5) * spd; p.vy = Math.random() * spd * .8; p.vz = (Math.random() - .5) * spd; p.g = grav;
      p.m.position.set(x + (Math.random() - .5) * .5, y + (Math.random() - .5) * .5, z + (Math.random() - .5) * .5); const s = size * (.6 + Math.random() * .8); p.m.scale.set(s, s, s); p.m.material.color.setRGB(col[0] * (.8 + Math.random() * .4), col[1] * (.8 + Math.random() * .4), col[2] * (.8 + Math.random() * .4)); p.m.material.opacity = 1; p.m.visible = true;
    }
  }
  emitBlock(x, y, z, id, n = 12) { this.emit(x + .5, y + .5, z + .5, blockColor(id), n, 4, .12, .9); }
  updateParticles(dt) { for (const p of this.parts) { if (p.life <= 0) continue; p.life -= dt; if (p.life <= 0) { p.m.visible = false; continue; } p.vy -= p.g * dt; p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt; p.m.material.opacity = Math.min(1, p.life / p.max * 2); p.m.rotation.x += dt * 4; } }
  /* ----- weather ----- */
  initWeather() {
    const N = 900; this.rainGeo = new THREE.BufferGeometry(); this.rainPos = new Float32Array(N * 6); this.rainSeed = []; for (let i = 0; i < N; i++) this.rainSeed.push([Math.random() * 30 - 15, Math.random() * 22, Math.random() * 30 - 15]);
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3)); this.rain = new THREE.LineSegments(this.rainGeo, new THREE.LineBasicMaterial({ color: 0xaac4ee, transparent: true, opacity: .45, depthWrite: false })); this.rain.frustumCulled = false; this.rain.visible = false; this.rain.renderOrder = 3; this.gFx.add(this.rain);
    this.snowPos = new Float32Array(N * 3); this.snowGeo = new THREE.BufferGeometry(); this.snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPos, 3)); this.snow = new THREE.Points(this.snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: .09, transparent: true, opacity: .9, depthWrite: false })); this.snow.frustumCulled = false; this.snow.visible = false; this.snow.renderOrder = 3; this.gFx.add(this.snow);
    this.bolt = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xeeeeff })); this.bolt.visible = false; this.bolt.frustumCulled = false; this.bolt.renderOrder = 3; this.gFx.add(this.bolt); this.boltT = 0;
  }
  updateWeather(dt, ctx) {
    const rain = ctx ? ctx.rain : 0, snowy = ctx ? ctx.snowy : false, cp = this.cam.position, t = this.time; this.rainF = rain;
    const on = rain > .05 && this.dimMode === 0 && !this.under; this.rain.visible = on && !snowy; this.snow.visible = on && snowy; this.rain.material.opacity = .15 + rain * .4;
    if (on) { const N = this.rainSeed.length; for (let i = 0; i < N; i++) { const s = this.rainSeed[i]; const speed = snowy ? 2.5 : 24; const yy = ((s[1] - t * speed) % 22 + 22) % 22; const x = cp.x + (((s[0] + (snowy ? Math.sin(t + i) * .6 : 0) + 15) % 30 + 30) % 30 - 15), z = cp.z + s[2], y = cp.y - 8 + yy;
      if (snowy) { this.snowPos[i * 3] = x; this.snowPos[i * 3 + 1] = y; this.snowPos[i * 3 + 2] = z; } else { const o = i * 6; this.rainPos[o] = x; this.rainPos[o + 1] = y; this.rainPos[o + 2] = z; this.rainPos[o + 3] = x - .05; this.rainPos[o + 4] = y + .7; this.rainPos[o + 5] = z - .03; } }
      (snowy ? this.snowGeo : this.rainGeo).attributes.position.needsUpdate = true; }
    if (this.boltT > 0) { this.boltT -= dt; if (this.boltT <= 0) this.bolt.visible = false; }
  }
  lightning(x, z) {
    const pts = []; let px = x, pz = z; for (let y = 140; y > 20; y -= 8) { pts.push(new THREE.Vector3(px, y, pz)); px += (Math.random() - .5) * 8; pz += (Math.random() - .5) * 8; }
    this.bolt.geometry.dispose(); this.bolt.geometry = new THREE.BufferGeometry().setFromPoints(pts); this.bolt.visible = true; this.boltT = .25; this.flash = 1;
  }
  /* ----- held item ----- */
  initHand() {
    this.hand = new THREE.Group(); this.cam.add(this.hand); this.handItem = null; this.swing = 0; this.handBob = 0;
    this.arm = new THREE.Mesh(new THREE.BoxGeometry(.22, .22, .75), new THREE.MeshBasicMaterial({ color: 0xc58c64 })); this.arm.position.set(.42, -.38, -.55); this.arm.rotation.set(.35, -.2, 0); this.hand.add(this.arm);
    this.itemMesh = new THREE.Mesh(new THREE.PlaneGeometry(.55, .55), new THREE.MeshBasicMaterial({ transparent: true, alphaTest: .1, side: THREE.DoubleSide })); this.itemMesh.position.set(.45, -.32, -.6); this.itemMesh.visible = false; this.hand.add(this.itemMesh);
    this.hand.traverse(o => { o.renderOrder = 100; if (o.material) { o.material.depthTest = false; o.material.depthWrite = false; } });
  }
  setHeld(id) { if (id === this.handItem) return; this.handItem = id; if (!id) { this.itemMesh.visible = false; this.arm.visible = true; return; } this.arm.visible = false; this.itemMesh.visible = true; this.itemMesh.material.map = iconTex(id); this.itemMesh.material.needsUpdate = true; const it = ITEMS[id]; this.itemMesh.rotation.set(0, .5, it && it.tool ? -.3 : 0); }
  updateHand(dt, ctx) {
    const sw = this.swing > 0 ? Math.sin((1 - this.swing) * Math.PI) : 0; if (this.swing > 0) this.swing = Math.max(0, this.swing - dt * 4.5);
    const bob = ctx && ctx.moving && CFG.bob ? Math.sin(this.time * 9) * .012 : 0; const l = ctx ? ctx.handLight : 1;
    const tgt = this.itemMesh.visible ? this.itemMesh : this.arm; const base = this.itemMesh.visible ? [.45, -.32, -.6] : [.42, -.38, -.55];
    tgt.position.set(base[0] - sw * .15, base[1] + bob - sw * .12, base[2] - sw * .1); tgt.rotation.x = (this.itemMesh.visible ? 0 : .35) - sw * 1.1; if (this.itemMesh.visible) this.itemMesh.rotation.z = -sw * .8 - (ITEMS[this.handItem] && ITEMS[this.handItem].tool ? .3 : 0);
    this.itemMesh.material.color.setScalar(l); this.arm.material.color.setRGB(.77 * l, .55 * l, .39 * l);
  }
}
