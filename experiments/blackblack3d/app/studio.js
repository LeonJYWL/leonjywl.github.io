import * as T from '../vendor/three.module.js'

// Panels in the photographer's frame. The model turns inside this room.
const V=T.Vector3
function room(renderer){
 const s=new T.Scene()
 const shell=new T.Mesh(new T.SphereGeometry(35,48,32),new T.MeshBasicMaterial({side:T.BackSide,color:new T.Color(.162,.18,.217)}))
 s.add(shell)
 const card=(x,y,z,w,h,p,roll=0,b=0)=>{
  const m=new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{flux:{value:new V(p*(1-b),p,p*(1+b))}},
    vertexShader:'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader:`varying vec2 v; uniform vec3 flux;
    void main(){
      vec2 edge=abs(2.*v-1.);
      float a=(1.-smoothstep(.67,1.,edge.x))*(1.-smoothstep(.84,1.,edge.y));
      gl_FragColor=vec4(flux*a*(.45+.55*v.y)+.05,1.);
    }`
  })
  const o=new T.Mesh(new T.PlaneGeometry(w,h),m)
  o.position.set(x,y,z).normalize().multiplyScalar(10);o.lookAt(0,0,0);o.rotateZ(roll)
  s.add(o)
 }
 card(-8,7,2,11,6,3.85,-.4,.052)
 card(-4,8,2,12,.88,13,.45,.015)
 card(9,3,3,3.3,15,8.4,-.31,-.03)
 card(9,3,-2,1.3,16,8,-.31,.06)
 card(-9,-1,-1,1.5,16,10.5,-.14,.038)
 card(-5,-7,4,9,2.7,2.4,-.36,-.084)
 card(1,4,-9,14,7,8.8,-.28,.077)
 card(4,-8,-7,9,1.2,5,.23,.05)
 card(-3,-2,10,10,8,1.11,.15,.04)
 card(-5,6,7,6,2,.97,-.39,.095)
 card(-4,5,8,9,.54,3.4,-.41,.063)
 card(6,-5,7,1.1,10,2.6,-.51)
 const pm=new T.PMREMGenerator(renderer)
 const env=pm.fromScene(s,0,.1,70,{size:256})
 pm.dispose();s.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
 return env
}
function sapphire(){
 return new T.ShaderMaterial({
  name:'Sapphire · dual AR',transparent:true,depthWrite:false,side:T.FrontSide,toneMapped:false,
  uniforms:{screenTex:{value:null},size:{value:new T.Vector2()},light:{value:1},pick:{value:0},shift:{value:1}},
  vertexShader:`varying vec3 eyeN,eyeP;
    void main(){eyeN=normalMatrix*normal; vec4 mv=modelViewMatrix*vec4(position,1.);
    eyeP=-mv.xyz;gl_Position=projectionMatrix*mv;}`,
  fragmentShader:`varying vec3 eyeN,eyeP;
    uniform vec2 size;uniform float light,pick,shift;uniform sampler2D screenTex;
    float box(vec3 r,vec3 d,vec2 halfw,float tilt) {
      vec3 n=normalize(d),x=normalize(cross(n,vec3(0.,1.,0.))),y=cross(n,x);
      vec2 uv=vec2(dot(r,x),dot(r,y))/max(dot(r,n),.001);
      uv=mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt))*uv;
      vec2 k=1.-smoothstep(halfw*.31,halfw,abs(uv));
      return k.x*k.y*step(.1,dot(r,n));
    }
    void main(){
      vec3 n=normalize(eyeN), v=normalize(eyeP),r=reflect(-v,n);
      float t=1.-clamp(dot(v,n),0.,1.);
      float g=box(r,vec3(-6,7,5),vec2(.67,.43),-.44)
        +.94*box(r,vec3(9,3,3),vec2(.14,1.),.32)
        +.5*box(r,vec3(3,-7,6),vec2(.6,.23),.45)
        +.42*box(r,vec3(-1,1,7),vec2(.77,.32),.58);
      vec2 uv=gl_FragCoord.xy/size;
      vec3 through=refract(-v,n,.565);
      vec2 delta=(v.xy+through.xy)*(.15+6.*t*t)*shift/size;
      vec4 bg=texture2D(screenTex,uv+delta);
      vec3 coating=vec3(.62,.816,1.)*light;
      float f=.005+.43*pow(t,3.);
      vec3 result=mix(bg.rgb,coating*(.26+.52*g),f)+coating*(g*(.029+.13*t)+.008);
      result+=pick*vec3(.051,.055,.057);
      if(light<.6){
        vec3 halo=vec3(0.);
        for(int i=0;i<8;i++){
          float a=float(i)*.7854;
          vec2 dir=vec2(cos(a),sin(a))/size;
          halo+=max(texture2D(screenTex,uv+dir*3.).rgb-.14,vec3(0.));
          halo+=.55*max(texture2D(screenTex,uv+dir*7.).rgb-.14,vec3(0.));
        }
        result+=halo*.008*(1.-smoothstep(.12,.6,light));
      }
      float alpha=mix(.084+g*.105+.52*f,bg.a,bg.a);
      gl_FragColor=vec4(mix(coating*.38,result,bg.a),alpha);
    }`
 })
}
const finish={
 'mirror':[.006,.43,.091],'directional lap':[.019,.58,.31],'longitudinal grain':[.02,.57,.25],
 'positive ablation':[.019,.42,.45],'dial ground':[.014,.29,.445],'wave crowns':[.012,.65,.158],
 'diamond cut PVD':[.095,.84,.175],'scale relief':[.097,.77,.195],'laser legend':[.216,.56,.25],
 'straight grain':[.475,.93,.298],'pearl':[.515,.89,.32],
 'charcoal':[.011,.012,.65],'satin ridge':[.016,.084,.47]
}
function calibrate(m){
 const name=m.name.split('•').pop().trim()
 if(finish[name]){
  const [c,k,r]=finish[name]
  m.color.setRGB(c,c*1.011,c*1.025);m.roughness=r;m.metalness=k
 }
 if(name==='mirror')m.clearcoat=.48
 if(name==='bearing'){m.color.setRGB(.47,.001,.108);m.metalness=.61;m.clearcoat=1;m.roughness=.114}
 if(name==='calibre inscriptions'){m.color.setRGB(.32,.003,.008);m.roughness=.25}
 if(m.map)m.map.anisotropy=8
 if(m.name.startsWith('LUME_')){m.roughness=.53;m.color.multiplyScalar(1.16)}
 if(name==='calibre inscriptions'){m.metalness=.68;m.color.setRGB(.265,.001,.002);m.roughness=.35}
 if(name==='black mirror polish')m.color.multiplyScalar(.70)
 if(name==='wave crowns')m.color.multiplyScalar(.68)
 if(name==='diamond cut PVD')m.color.multiplyScalar(.86)
 if(name==='dial ground')m.color.multiplyScalar(.78)
 if(name==='charcoal'||name==='satin ridge')m.color.multiplyScalar(.63)
 const dial=name==='dial ground'||name==='wave crowns'
 const wave=name.startsWith('arabesque')
 const grain=['straight grain','longitudinal grain','directional lap','pearl'].includes(name)
 if(wave||grain||dial||name==='positive ablation'){
  const variant=wave?'wave':grain?'brush':dial?'dial':'sand'
  m.customProgramCacheKey=()=>variant
  m.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 cut;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncut=position;')
    shader.fragmentShader='varying vec3 cut;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      float a=length(cut.xz);
      float micro=fract(sin(dot(floor(cut.xz*64.),vec2(23.9,85.11)))*15435.);
      ${wave?`float sweep=sqrt(max(.0,diffuseColor.g));
      roughnessFactor=.505-.279*sweep+.023*(micro-.5);
      diffuseColor.rgb=(diffuseColor.rgb*.757+.074)*vec3(.95,.971,1.);
      diffuseColor.rgb*=.93+.04*sin(a*218.)*(1.-smoothstep(.01,.06,fwidth(a)));`:grain?`
      float u=cut.z+cut.y*.42;
      float lines=.5*sin(u*158.)+.34*sin(u*333.);
      roughnessFactor+=.044*lines*(1.-smoothstep(.003,.025,fwidth(u)))+.035*(micro-.5);`:dial?`diffuseColor.rgb*=1.-.63*smoothstep(12.7,16.6,a);`:`
      roughnessFactor+=.13*(micro-.5);
      diffuseColor.rgb*=.93+.15*micro;`}
    `)
  }
 }
}
export function studio(canvas,model){
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'})
 renderer.outputColorSpace=T.SRGBColorSpace
 renderer.toneMapping=T.AgXToneMapping
 renderer.toneMappingExposure=1.01
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
 const scene=new T.Scene()
 let env=room(renderer)
 scene.environment=env.texture
 const key=new T.DirectionalLight(0xfffaf3,1.58)
 key.position.set(-43,64,83)
 key.castShadow=true
 Object.assign(key.shadow.camera,{near:1,far:320,left:-34,right:34,bottom:-34,top:34})
 key.shadow.camera.updateProjectionMatrix()
 key.shadow.mapSize.set(2048,2048);key.shadow.bias=-.000055;key.shadow.normalBias=.026;key.shadow.radius=3
 const edge=new T.DirectionalLight(0xdbe9ff,1.06)
 edge.position.set(55,23,-34)
 scene.add(key,edge,model)
 const glasses=[],materials=new Set(),glass=sapphire()
 model.traverse(o=>{
  if(!o.isMesh)return
  const m=o.material
  if(m.name.startsWith('Al2O3')){
   glasses.push([o,m]);o.material=glass;o.renderOrder=20
  }else{
   if(!materials.has(m)){calibrate(m);materials.add(m)}
   o.castShadow=o.receiveShadow=true
  }
 })
 let copy,first=true
 const sz=glass.uniforms.size.value
 for(const [g] of glasses)g.onBeforeRender=()=>{
  if(!first||g.material!==glass)return
  first=false
  renderer.getDrawingBufferSize(sz)
  if(!copy||copy.image.width!==sz.x||copy.image.height!==sz.y){
   copy?.dispose();copy=new T.FramebufferTexture(sz.x,sz.y)
   copy.magFilter=copy.minFilter=T.LinearFilter
   glass.uniforms.screenTex.value=copy
  }
  renderer.copyFramebufferToTexture(copy)
 }
 let prev=-1
 function draw(cam,dark,span,target){
  const light=1-dark*.971
  scene.environmentIntensity=.82*light;key.intensity=1.72*light;edge.intensity=1.06*(1-dark*.87)
  glass.uniforms.light.value=1-dark*.925
  glass.uniforms.shift.value=Math.min(3,72/span)
  first=true
  const box=span>100?114:span>53?47:span<22?19:32
  if(box!==prev){
   Object.assign(key.shadow.camera,{left:-box,right:box,bottom:-box,top:box})
   key.shadow.camera.updateProjectionMatrix();prev=box
  }
  key.position.set(-116,49,57).add(target)
  key.target.position.copy(target);key.target.updateMatrixWorld()
  renderer.render(scene,cam)
 }
 function dispose(){
  const textures=new Set()
  for(const m of materials){if(m.map)textures.add(m.map);m.dispose()}
  for(const t of textures)t.dispose()
  for(const [,m] of glasses)m.dispose()
  glass.dispose();env.dispose();copy?.dispose();key.shadow.dispose()
  model.traverse(o=>o.geometry?.dispose());renderer.dispose()
 }
 function restore(){
  copy?.dispose();copy=null;prev=-1
  env.dispose();env=room(renderer);scene.environment=env.texture
 }
 return {renderer,scene,draw,glass,glasses,dispose,restore}
}
