// Centimetres, Z up. Two impact zones feed one persistent shallow basin.
// The caller schedules the planar passes separately to amortize them on phones.
import * as T from 'three';

import {windGLSL} from './wind.js';

const common = windGLSL + /* glsl */`
uniform float windPhase, flash, sprayPhase;
uniform vec3 bolt;
vec2 localWind(vec3 p);
uniform float seconds, pathTime, discharge, rain, breeze, direction;
uniform vec3 illumination, keyVector;
vec2 localWind(vec3 p){
   return sampleWind(p,seconds,breeze*vec2(cos(direction),sin(direction)));
}
float hash21(vec2 p){
    vec3 p3 = fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
    p3 += dot(p3,p3.yzx+19.19);
    return fract((p3.x+p3.y)*p3.z);
}
float noise21(vec2 p) {
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),
               mix(hash21(i+vec2(0,1)),hash21(i+vec2(1)),f.x),f.y);
}
float channel(vec2 p){
    vec2 q=p-vec2(2.1+4.6*exp(-.043*(p.y+.35)*(p.y+.35)),-5.);
    return exp(-dot(q*q,vec2(.09,.022)));
}
float poolLevel(vec2 p){
    vec2 q0=p-vec2(6.55,-.51);
    float d=length(q0*vec2(.76,1)),d1=length((p-vec2(4.1,-.85))*vec2(1,1.12));
    float w= -.315*exp(-1.62*d*d)+.143*exp(-2.3*(d-1.19)*(d-1.19));
    w+=.137*exp(-.247*d)*sin(3.92*d+.31*sin(p.x*.82)-12.6*pathTime);
    w+=.062*exp(-.275*d1)*sin(6.58*d1-19.63*pathTime);
    w+=.041*channel(p)*sin(-3.79*p.y+.8*cos(1.63*p.x)-7.85*pathTime);
    vec2 windDir=vec2(cos(direction),sin(direction));
    w+=.017*sin(dot(p,vec2(.97,.82))-3.55*seconds);
    w+=(.012+.038*breeze)*sin(dot(p,windDir)*1.35-windPhase);
    return 6.+w*(.42+.54*discharge+.19*rain);
}`;
const end = /* glsl */`
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}`;

const surfaceVS=common+/* glsl */`
varying vec3 pos;
varying float depth;
attribute float bottom;
varying vec3 smoothNormal;
uniform vec4 fronts[40];
float lift(vec2 p){
    float level=0.;
    for(int i=0;i<40;i++){
        vec4 rip=fronts[i];
        float age=seconds-rip.z;
        if(rip.w<=0.||age<0.||age>2.65)continue;
        vec2 v=p-rip.xy;
        float r=length(v)+.001;
        float d=r-age*(rip.w>.48?9.:6.6);
        if(d<1.3&&d>-4.){
            float envelope=exp(-1.45*age-.57*(d+.7)*(d+.7))*min(r*2.,1.);
            level-=.065*rip.w*envelope*sin(6.4*d);
        }
    }
    return level;
}
void main(){
    pos=position;
    depth=clamp(6.-bottom,0.,6.);
    float dx=poolLevel(pos.xy+vec2(.075,0.))-poolLevel(pos.xy-vec2(.075,0.));
    float dy=poolLevel(pos.xy+vec2(0.,.075))-poolLevel(pos.xy-vec2(0.,.075));
    smoothNormal=normalize(vec3(-dx,-dy,.15));
    pos.z=poolLevel(pos.xy)+lift(pos.xy)+.042*exp(-7.*(24.54-max(abs(pos.x),abs(pos.y))));
    gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
}`;
const surfaceFS=common+/* glsl */`
varying vec3 pos;
varying float depth;
varying vec3 smoothNormal;
uniform vec4 fronts[40];
uniform sampler2D mirror, bed;
uniform mat4 projR,projT;
uniform float ready;
vec2 projectUV(mat4 P,vec3 p){
    vec4 h=P*vec4(p,1.);
    return .5+.5*h.xy/max(.001,h.w);
}
vec2 ripples(vec2 p){
    vec2 slope=vec2(0.);
    for(int i=0;i<40;i++){
        vec4 rip=fronts[i];
        float age=seconds-rip.z;
        if(rip.w<=0.||age<0.||age>2.65)continue;
        vec2 v=p-rip.xy;
        float r=length(v)+.001;
        float d=r-age*(rip.w>.48?9.:6.6);
        if(d<1.3&&d>-4.){
            float envelope=exp(-1.45*age-.57*(d+.7)*(d+.7))*min(r*2.,1.);
            slope+=.55*rip.w*envelope*cos(6.4*d)*v/r;
        }
    }
    return slope;
}
void main(){
    vec3 v=normalize(cameraPosition-pos);
    vec3 n=normalize(smoothNormal);
    vec2 p=pos.xy;
    float stream=channel(p);
    float nearImpact=exp(-.054*dot((p-vec2(6.5,-.55))*vec2(.72,1.),(p-vec2(6.5,-.55))*vec2(.72,1.)));
    vec2 windDir=vec2(cos(direction),sin(direction));
    vec2 wind=localWind(pos);
    vec2 uv=p+vec2(.42,.98)*(2.7*pathTime)-.38*wind;
    vec2 fine=vec2(noise21(uv*1.23),noise21(uv*1.57+11.81))-.5;
    vec2 broad=vec2(noise21(p*.48-seconds*.49),noise21(p*.34+seconds*.39))-.5;
    vec2 localFront=ripples(p);
    n.xy+=localFront+.055*wind*sin(dot(p,vec2(2.7,1.61))-windPhase)+fine*(.029+.072*breeze+.144*rain+.36*nearImpact+.087*stream)+broad*.043;
    n=normalize(n);
    bool below=cameraPosition.z<6.;
    if(below)n=-n;
    float costh=max(0.,dot(n,v));
    float fres=.02037+.97963*pow(1.-costh,5.);
    if(below)fres=max(fres,1.-smoothstep(.63,.70,costh));
    vec3 R=reflect(-v,n);
    // Approximate the offset of the submerged viewing ray by Snell's law.
    vec3 through=refract(-v,n,below?1.333:.75019);
    vec2 dxy=(through.xy+v.xy)*depth*.54;
    vec3 refrPos=pos+vec3(dxy-n.xy*.22,0.);
    vec2 tx=projectUV(projT,refrPos);
    vec2 mx=projectUV(projR,pos+vec3(n.xy*1.93,0.));
    vec2 edge=min(tx,1.-tx);
    float valid=ready*smoothstep(0.,.043,min(edge.x,edge.y));
    vec3 tint=vec3(.061,.129,.117)*illumination;
    vec3 reflected=texture2D(mirror,clamp(mx,.001,.999)).rgb;
    vec3 under=texture2D(bed,clamp(tx,.001,.999)).rgb;
    float slope=1./max(.5,abs(through.z));
    vec3 absorb=exp(-vec3(.179,.074,.091)*depth*slope);
    vec2 cp=(p+dxy)*1.14;
    cp+=vec2(noise21(cp*.64+seconds*.45),noise21(cp*.53-seconds*.27))*.77;
    float net=sin(cp.x*3.1+.22*seconds)+sin(cp.y*2.4-.49*seconds)+sin(dot(cp,vec2(1.57,-1.9))+.67*seconds);
    float caustic=pow(max(0.,1.-abs(net)*1.3),4.)*smoothstep(0.,2.,depth);
    vec3 submerged=mix(tint,under,absorb)*(.91+.54*caustic);
    vec3 reflection=mix(tint*.67,reflected,ready);
    float spec=pow(max(0.,dot(R,normalize(vec3(-.22,.27,1.)))),120.);
    spec+=.44*pow(max(0.,dot(R,keyVector)),85.);
    spec+=.32*max(0.,dot(localFront,keyVector.xy))+.047*length(localFront);
    vec3 col=mix(mix(tint,submerged,valid),reflection,min(.965,fres*1.12+.026));
    col+=illumination*(spec*.72+nearImpact*(.035+.09*fine.x)+.012*stream);
    // Shear breaks aerated rafts into islands along the first eddy.
    vec2 delta=p-vec2(6.5,-.55);
    vec2 trail=vec2(delta.x-.41*delta.y+.18*sin(2.*delta.y+pathTime*3.),delta.y);
    float stretch=clamp(.55+.45*sqrt(discharge),.5,1.25);
    vec2 vortex=vec2(trail.x/stretch,trail.y);
    float reach=exp(-dot(vortex*vortex,vec2(.084,.62)));
    float slick=exp(-dot(vortex*vortex,vec2(.146,.085)))*smoothstep(-.64,.52,-trail.y);
    float feather=noise21(uv*1.72+fine*.69);
    float froth=reach*(1.1+.49*discharge)+slick*.62+.82*fine.x+.58*feather-.24;
    float foam=smoothstep(.52,1.36,froth)*min(1.,discharge*1.6);
    col=mix(col,illumination*vec3(.78,.88,.88)*(.68+.58*feather),.84*foam);
    vec3 lamp=normalize(bolt-pos);
    col+=vec3(.72,.85,1.)*flash*(0.56*pow(max(0.,dot(R,lamp)),194.)+.12*foam);
    float alpha=mix(.22+.66*fres,.96,valid);
    if(below){col=mix(col,vec3(.064,.163,.138)*illumination,.14);alpha=.73;}
    gl_FragColor=vec4(col,alpha);
`+end;

const cascadeVS=common+/* glsl */`
attribute vec4 lane,path;
varying vec3 pos,silk;
varying vec3 state;
void main(){
    float stage=position.x,u=position.y,a=position.z;
    float t=max(0.,u),seed=path.x,film=path.z,edge=cos(a);
    vec3 lip=mix(vec3(13.,15.08,28.27),vec3(9.,6.1,19.20),stage);
    vec3 base=mix(vec3(10.,7.98,19.18),vec3(6.5,-.55,5.98),stage);
    float width=mix(4.35,6.12,stage)*(.48+.52*sqrt(discharge));
    // Solve z(t)=z0-gt²/2 between lips. Advection in flight time
    // stretches a patch as it accelerates, with no sliding world texture.
    float age=pathTime*mix(7.34,6.09,stage)-u;
    float crossU=edge*lane.y*width;
    vec2 st=vec2(seed+crossU*.71,age*1.43);
    float knot=noise21(st)-.5;
    float curl=noise21(st*2.14+seed+2.*knot)-.5;
    float wake=noise21(st*4.19+sin(age)*.5)-.5;
    float fold=noise21(vec2(age*1.14,seed+1.34))-.5;
    // Standing eddies deform fluid passing over the shelf.
    float eddy=sin(u*12.9+seed+1.4*sin(2.73*seconds-seed));
    float tear=sin(u*24.2-2.3*seed+edge*.56-seconds*5.4);
    float wear=.12+.22*t+.7*t*t;
    float stream=lane.x*width*path.y+crossU*(.97+.55*knot+.21*curl+.48*fold);
    float bias=stage*(.12+.62*exp(-2.4*(stream-.39)*(stream-.39)));
    float split=lane.z*t+(.33*t+.18)*sin(seed+u*4.+fold*1.38);
    pos=mix(lip,base,vec3(u,u,t*t));
    pos.x+=stream*(1.+.18*t)+split+.51*fold+.78*wear*knot+.25*wear*wake+wear*(.39*eddy+.17*tear);
    pos.y+=lane.z*.62+(bias+.15*stream)*(.88-.49*t)+.45*fold+.19*sin(seed+u*3.8)+.42*wear*eddy;
    pos.z-=min(0.,u)*.36;
    float theta=atan(2.*t*(lip.z-base.z),lip.y-base.y);
    float skin=sin(a)*lane.w*(.48+.52*sqrt(discharge))*(1.23-.64*t+.38*knot);
    skin+=(.26+.68*wear)*(.83*knot+.51*curl+.24*wake)+.085*sin(seed+crossU*3.7-u*3.1);
    pos.yz+=vec2(-sin(theta),cos(theta))*skin;
    pos.xy+=localWind(pos)*(.28*t*t);
    silk=vec3(crossU+seed*7.+.53*wear*eddy,age,t);
    state=vec3(.54*knot+.31*curl+.15*wake,film,abs(edge));
    gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
}`;
const cascadeFS=common+/* glsl */`
varying vec3 pos,silk,state;
void main(){
    vec3 v=normalize(cameraPosition-pos);
    vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
    vec2 adv=vec2(silk.x,mod(silk.y,8192.));
    vec2 braid=adv*vec2(1.71,4.35);
    vec2 distort=vec2(noise21(braid),noise21(braid*1.42+7.5));
    vec2 flow=adv*vec2(4.05,14.8)+distort*.88;
    float cell=noise21(flow);
    float crest=noise21(flow*2.67+cell+.76*distort);
    float spray=noise21(flow*5.64+1.19*distort.yx);
    vec2 p=vec2(pos.x-.36*pos.y+.22*sin(adv.x*3.4+silk.z*14.),pos.z+.59*pos.y+.31*distort.y+.16*cell);
    p.x+=.57*distort.x+.26*cell;
    float pebbles=noise21(p*vec2(1.74,.41)+distort*.34+vec2(0.,seconds*8.71));
    float tears=noise21(p*vec2(3.87,1.21)+.46*distort+vec2(0.,seconds*22.1));
    float grains=noise21(p*vec2(11.73,5.61)+vec2(.24*seconds,33.*seconds)+2.*pebbles);
    float mixAir=.27*distort.x+.18*distort.y+.28*cell+.16*crest+.11*spray+state.x*.31;
    float broken=smoothstep(.14,1.08,silk.z);
    float film=state.y;
    float veil=mixAir+(.27*pebbles+.33*tears+.40*grains-.5)*(.48+.61*broken);
    float flesh=smoothstep(.36,.761,veil+.047*broken-.18*film);
    n=normalize(n+.72*vec3(distort-.5,cell-.5)+.64*vec3(cell-.5,crest-.5,spray-.5)+.54*vec3(grains-.5,pebbles-.5,tears-.5));
    float fres=pow(1.-abs(dot(v,n)),4.);
    vec3 r=reflect(-v,n);
    float gleam=pow(max(0.,dot(r,normalize(vec3(-.48,.15,1.)))),13.);
    float rim=pow(max(0.,dot(r,normalize(vec3(.84,.46,.3)))),26.);
    rim+=.45*pow(max(0.,dot(r,keyVector)),24.);
    float strike=pow(max(0.,dot(r,normalize(bolt-pos))),26.);
    vec3 body=mix(vec3(.021,.051,.052),vec3(.53,.64,.68),flesh);
    body*=.64+.33*max(n.z,0.)+.19*max(0.,n.x)+.12*broken;
    vec3 col=(body+.21*fres+1.47*gleam+rim*.6)*illumination+flash*strike*vec3(1.3,1.61,2.);
    float opacity=(.16+.47*flesh+.34*fres+.37*gleam)*(.65+.35*min(discharge,1.));
    opacity*=smoothstep(5.85,6.47,pos.z+.23*cell+.26*crest);
    float erosion=.113+.248*broken+.138*film+.226*pow(state.z,7.);
    opacity*=smoothstep(erosion-.092,erosion+.119,veil+.042*(discharge-1.));
    opacity*=1.-.45*film;
    gl_FragColor=vec4(col*(.83+.32*crest),min(.95,opacity));
`+end;
// Short fans thrown from the collision zones. The distal rim launches
// first, then holes open in the wake, leaving a detached fringe.
const fanVS=common+/* glsl */`
attribute vec4 eject;
varying vec3 pos,mixFan;
void main(){
    float high=position.z;
    float cycle=eject.y+sprayPhase*eject.z;
    float age=fract(cycle);
    float across=position.x,s=position.y;
    float width=.48+.52*sqrt(discharge);
    float power=.74+.26*sqrt(discharge);
    vec2 key=vec2(eject.y*393.4,floor(cycle));
    float seed=hash21(key),jitter=hash21(key.yx);
    float a=eject.w+(.39+.53*seed)*across+1.4*(jitter-.5)+.22*sin(s*4.+jitter*6.);
    vec2 d=vec2(cos(a),sin(a));
    float fracture=.71+.29*noise21(vec2(across*3.5,seed*18.))+ .13*sin(9.9*across+seed*35.);
    float u=clamp(age-.24*(1.-s),0.,1.);
    float span=power*power*fracture*(.53+.55*seed);
    vec3 impact=mix(vec3(6.5,-.55,6.),vec3(10.,7.92,19.22),high);
    pos=impact+vec3(width*eject.x+.27*across,.41*jitter-.35,0.);
    pos.xy+=(d*vec2(1.76,1.53)+vec2(-.21,-.59))*u*span*sqrt(.17+.83*s);
    pos.x+=.13*fracture*sin(across*7.4+s*5.+seed*41.)*u;
    pos.z+=4.*u*(1.-u)*span*(.54+1.03*jitter)*s;
    pos.xy+=.31*localWind(pos)*u*u;
    pos.z+=high<.5?poolLevel(pos.xy)-6.:.035;
    mixFan=vec3(across+seed*9.,s,u);
    gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
}`;
const fanFS=common+/* glsl */`
varying vec3 pos,mixFan;
void main(){
    vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
    vec3 v=normalize(cameraPosition-pos);
    float rim=pow(1.-abs(dot(v,n)),3.);
    float cell=noise21(mixFan.xy*vec2(8.,5.)+mixFan.z*2.);
    float fleck=noise21(mixFan.xy*vec2(18.,15.)+2.*cell);
    float ridge=smoothstep(.81,1.,mixFan.y);
    float wet=.56*cell+.44*fleck+.09*ridge+.024-.35*mixFan.z;
    float fading=smoothstep(0.,.07,mixFan.z)*(1.-smoothstep(.71,.98,mixFan.z));
    float opacity=smoothstep(.31,.59,wet)*(.21+.49*rim+.29*ridge)*fading;
    gl_FragColor=vec4(vec3(.71,.84,.88)*illumination*(.51*cell+.44*fleck+.41*ridge+.61*rim),opacity);
`+end;

const sprayVS=common+/* glsl */`
attribute vec4 life,drift;
uniform float pixelScale;
varying vec4 vapour; varying vec2 axis;
void main(){
    float mode=life.x,high=position.z;
    float phase=mode==0.?sprayPhase:mode==2.?seconds:pathTime;
    float cycles=life.y+phase*life.z;
    float u=fract(cycles);
    float bell=4.*u*(1.-u);
    float power=.74+.26*sqrt(discharge);
    float width=.48+.52*sqrt(discharge);
    vec2 h=vec2(floor(cycles),life.y*479.13);
    vec2 jitter=vec2(hash21(h),hash21(h.yx))-.5;
    vec3 impact=mix(vec3(6.5,-.55,6.),vec3(10.,7.92,19.22),high);
    vec3 p=impact+vec3(position.x*width,position.y,0.);
    p.xy+=jitter*vec2(.81,.45);
    vec2 wind=localWind(p);
    if(mode==0.){
        p.xy+=(drift.xy*(.86+jitter.x*.53)*power*power+jitter)*u+wind*u*u*.91;
        p.z+=drift.w*bell*power*power;
        if(high<.5)p.z+=poolLevel(p.xy)-6.;
    }else if(mode==1.){
        p.xy+=(drift.xy*(.35+.65*discharge)+jitter)*u;
        p.x+=sin(p.y+seconds*3.+life.y*8.)*bell*.42;
        p.z+=.058+drift.w*bell;
        if(high<.5)p.z+=poolLevel(p.xy)-6.;
    }else if(mode==2.){
        p.xy+=drift.xy*u+jitter*bell;
        p.z-=drift.z*(1.-u);
    }else if(mode==3.){
        p.xy+=drift.xy*u+wind*2.7*u;
        p.z+=drift.z*u+drift.w*bell;
    }else{
        float k=.23+.77*u;
        vec3 lip=mix(vec3(9.,6.1,19.2),vec3(13.,15.08,28.27),high);
        p.xy=mix(lip.xy,impact.xy,k)+vec2(position.x*width,position.y)+k*(drift.xy*power+jitter+.44*wind);
        p.z=mix(lip.z,impact.z,k*k);
    }
    vec4 clip=projectionMatrix*viewMatrix*vec4(p,1.);
    float px=pixelScale*life.w*sqrt(bell)*power/max(.1,clip.w);
    gl_PointSize=clamp(px,.8,144.);
    vec3 velocity=mode==0.?vec3(drift.xy*power,4.*drift.w*(1.-2.*u)):mix(vec3(-2.5,-6.65,-25.*u),vec3(-3.,-7.1,-18.*u),high);
    vec2 screen=mat3(viewMatrix)[0].xy*velocity.x+mat3(viewMatrix)[1].xy*velocity.y+mat3(viewMatrix)[2].xy*velocity.z;
    axis=normalize(vec2(screen.x,-screen.y)+vec2(.0001,.0001));
    float impactStrength=clamp(discharge*(mode==3.?.85:1.36),.08,1.1);
    float density=mode==3.?.074+.039*rain:.94;
    vapour=vec4(mode,clamp(px,0.,1.)*sqrt(bell)*density*impactStrength,jitter.x,jitter.y);
    gl_Position=clip;
}`;
const sprayFS=common+/* glsl */`
varying vec4 vapour; varying vec2 axis;
void main(){
    vec2 p=gl_PointCoord*2.-1.;
    if(vapour.x==4.||vapour.x==0.){
        p=vec2(dot(p,vec2(axis.y,-axis.x)),dot(p,axis));
        p.x*=(vapour.x==4.?1.55:1.21)+vapour.w*.31;
    }
    float r=dot(p,p);
    if(r>=1.) discard;
    float rim=smoothstep(.39,.89,r);
    float spot=pow(max(0.,1.-length(p+vec2(.23,.27)+vapour.zw*.24)),4.);
    bool foaming=vapour.x==1.;
    vec3 col=illumination*(vec3(.73,.85,.91)*(foaming?.74:.46)+.51*rim+2.46*spot+.49*vapour.z);
    float alpha=(1.-smoothstep(.58,1.,r))*(foaming?.71:.76+.13*rim);
    if(vapour.x==3.){
        col=illumination*vec3(.64,.75,.8);
        alpha=(1.-r)*(1.-r);
    }
    gl_FragColor=vec4(col,vapour.y*alpha);
`+end;

export function createWater({scene,renderer,camera,ground}){
    const U=v=>({value:v}), v3=(...a)=>new T.Vector3(...a);
    const targets=[0,1].map(()=>new T.WebGLRenderTarget(480,320,{
        type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,
        minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:true
    }));
    const [mirror,bed]=targets;
    const fronts=Array.from({length:40},()=>new T.Vector4(0,0,-50,0));
    const uniforms={
        seconds:U(0),windPhase:U(0),flash:U(0),bolt:U(v3(3,45,48)),sprayPhase:U(0),pathTime:U(0),discharge:U(1),rain:U(0),breeze:U(.3),direction:U(0),
        illumination:U(v3(1,1,1)),keyVector:U(v3(-.48,.15,1).normalize()),fronts:U(fronts),mirror:U(mirror.texture),bed:U(bed.texture),
        projR:U(new T.Matrix4()),projT:U(new T.Matrix4()),ready:U(0),pixelScale:U(900)
    };
    let seed=3868;
    function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
    const rand=(a,b)=>a+(b-a)*random();
    function make(geom,name,order,vs,fs,point=false,double=false){
        const material=new T.ShaderMaterial({
            uniforms,vertexShader:vs,fragmentShader:fs,transparent:true,depthWrite:false,
            side:double?T.DoubleSide:T.FrontSide,forceSinglePass:true
        });
        const obj=point?new T.Points(geom,material):new T.Mesh(geom,material);
        obj.name=name;obj.renderOrder=order;obj.frustumCulled=false;
        scene.add(obj);return obj;
    }
    const plane=new T.PlaneGeometry(49.08,49.08,112,112);plane.translate(0,0,6);
    const attr=plane.attributes.position;
    const bottoms=new Float32Array(attr.count);
    for(let i=0;i<attr.count;i++)bottoms[i]=ground(attr.getX(i),attr.getY(i))||0;
    plane.setAttribute('bottom',new T.BufferAttribute(bottoms,1));
    const pool=make(plane,'Pond • living surface',1,surfaceVS,surfaceFS,false,true);
    const walls=new T.BoxGeometry(49.07,49.07,5.82);
    walls.translate(0,0,3.075);
    const edgeMat=new T.MeshBasicMaterial({color:0x437071,side:T.FrontSide,transparent:true,depthWrite:false,opacity:.24});
    // Draw the four exposed edges in one submission, omit top and base.
    walls.clearGroups();walls.setDrawRange(0,24);
    const wall=new T.Mesh(walls,edgeMat);
    wall.name='Waterline';wall.renderOrder=2;scene.add(wall);
    const ribbon=new T.BufferGeometry(),pts=[],paths=[],lanes=[],faces=[];
    for(let stage=0;stage<2;stage++){
        // Folded cross sections. The last lobe is a connecting meniscus
        // which stretches across moving gaps before tearing at the rim.
        const layout=stage
          ? [[-.322,.198,-.31,.249],[.01,.209,.04,.36],[.346,.147,.31,.159],[-.07,.432,.34,.079]]
          : [[-.35,.163,-.34,.223],[-.035,.221,-.02,.319],[.271,.212,.19,.207],[.04,.395,.26,.074]];
        layout.forEach(([c,b,offset,thickness],li)=>{
            const n=98,h=li===3?26:22, base=pts.length/3,phi=rand(0,6.28),spread=rand(.94,1.13);
            for(let k=0;k<=n;k++)for(let j=0;j<h;j++){
                pts.push(stage,k/n*1.351-.32,j*2*Math.PI/h);
                lanes.push(stage?c:-c,b,offset,thickness);
                paths.push(phi,spread,li===3?1:0,0);
                if(k<n){
                    const i=base+k*h+j,l=base+k*h+(j+1)%h;
                    faces.push(i,l,l+h,l+h,i+h,i);
                }
            }
        });
    }
    const setAttr=(geom,name,arr,n=4)=>geom.setAttribute(name,new T.Float32BufferAttribute(arr,n));
    setAttr(ribbon,'position',pts,3);setAttr(ribbon,'lane',lanes);setAttr(ribbon,'path',paths);ribbon.setIndex(faces);
    const falls=make(ribbon,'Two cataracts • jet sheets',3,cascadeVS,cascadeFS,false,true);
    const sprayG=new T.BufferGeometry(),origins=[],life=[],drift=[];
    // Interleaved pools keep each phenomenon represented at all quality levels.
    const population=[0,0,0,0,0],capacity=5580,counts=[];
    for(let i=0;i<capacity;i++){
        const k=random(),kind=k<.284?0:k<.625?1:k<.782?2:k<.809?3:4;
        population[kind]++;
        if([2400,3960,capacity].includes(i+1))counts.push(population.slice());
        const high=kind!==2&&random()<.39;
        const a=rand(0,2*Math.PI),width=high?2.26:3.29;
        const x=rand(-width,width),y=rand(-.4,.43);
        let duration,peak,r,dx,dy,dz=0;
        if(kind===0){
            // cm, seconds. Upper bound informed by FLIP's early expansion.
            duration=rand(.047,.178)*(high?.79:1);
            peak=981*duration*duration/8;
            const distance=duration*(10+42*random()**2);
            dx=Math.cos(a)*distance;dy=Math.sin(a)*distance*.72-duration*9.;
            r=.017+.062*random()**3;
        }else if(kind===1){
            duration=high?rand(.09,.34):rand(.23,1.15);
            peak=rand(0,.07);
            const distance=high?rand(.22,1.19):rand(.54,3.15);
            dx=Math.cos(a)*distance-(high?.53:1.29)*duration;
            dy=-distance*.74+Math.sin(a)*distance*.56;
            r=.019+.059*random()**3;
        }else if(kind===2){
            dz=rand(.63,2.92);duration=rand(.38,1.31);peak=0;
            dx=Math.cos(a)*.76-.57;dy=-.79+Math.sin(a)*.91;r=rand(.012,.071);
        }else if(kind===3){
            duration=rand(.41,.89);peak=rand(.08,.81);dz=rand(.38,1.63);
            dx=Math.cos(a)*1.54-.59;dy=-1.23+1.27*Math.sin(a);r=rand(.38,1.41);
        }else{
            duration=high?.137:.165;peak=0;
            dx=rand(-1.37,1.37);dy=rand(-1.81,.31);r=rand(.017,.054);
        }
        origins.push(x,y,high?1:0);drift.push(dx,dy,dz,peak);life.push(kind,random(),1/duration,r);
    }
    setAttr(sprayG,'position',origins,3);setAttr(sprayG,'life',life);setAttr(sprayG,'drift',drift);
    const spray=make(sprayG,'Ballistic mist / foam / bubbles',4,sprayVS,sprayFS,true);
    const fanG=new T.BufferGeometry(),fanPos=[],eject=[],indices=[];
    for(let i=0;i<52;i++){
        const high=i%3===0,base=fanPos.length/3;
        const key=[rand(-1,1)*(high?2.16:2.94),random(),rand(5.6,9.6),rand(-3.38,.34)];
        for(let y=0;y<=7;y++)for(let x=0;x<=12;x++){
            fanPos.push(x/6-1,y/7,+high);eject.push(...key);
            if(x<12&&y<7){
                const v=base+y*13+x;
                indices.push(v,v+1,v+14,v,v+14,v+13);
            }
        }
    }
    setAttr(fanG,'position',fanPos,3);setAttr(fanG,'eject',eject);fanG.setIndex(indices);
    const fans=make(fanG,'Impacts • torn splash crowns',4,fanVS,fanFS,false,true);
    // A projected light pattern for the underwater camera, restricted to
    // the stone/sediment meshes and leaving normal above-water shading intact.
    function addCaustics(material){
        if(!material||!material.isMeshStandardMaterial||material.userData.causticPass)return;
        material.userData.causticPass=true;
        const prior=material.onBeforeCompile,originalKey=material.customProgramCacheKey();
        material.onBeforeCompile=function(shader,renderer){
            prior.call(this,shader,renderer);
            shader.uniforms.causticClock=uniforms.seconds;
            shader.vertexShader='varying vec3 causticPos;\n'+shader.vertexShader
            .replace('#include <project_vertex>',`
                vec4 causticV=vec4(transformed,1.);
                #ifdef USE_INSTANCING
                  causticV=instanceMatrix*causticV;
                #endif
                causticPos=(modelMatrix*causticV).xyz;
                #include <project_vertex>
            `);
            shader.fragmentShader='varying vec3 causticPos; uniform float causticClock;\n'+shader.fragmentShader
            .replace('#include <opaque_fragment>',`
               if(causticPos.z<6.05){
                 vec2 cp=causticPos.xy*1.37+causticPos.z*.3;
                 float ct=causticClock;
                 cp+=.34*vec2(sin(cp.y*1.97+ct*.96),sin(cp.x*2.1+ct*.83));
                 float net=sin(cp.x*3.1+.22*ct)+sin(cp.y*2.4-.49*ct)+sin(dot(cp,vec2(1.57,-1.9))+.67*ct);
                 float caustic=pow(max(0.,1.-abs(net)*1.16),4.)*smoothstep(0.,2.,6.-causticPos.z);
                 outgoingLight*=.94+.82*caustic;
                 if(cameraPosition.z<6.)outgoingLight*=vec3(.54,.84,.83);
               }
               #include <opaque_fragment>
            `);
        };
        material.customProgramCacheKey=()=>originalKey+'-stream-light-v1';
        material.needsUpdate=true;
    }
    scene.traverse(o=>{
        if(o.isMesh&&/land|gravel|schist|river|stone|basalt|waterworn|silt|grit|cobble|pebble|sediment/i.test(o.name))addCaustics(o.material);
    });
    const vp=new T.Vector2();
    let time=0,phase=0,q=1,quality=2,major=0,minor=0;
    function ripple(x,y,strength=1){
        if(!Number.isFinite(x+y+strength)||strength<=0)return;
        const index=strength>=.49?major++%7:7+(minor++%33);
        fronts[index].set(x,y,time,strength);
    }
    // The same phases are sampled by the CPU once per floating leaf.
    function height(x,y){
        if(Math.max(Math.abs(x),Math.abs(y))>24.55)return 6;
        const d=Math.hypot((x-6.55)*.76,y+.51),d1=Math.hypot(x-4.1,(y+.85)*1.12);
        const stream=Math.exp(-.09*(x-2.1-4.6*Math.exp(-.043*(y+.35)**2))**2-.022*(y+5)**2);
        const dir=uniforms.direction.value, wind=uniforms.breeze.value, rain=uniforms.rain.value;
        let w=-.315*Math.exp(-1.62*d*d)+.143*Math.exp(-2.3*(d-1.19)**2);
        w+=.137*Math.exp(-.247*d)*Math.sin(3.92*d+.31*Math.sin(x*.82)-12.6*phase);
        w+=.062*Math.exp(-.275*d1)*Math.sin(6.58*d1-19.63*phase);
        w+=.041*stream*Math.sin(-3.79*y+.8*Math.cos(1.63*x)-7.85*phase);
        w+=.017*Math.sin(.97*x+.82*y-3.55*time);
        w+=(.012+.038*wind)*Math.sin((x*Math.cos(dir)+y*Math.sin(dir))*1.35-uniforms.windPhase.value);
        let h=6.+w*(.42+.54*q+.19*rain)+.042*Math.exp(-7.*(24.54-Math.max(Math.abs(x),Math.abs(y))));
        for(const r of fronts){
            const age=time-r.z;
            if(age<0||age>2.65||!r.w)continue;
            const radius=Math.hypot(x-r.x,y-r.y)+.001,delta=radius-age*(r.w>.48?9:6.6);
            if(delta<1.3&&delta>-4.)h-=.065*r.w*Math.exp(-1.45*age-.57*(delta+.7)**2)*Math.min(radius*2,1)*Math.sin(6.4*delta);
        }
        return h;
    }
    function flow(x,y){
        const xCenter=2.1+4.6*Math.exp(-.043*(y+.35)**2);
        const f=Math.exp(-.052*(x-xCenter)**2-.011*(y+5)**2);
        const eddy=Math.exp(-.013*((x-5)**2+(y+15)**2));
        const u=x-6.5,v=y+.55,h=Math.exp(-.18*(u*u+v*v));
        let vx=h*(u*4.1-v*2.1)+(-.41*(x-xCenter)+.86*(y+.35)*Math.exp(-.043*(y+.35)**2))*f+eddy*(y+15)*.215+.21*Math.sin(y*.42+time*.7);
        let vy=h*(v*4.1+u*2.1)+-4.66*f-.24*eddy*(x-5)-.14+.16*Math.cos(x*.4+time*.61);
        for(const r of fronts){
            const age=time-r.z;
            if(age<0||age>2.65||!r.w)continue;
            const d=Math.hypot(x-r.x,y-r.y)+.001,delta=d-age*(r.w>.48?9:6.6);
            const pulse=4.6*r.w*Math.exp(-1.48*age-1.55*delta*delta)/d;
            vx+=(x-r.x)*pulse;vy+=(y-r.y)*pulse;
        }
        return [q*vx,q*vy];
    }
    function update(t,dt,s){
        renderer.getDrawingBufferSize(vp);
        uniforms.pixelScale.value=vp.y*camera.projectionMatrix.elements[5];
        if(!(dt>0))return;
        time=t;q=s.flow;quality=s.quality;
        sprayG.setDrawRange(0,quality>=3?capacity:quality>=2?3960:2400);
        uniforms.windPhase.value+=dt*(2.+2.5*s.wind);
        uniforms.sprayPhase.value+=dt/(.74+.26*Math.sqrt(q));
        uniforms.flash.value=s.flash;
        if(s.flashPos)uniforms.bolt.value.copy(s.flashPos);
        phase+=Math.min(.2,dt)*(.72+.28*Math.sqrt(q));
        uniforms.seconds.value=t;uniforms.pathTime.value=phase;
        uniforms.discharge.value=q;uniforms.rain.value=s.rain;uniforms.breeze.value=s.wind;
        uniforms.direction.value=s.dir;
        const a=s.light*(1.-.63*s.night-.43*s.storm)+s.flash*1.28;
        uniforms.illumination.value.set(.92-.22*s.storm-.37*s.night,.978-.06*s.night,1.+.21*s.night+.14*s.storm).multiplyScalar(Math.max(.055,a));
        const angle=Number.isFinite(s.bearing)?s.bearing:2.9;
        uniforms.keyVector.value.set(74*Math.cos(angle),74*Math.sin(angle),71).normalize();
        edgeMat.color.setRGB(.045,.131,.134).multiplyScalar(a);
    }
    function clear(){
        for(const v of fronts)v.set(0,0,-50,0);
        major=0;minor=0;phase=0;time=0;uniforms.sprayPhase.value=uniforms.windPhase.value=0;uniforms.ready.value=0;
    }
    const bounce=new T.PerspectiveCamera();
    const target=v3(),up=v3(),planeClip=new T.Plane(),c=new T.Vector4(),corner=new T.Vector4();
    const lastCam=new T.Matrix4();
    let lastQ=-1,pass=0,bedLight=-1,bedTime=-1,mirrorTime=-1;
    function reflect(){
        if(camera.position.z<6.34){uniforms.ready.value=0;return;}
        camera.updateMatrixWorld();
        const previous=renderer.getRenderTarget(),shadow=renderer.shadowMap.autoUpdate,shadowNext=renderer.shadowMap.needsUpdate;
        const skip=[];
        scene.traverse(obj=>{
            if(obj.visible&&(obj===pool||obj===wall||(obj.renderOrder>=6&&!obj.userData.reflectBolt)||obj.userData.skipWaterReflection)){
                skip.push(obj);obj.visible=false;
            }
        });
        renderer.shadowMap.autoUpdate=false;
        // Let the first optical pass consume this frame's shadow update.
        // The main pass can reuse it, including when paused on the strike.
        let rendered=false;
        const L=quality>=3?1280:quality>=2?800:464;
        const w=Math.max(64,Math.round(L*Math.min(1,camera.aspect))),h=Math.max(64,Math.round(L*Math.min(1,1/camera.aspect)));
        const changed=w!==mirror.width||h!==mirror.height||lastQ!==camera.fov||!lastCam.equals(camera.matrixWorld);
        // Rebuild stale transmission on the first frame held for inspection
        // and on every discharge, even if sub-sampling the bed in motion.
        const stale=bedTime!==time;
        const refract=changed||!uniforms.ready.value||bedLight!==uniforms.flash.value||
            (stale&&(pass%4===0||mirrorTime===time));
        const pixelScale=uniforms.pixelScale.value;
        uniforms.pixelScale.value=h*camera.projectionMatrix.elements[5];
        try{
            for(let j=0;j<(refract?2:1);j++){
                const rt=targets[j];rt.setSize(w,h);
                bounce.copy(camera,false);
                if(!j){
                    camera.getWorldDirection(target);target.add(camera.position);target.z=12.-target.z;
                    bounce.position.z=12.-bounce.position.z;
                    up.set(0,1,0).applyQuaternion(camera.quaternion);up.z=-up.z;
                    bounce.up.copy(up);bounce.lookAt(target);
                }
                bounce.updateMatrixWorld();
                // Move the near plane to the water surface in camera coordinates.
                planeClip.normal.set(0,0,j?-1:1);planeClip.constant=j?6.03:-5.97;
                planeClip.applyMatrix4(bounce.matrixWorldInverse);
                c.set(planeClip.normal.x,planeClip.normal.y,planeClip.normal.z,planeClip.constant);
                const e=bounce.projectionMatrix.elements;
                corner.set((Math.sign(c.x)+e[8])/e[0],(Math.sign(c.y)+e[9])/e[5],-1,(1.+e[10])/e[14]);
                const denom=c.dot(corner);
                if(denom<=.001){uniforms.ready.value=0;return;}
                c.multiplyScalar(2./denom);
                e[2]=c.x;e[6]=c.y;e[10]=c.z+1.;e[14]=c.w;
                bounce.projectionMatrixInverse.copy(bounce.projectionMatrix).invert();
                (j?uniforms.projT:uniforms.projR).value.multiplyMatrices(bounce.projectionMatrix,bounce.matrixWorldInverse);
                renderer.setRenderTarget(rt);renderer.clear();renderer.render(scene,bounce);rendered=true;
            }
            if(refract){bedLight=uniforms.flash.value;bedTime=time;}
            mirrorTime=time;
            uniforms.ready.value=1;lastCam.copy(camera.matrixWorld);lastQ=camera.fov;pass++;
        }finally{
            uniforms.pixelScale.value=pixelScale;
            renderer.setRenderTarget(previous);renderer.shadowMap.autoUpdate=shadow;renderer.shadowMap.needsUpdate=shadowNext&&!rendered;
            for(const o of skip)o.visible=true;
        }
    }
    function dispose(){
        targets.forEach(t=>t.dispose());
        for(const object of [pool,wall,falls,spray,fans]){
            scene.remove(object);object.geometry.dispose();
            for(const m of new Set([object.material].flat()))m.dispose();
        }
    }
    function stats(){
        const [spray,foam,bubbles,mist,drops]=counts[quality>=3?2:quality>=2?1:0];
        const ripples=fronts.filter(r=>r.w>0&&time-r.z<=2.65).length;
        return {spray,foam,bubbles,mist,drops,ripples,particles:spray+foam+bubbles+mist+drops};
    }
    return {stats,update,ripple,pool,flow,height,reflect,clear,dispose,falls,spray,addCaustics};
}
