import * as T from 'three'
const R=Math.random,V=(...a)=>new T.Vector3(...a),between=(l,h)=>l+(h-l)*R(),clamp=T.MathUtils.clamp
// A discharge is a tree of indexed camera-facing strips in world space. Reuse the buffers on each stroke.
export function discharge(scene){
 const max=11000,g=new T.BufferGeometry(),ix=[]
 function attr(name,size){const a=new T.BufferAttribute(new Float32Array(max*2*size),size).setUsage(T.DynamicDrawUsage);g.setAttribute(name,a);return a}
 const pos=attr('position',3),tan=attr('tangent3',3),rail=attr('rail',4)
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
 uniforms:{light:{value:0},reach:{value:0}},vertexShader:`
 attribute vec3 tangent3;attribute vec4 rail;varying vec4 coord;
 void main(){
  vec4 p=modelViewMatrix*vec4(position,1.);
  vec2 d=(mat3(modelViewMatrix)*tangent3).xy;
  vec2 side=normalize(vec2(-d.y,d.x)+.000001);
  p.xy+=side*rail.x*rail.y*12.;
  coord=rail;gl_Position=projectionMatrix*p;
 }`,
 fragmentShader:`varying vec4 coord;uniform float light,reach;
 void main(){
  float head=1.-smoothstep(reach-.045,reach,coord.z);
  float x=abs(coord.x)*12.;float aa=max(.22,fwidth(x)*.7);
  float core=(1.-smoothstep(.55-aa,1.06+aa,x))*min(1.,1.8/aa);
  float a=head*coord.w*light;
  vec3 c=vec3(1.,.98,1.)*core*1.73+vec3(.53,.72,1.)*.66*exp(-.57*x*x)+vec3(.40,.46,.98)*.225*exp(-.043*x*x);
  gl_FragColor=vec4(c,clamp(a,0.,1.));
 }`})
 mat.forceSinglePass=true
 const bolt=new T.Mesh(g,mat);bolt.frustumCulled=false;bolt.visible=false;bolt.renderOrder=6;bolt.userData.reflectBolt=true;scene.add(bolt)
 let count=0,branches=0,active=null,next=Infinity,clock=0,lock=0
 function line(a,b,rough,ceiling=51.1){
  const pts=[a]
  function split(a,b,n){
   const d=a.distanceTo(b)
   if(n<=0||d<.36){pts.push(b);return}
   const m=a.clone().lerp(b,between(.39,.61)),k=d*rough
   m.x+=k*between(-1,1);m.y=Math.max(31,m.y+k*between(-.53,.53));m.z=clamp(m.z+k*between(-.73,.73),4,ceiling)
   split(a,m,n-1);split(m,b,n-1)
  }
  split(a,b,7);return pts
 }
 function path(points,w,level,start=0,end=.87){
  if(count+points.length>=max)return
  branches++
  const gain=level===0?1:level===1?between(.56,.91):between(.28,.66),D=V()
  let thickness=1
  for(let j=0;j<points.length;j++){
   const u=j/(points.length-1),p=points[j],b=count++*2
   D.subVectors(points[Math.min(j+1,points.length-1)],points[Math.max(0,j-1)]).normalize()
   thickness=.6*thickness+.4*between(.65,1.31)
   const radius=w*thickness*(1-(level?.91:.68)*u**1.8)
   for(let k=0;k<2;k++){
    pos.setXYZ(b+k,...p);tan.setXYZ(b+k,...D);rail.setXYZW(b+k,k?1:-1,radius,start+(end-start)*u,gain)
   }
   if(j)ix.push(b-2,b-1,b,b,b-1,b+1)
  }
 }
 function build(major){
  count=branches=ix.length=0
  const sign=R()<.65?1:-1,x=between(4,9),y=between(34,41)
  const origin=V(x+sign*between(6,13),y,between(49,51))
  const knee=V(x-sign*between(1,5),y+between(-2,4),between(38,44))
  const tip=V(between(3,9),y+between(-2,6),between(11,21))
  const pts=line(origin,knee,.16).slice(0,-1).concat(line(knee,tip,.21))
  const w=major?.235:.143
  // A large event continues out to a parent channel beyond the upper right edge.
  // Keep the riser outside the lamp footprint even when seen frontally.
  if(major){
   const shoulder=V(between(21,27),between(38,44),between(52,54))
   const feed=line(V(between(20,37),between(42,50),between(77,91)),shoulder,.17,94).slice(0,-1)
     .concat(line(shoulder,origin,.125,54))
   path(feed,w*.91,0,0,.31)
   for(let j=0;j<7;j++){
    const k=Math.floor(between(.23,.83)*feed.length),p=feed[k],D=between(4,16)
    path(line(p,V(p.x+D,p.y+between(-3,4),p.z-D*between(-.37,1.24)),.24,95),w*.33,2,.31*k/feed.length,.53)
   }
  }
  path(pts,w,0,major?.31:0,.89)
  const N=major?13:8
  for(let i=0;i<N;i++){
   const u=between(.09,.77),a=pts[Math.floor(u*(pts.length-1))]
   const h=(i%2?1:-1),l=(i<4?between(12,24):between(3,12))*(major?1:.74)
   const b=V(clamp(a.x+l*h,-29,23),between(33,49),clamp(a.z+l*between(-1,.40),8,51.1))
   const side=line(a,b,between(.17,.27)),s=major?.31+.54*u:.87*u
   path(side,w*between(.32,.57),1,s,s+.26)
   for(let j=0;j<l*.32;j++){
    const v=R()*.78+.1,p=side[Math.floor(v*(side.length-1))],d=between(1.5,7)
    const sub=line(p,V(p.x+h*d*between(-.54,1.28),Math.max(31,p.y+between(-2,2)),clamp(p.z+between(-d,d*.2),5,51.1)),.26)
    path(sub,w*.24,2,s+v*.26,s+v*.26+.17)
   }
  }
  if(!g.index)g.setIndex(new T.BufferAttribute(new Uint16Array(max*6),1).setUsage(T.DynamicDrawUsage))
  g.index.array.set(ix);g.index.needsUpdate=true;g.setDrawRange(0,ix.length)
  for(const a of [pos,tan,rail])a.needsUpdate=true
  return knee
 }
 function schedule(first=false){next=clock+(first?between(3.3,5.1):between(7.1,17.4))}
 function strike(s,type,force=false){
  if(!s.lightning||!s.power||(!force&&(clock<lock||active)))return null
  const p=R();type=type||(p<.24?'Distant':p<.45?'Sheet':p<.81?'Branch':'Major')
  const big=type==='Major',near=big||type==='Branch'
  const peak=big?1.03:near?.75:type==='Sheet'?.56:.28
  const source=near?build(big):V(between(-43,43),53,between(33,52))
  active={type,near,age:0,source,peak:peak*between(.93,1.11),distance:near?between(168,490):between(685,1640),
   lead:between(.075,.137),hold:big?.127:near?.07:.09,echo:R()<(big?.65:.29)?between(.23,.5):0,decay:between(.14,.24)*(near?1:1.8)}
  s.flashPos.copy(source);s.flashType=type;lock=clock+4.7;schedule()
  return active
 }
 function reset(s){active=null;next=Infinity;lock=0;bolt.visible=false;s.flash=0}
 function update(dt,s,fire,auto){
  clock+=dt
  if(auto&&s.weather==='Thunderstorm'&&s.storm>.6&&s.freq>0){
   if(next===Infinity)schedule(true)
   if(clock>next)fire()
   else next+=dt*(1-s.freq)
  }else next=Infinity
  if(!s.lightning||!s.power)reset(s)
  if(!active)return
  const a=active;a.age+=dt
  const t=a.age-a.lead,post=Math.max(0,t-a.hold)
  const envelope=t<0?.14*(a.age/a.lead)**2:Math.exp(-post/a.decay)+a.echo*Math.exp(-(((post-.19)/.041)**2))
  s.flash=envelope*a.peak*s.power
  mat.uniforms.light.value=s.flash*1.28;mat.uniforms.reach.value=1.24*Math.min(1,a.age/a.lead)
  bolt.visible=a.near&&s.flash>.012
  if(post>1.86){bolt.visible=false;s.flash=0;active=null}
 }
 return {update,strike,reset,bolt,get event(){return active},stats:()=>({branches:bolt.visible?branches:0,remaining:Math.max(0,lock-clock),vertices:bolt.visible?count*2:0})}
}
