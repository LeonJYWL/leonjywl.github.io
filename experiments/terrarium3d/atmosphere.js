import {sampleWind,windGLSL,displacement} from './wind.js'
import * as T from 'three'
const V=T.Vector3, rand=Math.random, tau=2*Math.PI, U=(a,b)=>a+(b-a)*rand()
const finish=`
#include <tonemapping_fragment>
#include <colorspace_fragment>
`
export function atmosphere({scene,camera,ground,water,canopy}){
  const objs=[]
  const add=(o,z,name)=>{
    o.frustumCulled=false;o.renderOrder=z;o.name=name;objs.push(o);scene.add(o)
    return o
  }
  const light={value:1},time={value:0},fog={value:0}
  const alpha={transparent:true,depthWrite:false,depthTest:true}
  const {N,field,texture}=ground.rainLayer
  const wetField=new Float32Array(field.length),crowns=new Float32Array(N*N)
  const pixel=(x,y)=>((x*.02+.5)*N|0)+N*((y*.02+.5)*N|0)
  const source={value:new V(0,40,45)},bolt={value:0},breeze={value:new T.Vector2()}
  const w={},center=new V()
  let rebuild=0
  function intercept(t,s){
    crowns.fill(0)
    for(const q of ground.rainLayer.leaves){
      if(q.taken)continue
      const p=q.p
      displacement(p,t,s,ground.rainLayer.kick,center).add(p)
      if(Math.max(Math.abs(center.x),Math.abs(center.y))>24.2)continue
      const i=pixel(center.x,center.y)
      for(const j of [i-1,i+1,i-N,i+N,i])crowns[j]=Math.max(crowns[j],center.z)
    }
    rebuild=t+.087
  }
  // One bounded dynamic batch for incident streaks and ballistic secondary drops.
  const cloud=Array.from({length:5800},()=>({})),spray=Array.from({length:1850},()=>({life:0}))
  const geometry=new T.InstancedBufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,1,1,0,-1,1,0],3))
  geometry.setIndex([0,1,2,0,2,3])
  function attr(g,key,n){
    const a=new T.InstancedBufferAttribute(new Float32Array(n*4),4).setUsage(T.DynamicDrawUsage)
    g.setAttribute(key,a);return a
  }
  const head=attr(geometry,'head',cloud.length+spray.length),trail=attr(geometry,'trail',head.count)
  const rain=add(new T.Mesh(geometry,new T.ShaderMaterial({...alpha,uniforms:{light,source,bolt},
    vertexShader:`attribute vec4 head,trail;varying vec2 v; varying float alpha,glow;
    uniform vec3 source;uniform float bolt;
    void main(){
      vec3 p=(viewMatrix*vec4(head.xyz,1.)).xyz;
      vec3 d=mat3(viewMatrix)*trail.xyz;
      float fuzz=smoothstep(110.,230.,-p.z), nearBlur=1.-smoothstep(1.8,16.,-p.z);
      float width=head.w*(1.+fuzz*.48+nearBlur*1.4);
      float z=position.y;
      vec2 dir=normalize(d.xy+vec2(.0001,0.));
      p.xy+=vec2(dir.y,-dir.x)*(width*position.x*(1.-z*.49));
      p+=d*z;
      glow=bolt*(.3+1.62/(1.+.00042*dot(source-head.xyz,source-head.xyz)));
      alpha=trail.w*(1.-.78*nearBlur-.26*fuzz);
      v=position.xy;gl_Position=projectionMatrix*vec4(p,1.);
    }`,
    fragmentShader:`uniform float light;varying vec2 v; varying float alpha,glow;
    void main(){
      float f=(1.-smoothstep(.0,.96,abs(v.x)))*smoothstep(0.,.08,v.y)*pow(1.-v.y,.87);
      float glint=exp(-pow(abs(v.y-.19)*12.,2.));
      gl_FragColor=vec4(vec3(.65,.84,1.)*(light+glow*1.8+.43*glint),min(.94,alpha*f*(1.+.9*glow+.24*glint)));
      ${finish}
    }`
  })),7,'Rain • vertical shear and rebound')
  let count=0,sp=0,rippleTime=-1,last=0,ring=0,fieldTTL=0
  function stroke(x,y,z,dx,dy,dz,width,a){
    head.setXYZW(count,x,y,z,width);trail.setXYZW(count++,dx,dy,dz,a)
  }
  // A ridged circular sheet, swelling, folding and fading after each impact.
  const splats=Array.from({length:260},()=>({life:0})),rg=new T.InstancedBufferGeometry()
  const verts=[],tri=[],segments=58,slices=3
  for(let i=0;i<=segments;i++){
    const a=tau*i/segments
    for(let j=0;j<=slices;j++){
      const k=i*(slices+1)+j,l=k+slices+1
      verts.push(Math.cos(a),Math.sin(a),j/slices)
      if(i<segments&&j<slices)tri.push(k,k+1,l+1,k,l+1,l)
    }
  }
  rg.setAttribute('position',new T.Float32BufferAttribute(verts,3));rg.setIndex(tri)
  const origin=attr(rg,'origin',splats.length),stage=attr(rg,'stage',splats.length)
  const skirts=add(new T.Mesh(rg,new T.ShaderMaterial({...alpha,side:T.DoubleSide,uniforms:{light,bolt},
   vertexShader:`attribute vec4 origin,stage; varying vec4 layer;
    void main(){
      float t=stage.x,z=position.z;
      float a=atan(position.y,position.x)+stage.y;
      float teeth=4.+floor(stage.y*.76);
      float ridge=.5+.5*cos(a*teeth+1.36*sin(a*3.+stage.y)+.31*sin(5.*a+t));
      float spike=pow(ridge,1.8)*(.71+.29*cos(11.*a));
      float q=.5+.5*cos(3.*a+stage.y+1.12*cos(a*7.));
      float h=origin.w*sqrt(max(0.,4.*t*(1.-t)))*(.125+q*.24+spike*.41);
      vec3 p=origin.xyz;
      p.xy+=position.xy*origin.w*(.15+sqrt(t)*.77+z*z*.23+.08*q+.044*spike);
      p.z+=z*h-.014*(1.-z);
      layer=vec4(z,t,spike,q);
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
   fragmentShader:`varying vec4 layer; uniform float light,bolt;
    void main(){
      float z=layer.x,t=layer.y,q=layer.w;
      float rim=smoothstep(.71,1.,z),foot=exp(-14.*z);
      float highlight=pow(q,3.)*.4+.6*layer.z;
      float scatter=.16+rim*.26+.4*foot+highlight;
      float opacity=(1.-t*t)*(.045+.11*foot+rim*(.12+highlight)+.24*highlight);
      gl_FragColor=vec4(vec3(.61,.85,.99)*scatter*(light+bolt*1.5),opacity);
      ${finish}
    }`
  })),7,'Rain • splash coronas')
  skirts.material.forceSinglePass=true
  function impact(x,y,z,t,leaf=false,force=false,age=0){
    const pool=!leaf&&z<=6.001,id=4*pixel(x,y)+(leaf?2:0)
    if(pool)wetField[id+1]=255
    else {
      const wet=id+(leaf?1:0)
      wetField[wet]=Math.min(255,wetField[wet]+58);wetField[id+(leaf?0:1)]=255
    }
    if(pool&&t>rippleTime){
      water.ripple(x,y,force?.4:U(.19,.34));rippleTime=t+U(.022,.057)
    }
    if(!force&&rand()>(pool?.089:leaf?.024:.057))return
    if(pool){
      z=water.height?.(x,y)??6
      const a=splats[ring++%splats.length]
      a.x=x;a.y=y;a.z=z;a.life=a.duration=U(.073,.148);a.size=U(.092,.34);a.phase=U(0,tau);a.advance=age
    }
    const angle=U(0,tau),m=pool?7:leaf?2:3
    for(let j=0;j<m;j++){
      const p=spray[sp++%spray.length],v=U(4,21),a=angle+j*tau/m+U(-.22,.22)
      p.x=x;p.y=y;p.z=z+.025;p.vx=v*Math.cos(a);p.vy=v*Math.sin(a)
      p.vz=U(10,pool?43:31);p.advance=age;p.life=2*p.vz/981;p.width=U(.026,.081)
    }
  }
  function restart(p,s,t,fresh,dt=0){
    p.x=U(-24.3,24.3);p.y=U(-24.3,24.3)
    const f=rand()
    p.speed=U(118,156)+89*f;p.shutter=U(.0055,.0145)
    // Uniform sub-frame birth avoids synchronous horizontal bands during heavy frames.
    const floor=Math.max(6,ground(p.x,p.y),crowns[pixel(p.x,p.y)])
    const travel=p.speed*(.89+.15*s.rain)*dt
    p.z=fresh?U(floor,54.35):54.35-rand()*Math.min(54.35-floor,travel+.48)
    p.width=U(.024,.043)+.037*f;p.a=U(.15,.53)*(.72+f*.68)
    sampleWind(p.x,p.y,p.z,t,s,w)
    p.drift=U(41,72)
    p.vx=w.x*p.drift*Math.min(1,(24.4+Math.sign(w.x)*p.x)*.108)
    p.vy=w.y*p.drift*Math.min(1,(24.4+Math.sign(w.y)*p.y)*.108)
  }
  // Sample alpha lobes once, then recover the actual curved lamina by UV
  // barycentrics. The bead travels on this path before gravity takes over.
  function runoffPaths(o){
    const canvas=document.createElement('canvas'),K=192
    canvas.width=canvas.height=K
    const ctx=canvas.getContext('2d')
    ctx.drawImage(o.material.map.image,0,0,K,K)
    const rgba=ctx.getImageData(0,0,K,K).data
    const {position,uv}=o.geometry.attributes,ii=o.geometry.index.array
    const a=new T.Vector2(),b=new T.Vector2(),c=new T.Vector2()
    function sample(u,v){
      for(let k=0;k<ii.length;k+=3){
        const i=ii[k],j=ii[k+1],l=ii[k+2]
        a.fromBufferAttribute(uv,i);b.fromBufferAttribute(uv,j).sub(a);c.fromBufferAttribute(uv,l).sub(a)
        const x=u-a.x,y=v-a.y,d=b.x*c.y-b.y*c.x
        if(Math.abs(d)<1e-6)continue
        const f=(x*c.y-y*c.x)/d,g=(b.x*y-b.y*x)/d
        if(f<-.0001||g<-.0001||f+g>1.0001)continue
        return new V().fromBufferAttribute(position,i).multiplyScalar(1-f-g)
          .addScaledVector(new V().fromBufferAttribute(position,j),f)
          .addScaledVector(new V().fromBufferAttribute(position,l),g)
      }
      return null
    }
    const paths=[]
    for(let j=0;j<44;j++){
      const angle=j*tau/44,x=Math.cos(angle),y=Math.sin(angle)
      let length=0
      for(let i=12;i<100;i++){
        const u=.5+i*x/K,v=.525+i*y/K
        if(u<0||v<0||u>=1||v>=1)break
        if(rgba[((u*K|0)+((1-v)*K|0)*K)*4+3]>150)length=i
        else if(i-length>3)break
      }
      if(length<24)continue
      const path=Array.from({length:8},(_,i)=>{
        const r=length*(.25+.75*i/7)/K
        return sample(.5+r*x,.525+r*y)
      })
      if(path.every(Boolean))paths.push(path)
    }
    return paths
  }
  const micro=[],edgePoints=[],orientation=new T.Matrix4()
  for(const o of scene.children)if(o.userData.group==='LEAVES' && o.isInstancedMesh){
    const paths=runoffPaths(o)
    if(!paths.length)continue
    for(let i=0;i<o.count;i+=8){
      o.getMatrixAt(i,orientation)
      if(!i&&o.name==='Palm0'){
        // Persisting drops of a few tenths of a millimetre in the macro shot.
        const normal=new V(0,0,1).transformDirection(orientation)
        for(let k=0;k<paths.length;k+=2){
          const route=paths[k],j=Math.floor(U(0,5.99))
          const a=route[j],b=route[j+1]
          micro.push({p:a.clone().applyMatrix4(orientation),q:b.clone().applyMatrix4(orientation),
            blade:o,normal,tip:Math.min(1.67,a.y+.97),rad:U(.013,.04),phase:U(0,tau)})
        }
      }
      let path,lowest=Infinity
      for(const route of paths){
        const z=center.copy(route[7]).applyMatrix4(orientation).z
        if(z<lowest){lowest=z;path=route}
      }
      const knots=path.map(p=>({tip:Math.min(1.67,p.y+.97),p:p.clone().applyMatrix4(orientation)}))
      edgePoints.push({knots,p:knots[7].p,blade:o,index:i,priority:o.name==='Palm0'&&!i})
    }
  }
  edgePoints.sort((a,b)=>Number(b.priority)-Number(a.priority))
  const tips=Array.from({length:Math.min(239,edgePoints.length)},(_,i)=>({
    ...edgePoints[Math.floor(i/Math.min(239,edgePoints.length)*edgePoints.length)],
    phase:rand(),velocity:0,fall:false,z:0,x:0,y:0
  }))
  const beads=add(new T.InstancedMesh(new T.SphereGeometry(1,12,9),new T.ShaderMaterial({
    ...alpha,uniforms:{light},
    vertexShader:`varying vec3 N,P;
    void main(){vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);P=-p.xyz;
      N=normalize(normalMatrix*mat3(instanceMatrix)*normal); gl_Position=projectionMatrix*p;}`,
    fragmentShader:`varying vec3 N,P;uniform float light;
    void main(){vec3 n=normalize(N);float f=pow(1.-max(0.,dot(n,normalize(P))),2.);
      float hit=pow(max(0.,dot(n,normalize(vec3(-.26,.56,.73)))),28.);
      float glow=pow(max(0.,dot(n,normalize(vec3(.21,-.67,.64)))),6.);
      gl_FragColor=vec4(vec3(.8,.92,1.)*light*(.016+hit*2.+glow*.82+.62*f),
        .31+.35*f+.52*hit+.23*glow);${finish}}`
  }),tips.length+micro.length),8,'Maple • margin runoff')
  beads.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const mat=new T.Matrix4()
  const delta=new V()
  let n=0
  function bead(x,y,z,w,d,h){mat.makeScale(w,d,h);mat.setPosition(x,y,z);beads.setMatrixAt(n++,mat)}
  // Overlapping veils in world space are clipped to the glass volume.
  const haze=add(new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
    ...alpha,uniforms:{light,time,fog,source,bolt,breeze},
    vertexShader:`${windGLSL} uniform vec2 breeze; varying vec2 v;varying vec3 wp;varying float seed;uniform float time;
      void main(){
        v=uv*2.-1.;vec3 p=instanceMatrix[3].xyz;seed=p.x;
        p.xy+=vec2(sin(.29*time+p.x),cos(.26*time+p.y))*1.7+sampleWind(p,time,breeze)*4.;
        vec3 offset=vec3(position.xy*vec2(23.,9.),0.)*mat3(viewMatrix);
        wp=p+offset;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
      }`,
    fragmentShader:`varying vec2 v;varying vec3 wp;varying float seed;uniform float time,light,fog,bolt;uniform vec3 source;
    float hash(vec2 p){return fract(sin(dot(p,vec2(12.305,47.42)))*13911.4);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
    void main(){
      float d=dot(v,v);if(d>=1.)discard;
      vec2 p=v*2.7+vec2(seed-.2*time,0.);
      float h=.16+.44*noise(p)+.31*noise(p*2.67)+.09*noise(p*7.);
      float a=.21*fog*h*pow(1.-d,1.7)*(1.-smoothstep(20.,24.5,max(abs(wp.x),abs(wp.y))))*smoothstep(5.8,7.,wp.z);
      gl_FragColor=vec4(vec3(.51,.58,.62)*light+vec3(.4,.53,.8)*bolt*2.8/(1.+.00034*dot(source-wp,source-wp)),a);${finish}
    }`
  }),26),6,'Low cloud')
  for(let i=0;i<26;i++){
    const x=U(-20,20),y=U(-19,17)
    haze.setMatrixAt(i,mat.makeTranslation(x,y,Math.max(6,Math.min(13,ground(x,y)))+U(.55,4.3)))
  }
  function update(t,dt,s){
    if(!(dt>0))return
    dt=Math.min(dt,.085)
    const r=Math.max(0,Math.min(1,s.rain)),wet=s.wet
    light.value=.19+.78*s.light*(1-.36*s.storm-.54*s.night)+1.1*s.flash
    if(s.flashPos)source.value.copy(s.flashPos)
    bolt.value=s.flash;time.value=t;fog.value=s.mist+.15*r
    breeze.value.set(Math.cos(s.dir)*s.wind,Math.sin(s.dir)*s.wind)
    haze.visible=fog.value>.003
    count=0
    const amount=Math.floor(cloud.length*Math.pow(r,1.45)*[.55,.55,.8,1][s.quality])
    if(amount&&t>=rebuild)intercept(t,s)
    const lag=1-Math.exp(-dt*11)
    for(let i=0;i<amount;i++){
      const p=cloud[i]
      if(i>=last)restart(p,s,t,true)
      sampleWind(p.x,p.y,p.z,t,s,w)
      p.vx+=(w.x*p.drift*Math.min(1,(24.4+Math.sign(w.x)*p.x)*.108)-p.vx)*lag
      p.vy+=(w.y*p.drift*Math.min(1,(24.4+Math.sign(w.y)*p.y)*.108)-p.vy)*lag
      const v=p.speed*(.89+.15*r)
      p.z-=dt*v;p.x+=dt*p.vx;p.y+=dt*p.vy
      if(Math.abs(p.x)>24.33||Math.abs(p.y)>24.33)restart(p,s,t,false,dt)
      else {
        const c=crowns[pixel(p.x,p.y)],clip=Math.max(6,ground(p.x,p.y),c)
        if(p.z<clip){
          if(clip-p.z<dt*v+.5){
            const age=Math.min(dt,(clip-p.z)/v)
            impact(p.x-age*p.vx,p.y-age*p.vy,clip,t,c===clip,false,age)
          }
          restart(p,s,t,false,dt)
        }
      }
      const exposure=Math.min(p.shutter,(54.48-p.z)/v)
      stroke(p.x,p.y,p.z,-p.vx*exposure,-p.vy*exposure,v*exposure,p.width,p.a*(.79+.38*r))
    }
    last=amount
    for(const p of spray)if(p.life>0){
      const step=p.advance??dt;p.advance=null
      p.life-=step;p.x+=step*p.vx;p.y+=step*p.vy;p.z+=step*(p.vz-490.5*step);p.vz-=step*981
      if(p.life>0&&Math.max(Math.abs(p.x),Math.abs(p.y))<24.38)stroke(p.x,p.y,p.z,-p.vx*.006,-p.vy*.006,-p.vz*.006,p.width,.79)
    }
    rain.visible=count>0;geometry.instanceCount=count;head.needsUpdate=trail.needsUpdate=true
    let m=0
    for(const a of splats)if(a.life>0){
      a.life-=a.advance??dt;a.advance=null
      if(a.life<0)continue
      origin.setXYZW(m,a.x,a.y,a.z,a.size);stage.setXYZW(m++,1-a.life/a.duration,a.phase,0,0)
    }
    rg.instanceCount=m;skirts.visible=!!m;origin.needsUpdate=stage.needsUpdate=true
    n=0
    for(const q of tips){
      if(q.fall){
        q.z-=dt*(q.velocity+490.5*dt);q.velocity+=981*dt
        sampleWind(q.x,q.y,q.z,t,s,w)
        q.x+=w.x*dt*7;q.y+=w.y*dt*7
        const h=Math.max(6,ground(q.x,q.y))
        if(q.z<=h||Math.max(Math.abs(q.x),Math.abs(q.y))>24.31){impact(q.x,q.y,h,t,false,true);q.phase=0;q.fall=false;continue}
        bead(q.x,q.y,q.z,.049,.049,.091)
      }else if(wet>.118&&(!q.blade||q.blade.instanceMatrix.array[16*q.index+14])){
        const at=4*pixel(q.p.x,q.p.y)
        const hit=wetField[at+2]/255
        q.phase+=dt*(.23*r+.12*hit+.052*wet)
        const a=.084*Math.sqrt(q.phase)*Math.sqrt(wet)*Math.min(1,(wet-.118)*14)
        const index=Math.min(6.999,7.72*q.phase),i=index|0,k=q.knots[i],l=q.knots[i+1]
        const p=center.copy(k.p).lerp(l.p,index-i)
        const tip=k.tip+(l.tip-k.tip)*(index-i)
        displacement(p,t,s,ground.rainLayer.kick,delta,tip,hit)
        q.x=p.x+delta.x;q.y=p.y+delta.y;q.z=p.z+delta.z+a*(.42-.93*Math.max(0,(q.phase-.83)/.17))
        bead(q.x,q.y,q.z,a,a,a*(.87+.63*q.phase))
        if(q.phase>=1){q.fall=true;q.velocity=1}
      }
    }
    if(wet>.118)for(const q of micro){
      if(!q.blade.instanceMatrix.array[14])continue
      const a=q.rad*Math.sqrt(wet)*Math.min(1,(wet-.118)*14)*(.9+.1*Math.sin(q.phase+t*.8))
      const p=center.copy(q.p).lerp(q.q,.5+.4*Math.sin(q.phase+t*.17))
      displacement(p,t,s,ground.rainLayer.kick,delta,q.tip,wetField[4*pixel(p.x,p.y)+2]/255)
      p.add(delta).addScaledVector(q.normal,.5*a)
      bead(p.x,p.y,p.z,a,a,a)
    }
    beads.count=n;beads.visible=n>0;beads.instanceMatrix.needsUpdate=true
    if(amount||n)fieldTTL=65
    if((fieldTTL-=dt)>0){
      const linger=Math.exp(-dt*.089),hit=Math.exp(-dt*8.5)
      for(let i=0;i<field.length;i+=4){
        field[i]=wetField[i]*=linger;field[i+1]=wetField[i+1]*=hit
        field[i+2]=wetField[i+2]*=hit;field[i+3]=wetField[i+3]*=linger
      }
      texture.needsUpdate=true
    }
  }
  function reset(){
    last=count=sp=ring=n=rebuild=fieldTTL=0;rippleTime=-1
    for(const group of [spray,splats])for(const p of group)p.life=0
    for(const q of tips){q.fall=false;q.phase=rand()}
    field.fill(0);wetField.fill(0);texture.needsUpdate=true
    rain.visible=beads.visible=skirts.visible=haze.visible=false
    geometry.instanceCount=rg.instanceCount=beads.count=0
  }
  function stats(){return {rain:last,rainSplash:count-last,crowns:rg.instanceCount,leafDrops:n,mist:haze.visible?haze.count:0}}
  function dispose(){for(const o of objs){scene.remove(o);o.geometry.dispose();o.material.dispose();o.dispose?.()}}
  reset()
  return {update,stats,reset,dispose}
}
