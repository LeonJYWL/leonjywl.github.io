import * as T from 'three'
import {RoundedBoxGeometry} from './vendor/RoundedBoxGeometry.js'
const V=(...a)=>new T.Vector3(...a)
export function studio(scene,renderer,camera){
 const add=o=>{scene.add(o);return o}
 const physical=(c,r=.55,m=0)=>new T.MeshStandardMaterial({color:c,roughness:r,metalness:m})
 const graphite=physical(0x282a2d,.37,.69),aluminium=physical(0x797e84,.23,.74)
 const shine=new T.MeshBasicMaterial({color:0xfff2de,toneMapped:false})
 function box(x,y,z,w,d,h,m,r=.04,order=0){
  const ob=add(new T.Mesh(r?new RoundedBoxGeometry(w,d,h,2,r):new T.BoxGeometry(w,d,h),m))
  ob.position.set(x,y,z);ob.renderOrder=order
  return ob
 }
 box(0,0,-2.37,48.8,48.8,.64,graphite,.21)
 box(0,0,-1,51,51,2.3,graphite,.23).castShadow=true
 box(0,0,-.27,51.02,51.02,.08,aluminium)
 box(0,0,55.37,34,23,.79,graphite,.25)
 box(0,0,55.06,33.88,22.88,.26,aluminium,.12)
 box(0,0,54.925,33.32,22.32,.19,shine,.09)
 // Colourless faces and distinct laminated edges. Keep depth writes off on all transparent panels.
 const glass=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.FrontSide,uniforms:{glow:{value:1},wet:{value:0}},
 vertexShader:`varying vec3 n,p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;n=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
 fragmentShader:`varying vec3 n,p;uniform float glow,wet;
 void main(){vec3 N=normalize(n);vec3 ray=normalize(p-cameraPosition);vec3 r=reflect(ray,N);
 float f=pow(1.-abs(dot(ray,N)),4.);
 float edge=1.-smoothstep(.01,.12,min(min(25.-abs(p.x),25.-abs(p.y))+.45*min(abs(N.x),abs(N.y)),60.-p.z));
 float g=exp(-110.*pow(abs(r.z-.24),2.))*.18+exp(-2400.*pow(abs(r.x+.48),2.))*.21;
 vec3 c=vec3(.28,.36,.38)*(.13+f+g)*glow;
 gl_FragColor=vec4(c,clamp(.012+f*.21+g*.36+wet*.012,.0,.21));
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`})
 const seal=physical(0x739091,.2,.55);seal.transparent=true;seal.opacity=.64;seal.depthWrite=false
 const inner=physical(0x506365,.26,.5);inner.transparent=true;inner.opacity=.43;inner.depthWrite=false
 for(const i of [-1,1]){
  box(i*12,24.05,28,.4,.45,55.8,graphite,.13)
  box(i*12,16.8,55.58,.4,14.82,.48,graphite,.11)
  box(0,i*24.8,30,50,.4,60,glass,.032,9)
  box(i*24.8,0,30,.4,49.18,60,glass,.032,9)
  box(0,i*24.83,59.94,50,.32,.115,seal,.033,9)
  box(i*24.83,0,59.94,.32,49.44,.115,seal,.033,9)
  for (const j of [-1,1]){
   box(24.95*i,24.95*j,30,.094,.094,59.9,seal,.025,9)
   box(24.66*i,24.66*j,30,.112,.112,59.9,inner,.025,9)
  }
 }
 const dome=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{gain:{value:1},cold:{value:0},source:{value:V()},flash:{value:0},sheet:{value:0}},vertexShader:`varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec3 p;uniform float gain,cold,flash,sheet;uniform vec3 source;
 float hash(vec2 a){vec3 p=fract(vec3(a.xyx)*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
 float clouds(vec2 p){vec2 f=fract(p),i=floor(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
 void main(){vec3 d=normalize(p-cameraPosition);
 float h=exp(-14.*pow(abs(d.z-.02),2.));vec3 c=mix(vec3(.011,.012,.013),vec3(.009,.015,.025),cold);
 float angle=length(d-normalize(source-cameraPosition));
 vec2 q=d.xz*9.+d.y*4.;
 float haze=.42*clouds(q)+.33*clouds(q*2.4)+.17*clouds(5.36*q)+.08*clouds(q*11.);
 float aura=exp(-angle*angle*mix(43.,7.,sheet))*(.015+.064*haze)+.105*exp(-179.*angle*angle);
 gl_FragColor=vec4(c*(.49+.74*h)*gain+vec3(.49,.65,1.)*aura*flash,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`})
 const wall=add(new T.Mesh(new T.SphereGeometry(510,54,28),dome));wall.renderOrder=-3
 const floor=physical(0x17191b,.72,.17)
 floor.transparent=true;floor.depthWrite=false;floor.onBeforeCompile=sh=>{
  sh.vertexShader='varying vec3 surfacePos;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsurfacePos=position;')
  sh.fragmentShader='varying vec3 surfacePos;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
  vec2 dist=max(abs(surfacePos.xy)-vec2(24.95),vec2(0.));
  float contact=.12+.52*smoothstep(0.,2.,length(dist))+.36*smoothstep(1.,11.,length(dist));
  float falloff=exp(-.00019*dot(surfacePos.xy,surfacePos.xy));
  vec3 silver=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.28,.52,.2)))*vec3(.86,.97,1.07),.75);outgoingLight=(silver*falloff*.37+vec3(.0082,.0093,.0115)*(1.-falloff))*contact;
  diffuseColor.a=1.-smoothstep(39.,116.,length(surfacePos.xy));
  #include <opaque_fragment>`)
 }
 const base=add(new T.Mesh(new T.PlaneGeometry(1100,1100),floor));base.renderOrder=-2;base.position.z=-2.701;base.receiveShadow=true
 // Local high-dynamic-range studio probes, generated from strip and overhead lights.
 const hdr=new Float32Array(256*128*4)
 for(let y=0;y<128;y++)for(let x=0;x<256;x++){
  let u=x/256,v=y/128,lum=.06+.16*v+3.8*Math.exp(-((v-.78)**2*65+(u-.33)**2*27))+1.8*Math.exp(-((v-.52)**2*24+(u-.79)**2*2400))
  hdr.set([lum,lum*.977,lum*.964,1],(y*256+x)*4)
 }
 let tex=new T.DataTexture(hdr,256,128,T.RGBAFormat,T.FloatType);tex.mapping=T.EquirectangularReflectionMapping;tex.needsUpdate=true
 const pm=new T.PMREMGenerator(renderer),probe=pm.fromEquirectangular(tex);scene.environment=probe.texture;tex.dispose();pm.dispose()
 const ambient=add(new T.HemisphereLight(0xffefe0,0xbaa899,.66));ambient.position.set(0,0,12)
 const key=add(new T.DirectionalLight(0xffebe0,2.25))
 key.target.position.set(0,0,17);add(key.target);key.castShadow=true
 key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{near:1,far:178,left:-41,right:41,top:41,bottom:-41});key.shadow.normalBias=.036;key.shadow.bias=-.00016;key.shadow.radius=2.2
 const rim=add(new T.DirectionalLight(0xffccb1,1.7));rim.position.set(-5,43,50)
 const sky=add(new T.DirectionalLight(0x9ac9ff,1.14));sky.position.set(46,-3,39)
 const fill=add(new T.DirectionalLight(0xfff5ec,.7));fill.position.set(2,-40,14)
 const panel=add(new T.PointLight(0xffedd9,510,72,1.8));panel.position.set(-3,-4,57)
 const lightning=add(new T.PointLight(0xb5d8ff,0,152,2));lightning.position.set(12,25,55)
 const frost=new T.Color(0xd8e7ff),cool=new T.Color(0x7097ce),warm=new T.Color(0xffead6)
 scene.fog=new T.FogExp2(0x173c3a,0)
 function update(s){
  const {night:n,storm:h,light:l,flash:f,rain:r,bearing:d}=s,dim=l*(1-.59*n-.46*h-.09*r)
  key.position.set(74*Math.cos(d),74*Math.sin(d),88)
  key.position.lerp(s.flashPos,Math.min(1,f*1.13));key.position.z+=22*f
  key.intensity=2.12*dim+f*1.88;key.color.copy(warm).lerp(cool,n+h).lerp(frost,Math.min(1,f))
  ambient.intensity=.53*dim+.21*f;ambient.color.copy(warm).lerp(cool,n+h)
  rim.intensity=1.43*l*(1-.94*n-.86*h);sky.intensity=l*(.85-.17*n+.19*h)+1.32*f
  fill.intensity=.73*dim;fill.color.copy(warm).lerp(cool,n+h)
  panel.intensity=540*l*(1-.51*n-.72*h)
  lightning.position.copy(s.flashPos);lightning.intensity=f*5250
  shine.color.setRGB(1,.93,.82).multiplyScalar(l*(1-.59*n-.64*h)+f*.4)
  glass.uniforms.glow.value=dim+f*3.7;glass.uniforms.wet.value=s.wet;seal.emissive.setRGB(.09,.123,.14).multiplyScalar(dim+f*4)
  dome.uniforms.gain.value=dim+.48*h+.28*f;dome.uniforms.cold.value=h+n
  dome.uniforms.source.value.copy(s.flashPos);dome.uniforms.flash.value=f;dome.uniforms.sheet.value=s.flashType==='Sheet'?1:0
  scene.environmentIntensity=.36*dim+.42*f
  scene.fog.density=camera.position.z<5.96&&Math.max(Math.abs(camera.position.x),Math.abs(camera.position.y))<24.65?.041:0
 }
 return {update,key,lightning,glass}
}
