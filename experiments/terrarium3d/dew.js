import * as T from 'three'
const R=Math.random
export function condensation(scene,renderer){
 const N=1850,beads=[],cells=new Map(),dummy=new T.Object3D(),vp=new T.Vector2()
 let color,merges=0,slides=0
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,
  uniforms:{source:{value:null},resolution:{value:vp},flash:{value:0},dim:{value:1}},
  vertexShader:`varying vec2 q;varying float pixels;varying float trail;
  void main(){
   q=position.xy;trail=instanceColor.r;
   vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);
   gl_Position=projectionMatrix*p;pixels=length(instanceMatrix[0].xyz)*projectionMatrix[1][1]/max(.01,-p.z);
  }`,
  fragmentShader:`uniform sampler2D source;uniform vec2 resolution;uniform float flash,dim;
  varying vec2 q;varying float pixels,trail;
  void main(){
   vec2 a=q;a.x*=1.+.24*a.y+.055*sin(a.y*7.);
   float d=dot(a,a);if(d>=1.)discard;
   float z=sqrt(1.-d);float l=pixels*resolution.y;
   vec2 dir=vec2(a.x,a.y)*(.18+.64*d);
   vec3 color=texture2D(source,(gl_FragCoord.xy-dir*l)/resolution).rgb;
   float glint=pow(max(0.,dot(vec3(a,z),normalize(vec3(-.32,.58,.84)))),36.);
   float caustic=smoothstep(.26,.83,-q.y)*(.48+.52*z);
   vec3 sheen=vec3(.86,.94,1.)*(glint*1.17+.16*d*d+.48*caustic+max(0.,.7-l*.24)*.3);
   vec3 wet=color*(.86-.50*d)+sheen*(dim+flash*1.4);
   gl_FragColor=vec4(wet,(1.-smoothstep(.76,1.,d))*(.85-.66*trail)*min(1.,.18+l*.41));
  }`})
 mat.forceSinglePass=true
 const mesh=new T.InstancedMesh(new T.PlaneGeometry(2,2),mat,N*2)
 mesh.frustumCulled=false;mesh.renderOrder=11;mesh.visible=false;mesh.name='Condensation';scene.add(mesh)
 mesh.onBeforeRender=()=>{
  renderer.getDrawingBufferSize(vp)
  if(!color||color.image.width!==vp.x||color.image.height!==vp.y){
   color?.dispose();color=new T.FramebufferTexture(vp.x,vp.y);color.minFilter=color.magFilter=T.LinearFilter
   mat.uniforms.source.value=color
  }
  renderer.copyFramebufferToTexture(color)
 }
 const white=new T.Color(1,1,1),black=new T.Color(0,0,0)
 function draw(b,z,r,h,trail){
  const face=b.f,sgn=face<2?-1:1
  dummy.position.set(face%2?sgn*24.57:b.x,face%2?b.x:sgn*24.57,z)
  dummy.rotation.set(Math.PI/2,0,face%2?Math.PI/2:0,'ZXY')
  dummy.scale.set(r,h,1);dummy.updateMatrix()
  mesh.setMatrixAt(mesh.count,dummy.matrix);mesh.setColorAt(mesh.count++,trail?white:black)
 }
 function reset(){beads.length=mesh.count=merges=slides=0;mesh.visible=false}
 function update(t,dt,s){
  mat.uniforms.flash.value=s.flash;mat.uniforms.dim.value=.87-.28*s.storm-.43*s.night
  const target=Math.floor((s.quality===1?1100:N)*Math.min(1,s.rain*.76+s.wet*.31))
  for(let j=0;j<Math.min(target-beads.length,Math.ceil(dt*480));j++){
   beads.push({f:Math.floor(R()*4),x:R()*48.4-24.2,z:6.5+R()*52.6,r:.011+R()**3*.08,v:0,u:0,k:.22+R()**2*1.38})
  }
  cells.clear();mesh.count=slides=0
  for(let i=beads.length-1;i>=0;i--){
   const b=beads[i]
   b.r+=dt*(s.rain*.022*b.k-.0026-.007*(1-s.wet))
   if(b.r<.006||b.z<6.28){beads[i]=beads[beads.length-1];beads.pop();continue}
   b.r=Math.min(.205,b.r)
   b.v+=dt*6*(Math.max(0,b.r-(b.v>.1?.088:.129))*51-b.v)
   b.z-=b.v*dt;b.u=Math.min(2.1,(b.u+b.v*dt)*Math.exp(-dt*1.3));b.r-=dt*b.v*.0065
   if(b.v>.06){slides++;b.x+=Math.cos(t*5+b.z)*b.v*.026*dt}
   const key=b.f*1e6+Math.floor(b.x*2.5)*1024+Math.floor(b.z*2.5),other=cells.get(key)
   if(other&&(other.z-b.z)**2+(other.x-b.x)**2<(other.r+b.r)**2){
    other.r=Math.cbrt(other.r**3+b.r**3);merges++;b.r=0;continue
   }
   cells.set(key,b)
   draw(b,b.z,b.r,b.r*(1.09+.077*b.v),false)
   if(b.u>.18)draw(b,b.z+.5*b.u,b.r*.24,b.u*.5,true)
  }
  mesh.visible=mesh.count>0;mesh.instanceMatrix.needsUpdate=true
  if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
 }
 return {update,reset,mesh,beads,stats:()=>({beads:beads.length,merges,slides})}
}
