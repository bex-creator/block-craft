'use strict';
/* =====================================================================
   RENDERER: shaders (terrain / water / sky / clouds), shadow map, post-FX (ULTRA REAL),
   particles, weather, selection box, block crack overlay, held item
   ===================================================================== */
const PRESETS = {
  low: { rd: 4, shadow: 0, post: 0, clouds: 0, pr: .75, wind: 0, waves: 0 },
  medium: { rd: 6, shadow: 0, post: 0, clouds: 1, pr: 1, wind: 0, waves: 1 },
  high: { rd: 8, shadow: 1024, post: 0, clouds: 1, pr: 1, wind: 1, waves: 1 },
  ultra: { rd: 10, shadow: 2048, post: 1, clouds: 1, pr: 1.25, wind: 1, waves: 1 },
};
const GLSL_SKY = `
uniform vec3 uSkyTop; uniform vec3 uSkyHor; uniform vec3 uSunDir; uniform vec3 uMoonDir; uniform vec3 uSunColor; uniform float uStars; uniform float uTime;
vec3 skyColor(vec3 d){
  float h=clamp(d.y,0.0,1.0);
  vec3 c=mix(uSkyHor,uSkyTop,pow(max(h,0.0001),0.45));
  if(d.y<0.0) c=mix(uSkyHor,uSkyHor*0.55,clamp(-d.y*3.0,0.0,1.0));
  float sd=max(dot(d,uSunDir),0.0001);
  c+=uSunColor*(pow(sd,1200.0)*9.0+pow(sd,24.0)*0.35+pow(sd,5.0)*0.10);
  float md=max(dot(d,uMoonDir),0.0001); c+=vec3(0.85,0.9,1.0)*pow(md,1800.0)*3.5*uStars;
  return c;
}`;
const TERRAIN_VS = `
attribute vec4 aLight; uniform float uTime; uniform float uWind;
varying vec2 vUv; varying vec4 vL; varying vec3 vW;
void main(){
  vUv=uv; float raw=aLight.y*255.0+0.5; float bl=floor(raw/16.0)/15.0; float sw=step(8.0,mod(raw,16.0));
  vL=vec4(aLight.x,bl,aLight.z,aLight.w);
  vec4 wp=modelMatrix*vec4(position,1.0);
  wp.x+=sw*uWind*sin(uTime*1.7+wp.x*0.6+wp.z*0.4)*0.05; wp.z+=sw*uWind*cos(uTime*1.3+wp.z*0.6+wp.x*0.3)*0.05;
  vW=wp.xyz; gl_Position=projectionMatrix*viewMatrix*wp;
}`;
const TERRAIN_FS = `
uniform sampler2D uAtlas; uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar; uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uAmbient; uniform float uMin; uniform float uSunStr;
uniform sampler2D uShadowMap; uniform mat4 uShadowMat; uniform float uShadowOn; uniform float uShadowSize; uniform vec3 uTints[16]; uniform float uCutout; uniform vec3 uCam; uniform float uFlash;
varying vec2 vUv; varying vec4 vL; varying vec3 vW;
float shadowAt(vec3 wp, vec3 n, float ndl){
  vec4 sc=uShadowMat*vec4(wp+n*0.09,1.0); vec3 p=sc.xyz/sc.w*0.5+0.5;
  if(p.x<0.0||p.x>1.0||p.y<0.0||p.y>1.0||p.z<0.0||p.z>1.0) return 1.0;
  float s=0.0; float tx=1.0/uShadowSize;
  float bias=max(0.0006,0.0022*(1.0-ndl));
  for(int i=-1;i<=1;i++){for(int j=-1;j<=1;j++){
    vec2 suv=clamp(p.xy+vec2(float(i),float(j))*tx,0.0,1.0);
    float d=texture2D(uShadowMap,suv).r;
    s+=(p.z-bias>d)?0.0:1.0;
  }}
  float edge=smoothstep(0.0,0.08,min(min(p.x,1.0-p.x),min(p.y,1.0-p.y)));
  return mix(1.0,s/9.0,edge);
}
void main(){
  vec4 t=texture2D(uAtlas,vUv); if(uCutout>0.5&&t.a<0.5) discard;
  float sky=max(vL.x,0.0), blk=max(vL.y,0.0), ao=vL.z; float ti=floor(vL.w*15.0+0.5); vec3 col=t.rgb;
  if(ti>0.5){ float part=ti>7.5?1.0:0.0; vec3 tc=uTints[int(clamp(ti-part*7.0,0.0,15.0))]; float m=part>0.5?step(t.r+0.001,t.g):1.0; col*=mix(vec3(1.0),tc,m); }
  vec3 cr=cross(dFdx(vW),dFdy(vW));
  vec3 n=length(cr)>1e-6?normalize(cr):vec3(0.0,1.0,0.0);
  float ndl=max(dot(n,uSunDir),0.0); float sh=1.0; if(uShadowOn>0.5&&ndl>0.0) sh=shadowAt(vW,n,ndl);
  float skyAmt=pow(max(sky,0.0001),1.5); float gate=smoothstep(0.5,0.95,sky);
  vec3 amb=uAmbient*skyAmt; vec3 sun=uSunColor*ndl*sh*uSunStr*gate;
  vec3 bl=vec3(1.0,0.80,0.58)*pow(max(blk,0.0001),1.7);
  vec3 light=amb+sun+bl*(1.0-min(0.6,dot(amb,vec3(0.33))));
  light=max(light,vec3(uMin)); light+=vec3(uFlash);
  col*=light*ao;
  float dist=length(vW-uCam); float f=smoothstep(uFogNear,uFogFar,dist); col=mix(col,uFogColor,f);
  gl_FragColor=vec4(col,t.a);
}`;
const WATER_FS = GLSL_SKY + `
uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar; uniform vec3 uAmbient; uniform float uMin; uniform vec3 uCam; uniform float uWave; uniform vec3 uWaterCol; uniform float uMode; uniform float uUnder;
varying vec2 vUv; varying vec4 vL; varying vec3 vW;
void main(){
  vec3 dv=uCam-vW; float dist=length(dv); vec3 V=dist>1e-5?dv/dist:vec3(0.0,1.0,0.0);
  vec2 p=vW.xz; float t=uTime;
  float dx=cos(p.x*1.3+t*1.1)*1.3+cos((p.x+p.y)*0.8+t*1.5)*0.8+cos(p.x*3.1-t*2.0+p.y*1.2)*1.2;
  float dz=cos(p.y*1.7-t*0.9)*1.7+cos((p.x+p.y)*0.8+t*1.5)*0.8+cos(p.x*1.2+p.y*3.3+t*1.7)*1.3;
  vec3 cr=cross(dFdx(vW),dFdy(vW));
  vec3 fn=length(cr)>1e-6?normalize(cr):vec3(0.0,1.0,0.0);
  vec3 nn=fn;
  if(abs(fn.y)>0.5){
    float sy=fn.y>=0.0?1.0:-1.0;
    nn=normalize(vec3(-dx*0.028*uWave*sy,sy,-dz*0.028*uWave*sy));
  }
  float ndv=clamp(dot(nn,V),0.0,1.0);
  float fr=pow(max(1.0-ndv,0.0001),4.0); fr=mix(0.06,0.96,fr);
  vec3 R=reflect(-V,nn); R.y=abs(R.y)+0.02; R=normalize(R);
  vec3 refl;
  if(uMode>0.5&&uMode<1.5) refl=uFogColor;
  else if(uMode>1.5) refl=mix(vec3(0.03,0.02,0.06),vec3(0.08,0.04,0.14),clamp(R.y*0.5+0.5,0.0,1.0));
  else refl=min(skyColor(R),vec3(2.0));
  float sky=max(vL.x,0.0), blk=max(vL.y,0.0);
  vec3 light=max(uAmbient*pow(max(sky,0.0001),1.5)+vec3(1.0,0.8,0.58)*pow(max(blk,0.0001),1.7),vec3(uMin));
  vec3 base=uWaterCol*light;
  float skyRefl=uMode<0.5?smoothstep(0.0,0.65,sky):0.5;
  vec3 col=mix(base,refl*skyRefl,clamp(fr*0.9,0.0,1.0));
  float alpha=gl_FrontFacing?mix(0.55,0.94,fr):mix(0.28,0.82,fr);
  float f=smoothstep(uFogNear,uFogFar,dist); col=mix(col,uFogColor,f);
  gl_FragColor=vec4(col,alpha);
}`;
const WATER_VS = `
attribute vec4 aLight; uniform float uTime; uniform float uWave; varying vec2 vUv; varying vec4 vL; varying vec3 vW;
void main(){ vUv=uv; vL=vec4(aLight.x,floor((aLight.y*255.0+0.5)/16.0)/15.0,aLight.z,aLight.w); vec4 wp=modelMatrix*vec4(position,1.0);
  if(aLight.w>0.01) wp.y+=((sin(wp.x*1.7+uTime*1.6)+sin(wp.z*2.1+uTime*1.3))*0.022-0.02)*uWave;
  vW=wp.xyz; gl_Position=projectionMatrix*viewMatrix*wp; }`;
const SKY_VS = `varying vec3 vDir; void main(){ vDir=normalize(position); vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position=vec4(p.xy,p.w*0.999999,p.w); }`;
const SKY_FS = GLSL_SKY + `
uniform float uClouds; uniform float uCloudH; uniform float uCover; uniform vec3 uCloudCol; uniform vec3 uCam; uniform float uMode; uniform vec3 uFogColor; uniform float uFlash;
varying vec3 vDir;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x),mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),f.x),f.y);}
float fbm(vec2 p){float s=0.0,a=0.5;for(int i=0;i<4;i++){s+=a*vnoise(p);p*=2.02;a*=0.5;}return s;}
void main(){
  vec3 d=normalize(vDir);
  if(uMode>0.5&&uMode<1.5){ gl_FragColor=vec4(uFogColor,1.0); return; }
  vec3 c=skyColor(d);
  if(uStars>0.01&&d.y>0.0){ vec3 s3=floor(d*150.0); float h=fract(sin(dot(s3,vec3(12.9898,78.233,37.719)))*43758.5453); if(h>0.9968) c+=vec3(1.0)*uStars*(0.55+0.45*sin(uTime*2.5+h*300.0)); }
  if(uMode>1.5){ c=mix(vec3(0.03,0.02,0.06),vec3(0.08,0.04,0.14),clamp(d.y*0.5+0.5,0.0,1.0)); vec3 s3=floor(d*120.0); float h=fract(sin(dot(s3,vec3(12.9898,78.233,37.719)))*43758.5453); if(h>0.985) c+=vec3(0.8,0.7,1.0)*(0.4+0.6*fract(h*77.0)); }
  if(uClouds>0.5&&d.y>0.025&&uMode<0.5){
    float t=uCloudH/d.y; vec2 cp=(uCam.xz+d.xz*t)*0.011+vec2(uTime*0.004,uTime*0.0015);
    float n=fbm(cp); float cov=smoothstep(uCover,uCover+0.16,n);
    float n2=fbm(cp+uSunDir.xz*0.03); float shade=clamp(0.78+(n-n2)*3.0,0.5,1.05);
    float fade=smoothstep(0.025,0.16,d.y); c=mix(c,uCloudCol*shade,cov*fade*0.92);
  }
  c+=vec3(uFlash);
  gl_FragColor=vec4(c,1.0);
}`;
const FS_VS = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }`;
const BRIGHT_FS = `uniform sampler2D tIn; uniform float thr; varying vec2 vUv; void main(){ vec3 c=clamp(texture2D(tIn,vUv).rgb,vec3(0.0),vec3(2.5)); float l=dot(c,vec3(0.2126,0.7152,0.0722)); gl_FragColor=vec4(c*smoothstep(thr,thr+0.45,l),1.0); }`;
const BLUR_FS = `uniform sampler2D tIn; uniform vec2 dir; varying vec2 vUv; void main(){ vec3 s=texture2D(tIn,vUv).rgb*0.2270270270; s+=(texture2D(tIn,clamp(vUv+dir*1.3846153846,0.001,0.999)).rgb+texture2D(tIn,clamp(vUv-dir*1.3846153846,0.001,0.999)).rgb)*0.3162162162; s+=(texture2D(tIn,clamp(vUv+dir*3.2307692308,0.001,0.999)).rgb+texture2D(tIn,clamp(vUv-dir*3.2307692308,0.001,0.999)).rgb)*0.0702702703; gl_FragColor=vec4(max(s,vec3(0.0)),1.0); }`;
const COMP_FS = `
uniform sampler2D tScene; uniform sampler2D tBloom1; uniform sampler2D tBloom2; uniform sampler2D tDepth; uniform vec2 uRes; uniform float uBloom; uniform float uSSAO; uniform float uRays; uniform float uTime; uniform float uUnder; uniform vec2 uSunPos; uniform float uSunVis; uniform float uNear; uniform float uFar; uniform float uExposure; uniform vec3 uFogColor; uniform float uDmg;
varying vec2 vUv;
float lin(float d){ d=clamp(d,0.0,1.0); return uNear*uFar/max(uFar-d*(uFar-uNear),0.0001); }
void main(){
  vec2 uv=vUv;
  if(uUnder>0.5) uv=clamp(uv+vec2(sin(uv.y*30.0+uTime*2.0),cos(uv.x*30.0+uTime*2.3))*0.0025,0.001,0.999);
  vec3 c=max(texture2D(tScene,uv).rgb,vec3(0.0));
  float d=texture2D(tDepth,uv).r; float ld=lin(d);
  if(uSSAO>0.0 && d<0.9999 && ld<80.0){
    float ao=0.0;
    float rad=clamp(0.45/max(ld,0.6),0.0025,0.038);
    float rot=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)*6.2831853;
    vec2 asp=vec2(1.0,uRes.x/uRes.y);
    float bias=0.03+ld*0.004;
    for(int i=0;i<6;i++){
      float a=rot+float(i)*1.0471975;
      float r=(0.3+0.7*fract(float(i)*0.6180339+rot))*rad;
      vec2 o=vec2(cos(a),sin(a))*r*asp;
      float sd1=lin(texture2D(tDepth,clamp(uv+o,0.001,0.999)).r);
      float sd2=lin(texture2D(tDepth,clamp(uv-o,0.001,0.999)).r);
      float d1=ld-sd1; float d2=ld-sd2;
      float w1=smoothstep(1.4,0.15,abs(d1));
      float w2=smoothstep(1.4,0.15,abs(d2));
      float pair=(d1*w1+d2*w2)*0.5;
      ao+=smoothstep(bias,bias+0.25,pair);
    }
    ao/=6.0;
    c*=1.0-ao*0.52*uSSAO*smoothstep(80.0,10.0,ld);
  }
  vec3 b=texture2D(tBloom1,uv).rgb*0.5+texture2D(tBloom2,uv).rgb*0.75; c+=b*uBloom;
  if(uRays>0.0&&uSunVis>0.0){
    vec2 dir=(uSunPos-uv); float len=length(dir); dir/=max(len,0.0001); vec3 acc=vec3(0.0); float w=1.0;
    for(int i=0;i<18;i++){
      vec2 p=uv+dir*(float(i)/18.0)*min(len,0.6);
      if(p.x>=0.0&&p.x<=1.0&&p.y>=0.0&&p.y<=1.0) acc+=texture2D(tBloom1,p).rgb*w;
      w*=0.93;
    }
    c+=acc*(1.0/18.0)*0.32*uRays*uSunVis*vec3(1.0,0.86,0.62)*smoothstep(1.2,0.0,len);
  }
  c=max(c,vec3(0.0))*uExposure;
  c=(c*(2.51*c+0.03))/(c*(2.43*c+0.59)+0.14);
  c=pow(max(c,vec3(0.0001)),vec3(0.96));
  float l=dot(c,vec3(0.2126,0.7152,0.0722)); c=clamp(mix(vec3(l),c,1.12),0.0,1.0);
  c=mix(c,c*c*(3.0-2.0*c),0.18);
  if(uUnder>0.5) c=mix(c,c*vec3(0.55,0.85,1.2),0.6);
  vec2 q=vUv-0.5; c*=1.0-dot(q,q)*0.55;
  c+=vec3(uDmg*0.35,0.0,0.0)*dot(q,q)*4.0;
  gl_FragColor=vec4(clamp(c,0.0,1.0),1.0);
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
    this.atlas = new THREE.CanvasTexture(buildAtlas()); this.atlas.magFilter = THREE.NearestFilter; this.atlas.minFilter = THREE.NearestFilter; this.atlas.generateMipmaps = false;
    this.fogN = 60; this.fogF = 120; this.preset = 'high'; this.P = PRESETS.high; this.shRT = null; this.shSize = 2048; this.postRT = null; this.W = 1; this.H = 1; this.time = 0;
    const V3 = (a, b, c) => new THREE.Vector3(a, b, c);
    this._camDir = V3(0, 0, -1);
    this.U = {
      uAtlas: { value: this.atlas }, uTime: { value: 0 }, uWind: { value: 1 }, uFogColor: { value: V3(.6, .75, .95) }, uFogNear: { value: 60 }, uFogFar: { value: 120 }, uSunDir: { value: V3(0, 1, 0) }, uMoonDir: { value: V3(0, -1, 0) }, uSunColor: { value: V3(1, .95, .85) },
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
    // shadow cam
    this.shCam = new THREE.OrthographicCamera(-40, 40, 40, -40, 1, 320); this.shMat = new THREE.MeshBasicMaterial({ colorWrite: false }); this.shR = 40;
    this.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.fsScene = new THREE.Scene(); this.fsMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); this.fsScene.add(this.fsMesh);
    this.brightMat = new THREE.ShaderMaterial({ vertexShader: FS_VS, fragmentShader: BRIGHT_FS, uniforms: { tIn: { value: null }, thr: { value: .85 } }, depthTest: false, depthWrite: false });
    this.blurMat = new THREE.ShaderMaterial({ vertexShader: FS_VS, fragmentShader: BLUR_FS, uniforms: { tIn: { value: null }, dir: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false });
    this.compMat = new THREE.ShaderMaterial({ vertexShader: FS_VS, fragmentShader: COMP_FS, depthTest: false, depthWrite: false, uniforms: { tScene: { value: null }, tBloom1: { value: null }, tBloom2: { value: null }, tDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uBloom: { value: .45 }, uSSAO: { value: 1 }, uRays: { value: 1 }, uTime: { value: 0 }, uUnder: { value: 0 }, uSunPos: { value: new THREE.Vector2(.5, .5) }, uSunVis: { value: 0 }, uNear: { value: .06 }, uFar: { value: 700 }, uExposure: { value: 1 }, uFogColor: this.U.uFogColor, uDmg: { value: 0 } } });
    // fx objects
    this.sel = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)), new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: .75 })); this.sel.visible = false; this.sel.renderOrder = 3; this.gFx.add(this.sel);
    this.crackTex = []; for (let s = 0; s < 10; s++) { const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d'); const rr = rng32(99); g.fillStyle = 'rgba(0,0,0,.75)'; for (let i = 0; i < 6 + s * 9; i++) { const x = (rr() * 16) | 0, y = (rr() * 16) | 0; g.fillRect(x, y, 1 + (rr() < .3 ? 1 : 0), 1); } const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; this.crackTex.push(t); }
    this.crack = new THREE.Mesh(new THREE.BoxGeometry(1.01, 1.01, 1.01), new THREE.MeshBasicMaterial({ map: this.crackTex[0], transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); this.crack.visible = false; this.crack.renderOrder = 3; this.gFx.add(this.crack);
    this.initParticles(); this.initWeather(); this.initHand();
    this.dayF = 1; this.rainF = 0; this.flash = 0; this.under = false; this.dimMode = 0; this.sunDirV = V3(0, 1, 0);
  }
  /* ----- quality / size ----- */
  applyPreset(name) {
    this.preset = name; const P = this.P = PRESETS[name]; this.U.uWind.value = P.wind; this.U.uWave.value = P.waves; this.skyU.uClouds.value = (P.clouds && CFG.clouds) ? 1 : 0;
    this.shSize = P.shadow || 1024;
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
      this.shR = name === 'ultra' ? 44 : 36;
      this.shCam.left = -this.shR; this.shCam.right = this.shR; this.shCam.top = this.shR; this.shCam.bottom = -this.shR; this.shCam.updateProjectionMatrix();
    }
    this.U.uSunStr.value = P.shadow ? .55 : .22; this.resize();
  }
  resize() {
    const dpr = Math.min((window.devicePixelRatio || 1) * this.P.pr, 2), w = Math.max(2, Math.floor(window.innerWidth * dpr)), h = Math.max(2, Math.floor(window.innerHeight * dpr));
    this.r.setPixelRatio(1); this.r.setSize(w, h, false); this.W = w; this.H = h; this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    if (this.postRT) {
      if (this.postRT.sc && this.postRT.sc.depthTexture) this.postRT.sc.depthTexture.dispose();
      for (const k in this.postRT) this.postRT[k].dispose();
      this.postRT = null;
      const u = this.compMat.uniforms; u.tScene.value = u.tDepth.value = u.tBloom1.value = u.tBloom2.value = null;
    }
    if (this.P.post) {
      const half = this.r.capabilities.isWebGL2 && !!(this.r.extensions.get('EXT_color_buffer_float') || this.r.extensions.get('EXT_color_buffer_half_float'));
      const depthOk = this.r.capabilities.isWebGL2 || !!this.r.extensions.get('WEBGL_depth_texture');
      const o = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, type: half ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: true, stencilBuffer: false };
      const bo = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, type: half ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false, stencilBuffer: false };
      const sc = new THREE.WebGLRenderTarget(w, h, o);
      if (depthOk) {
        sc.depthTexture = new THREE.DepthTexture(w, h, this.r.capabilities.isWebGL2 ? THREE.UnsignedIntType : THREE.UnsignedShortType);
        sc.depthTexture.minFilter = THREE.NearestFilter; sc.depthTexture.magFilter = THREE.NearestFilter;
      }
      const mk = (d) => new THREE.WebGLRenderTarget(Math.max(2, w >> d), Math.max(2, h >> d), bo);
      this.postRT = { sc, a: mk(1), b: mk(1), c: mk(2), d: mk(2) };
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
    this.time += dt; this.dimMode = dim; this.under = !!under;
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
    U.uMode.value = mode; U.uUnder.value = under ? 1 : 0;
    const su = this.skyU; su.uCover.value = .55 - rain * .3; su.uCloudCol.value.set(...lerp3([.12, .13, .2], lerp3([1, 1, 1], [1, .75, .6], sunset * .6), day)); if (rain > 0) su.uCloudCol.value.multiplyScalar(1 - rain * .4);
    this.amb.intensity = .55 + (dim === 0 ? .1 : .25); this.amb.color.setRGB(amb[0] * .9 + .1, amb[1] * .9 + .1, amb[2] * .9 + .1); this.dirL.intensity = .55 * sunI * (dim === 0 ? 1 : 0); this.dirL.position.copy(sun).multiplyScalar(50);
    this.entLight = dim === 0 ? lerp(.22, 1, day) * (1 - rain * .3) : (dim === 1 ? .8 : .7);
    const shOn = this.P.shadow && this.shRT && dim === 0 && h > .1 && !under; this.U.uShadowOn.value = shOn ? 1 : 0; this.shadowActive = !!shOn;
  }
  /* ----- frame ----- */
  render(dt, ctx) {
    const cam = this.cam, r = this.r; this.U.uCam.value.copy(cam.position); this.sky.position.copy(cam.position); this.skyU.uCam.value.copy(cam.position);
    this.updateWeather(dt, ctx); this.updateHand(dt, ctx);
    if (this.shadowActive && this.shRT) this.renderShadow();
    if (this.P.post && this.postRT) {
      const pr = this.postRT; r.setRenderTarget(pr.sc); r.clear(); r.render(this.scene, cam);
      const bl = (inp, out, dx, dy) => { this.blurMat.uniforms.tIn.value = inp.texture; this.blurMat.uniforms.dir.value.set(dx / out.width, dy / out.height); this.fsMesh.material = this.blurMat; r.setRenderTarget(out); r.render(this.fsScene, this.fsCam); };
      this.brightMat.uniforms.tIn.value = pr.sc.texture; this.brightMat.uniforms.thr.value = .85 + (1 - this.dayF) * .08; this.fsMesh.material = this.brightMat; r.setRenderTarget(pr.a); r.render(this.fsScene, this.fsCam);
      bl(pr.a, pr.b, 1, 0); bl(pr.b, pr.a, 0, 1); bl(pr.a, pr.c, 1, 0); bl(pr.c, pr.d, 0, 1); bl(pr.d, pr.c, 1, 0); bl(pr.c, pr.d, 0, 1);
      const u = this.compMat.uniforms; u.tScene.value = pr.sc.texture; u.tDepth.value = pr.sc.depthTexture; u.tBloom1.value = pr.a.texture; u.tBloom2.value = pr.d.texture; u.uRes.value.set(this.W, this.H); u.uTime.value = this.time; u.uUnder.value = this.under ? 1 : 0; u.uNear.value = cam.near; u.uFar.value = cam.far;
      u.uSSAO.value = pr.sc.depthTexture ? 1 : 0;
      u.uBloom.value = .35 + (1 - this.dayF) * .25; u.uExposure.value = this.dimMode === 0 ? 1.05 : 1.1; u.uDmg.value = ctx ? ctx.dmg || 0 : 0;
      cam.getWorldDirection(this._camDir);
      const sunDot = this.sunDirV.dot(this._camDir);
      const sp = this.sunDirV.clone().multiplyScalar(200).add(cam.position).project(cam);
      u.uSunPos.value.set(sp.x * .5 + .5, sp.y * .5 + .5);
      const sunFade = smooth(.1, .5, sunDot);
      u.uSunVis.value = (sunDot > .1 && sp.z < 1 && this.dayF > .05 && this.dimMode === 0 && !this.under) ? this.dayF * (1 - this.rainF) * sunFade : 0;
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
    const vis = [this.gTrans.visible, this.gFx.visible, this.sky.visible]; this.gTrans.visible = false; this.gFx.visible = false; this.sky.visible = false; if (this.hand) this.hand.visible = false;
    this.scene.overrideMaterial = this.shMat; r.setRenderTarget(this.shRT); r.clear(false, true, false); r.render(this.scene, cam); this.scene.overrideMaterial = null;
    this.gTrans.visible = vis[0]; this.gFx.visible = vis[1]; this.sky.visible = vis[2]; if (this.hand) this.hand.visible = true; r.setRenderTarget(null);
  }
  /* ----- selection / crack ----- */
  setSelection(sel, world) {
    if (!sel) { this.sel.visible = false; return; } const id = world.get(sel.x, sel.y, sel.z), b = BLOCKS[id]; if (!b) { this.sel.visible = false; return; }
    let box = [0, 0, 0, 1, 1, 1]; if (b.shape && !b.liquid) { const bs = shapeBoxes(b, world.getMeta(sel.x, sel.y, sel.z), (dx, dy, dz) => BLOCKS[world.get(sel.x + dx, sel.y + dy, sel.z + dz)], false); if (bs.length) { box = bs[0].slice(); for (const q of bs) { box[0] = Math.min(box[0], q[0]); box[1] = Math.min(box[1], q[1]); box[2] = Math.min(box[2], q[2]); box[3] = Math.max(box[3], q[3]); box[4] = Math.max(box[4], q[4]); box[5] = Math.max(box[5], q[5]); } } else box = [.25, 0, .25, .75, .8, .75]; }
    this.sel.visible = true; this.sel.scale.set((box[3] - box[0]) / 1, (box[4] - box[1]) / 1, (box[5] - box[2]) / 1); this.sel.position.set(sel.x + (box[0] + box[3]) / 2, sel.y + (box[1] + box[4]) / 2, sel.z + (box[2] + box[5]) / 2);
    this.crack.scale.copy(this.sel.scale); this.crack.position.copy(this.sel.position);
  }
  setCrack(stage) { if (stage < 0) { this.crack.visible = false; return; } this.crack.visible = true; this.crack.material.map = this.crackTex[Math.min(9, stage)]; this.crack.material.needsUpdate = true; }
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
