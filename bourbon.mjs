import * as T from './vendor/three.module.js';
import {liquidMesh,solvePlane} from './liquid.mjs';
import {bendSurface} from './surface.mjs';

export function makeBourbon(bottle, reduced){
 let energy=0, phase=0, travel=0, last=0, lag=0, waveHeight=0;
 const glass=glaze(),inner=glaze(true);
 bottle.traverse(o=>{
  if(!o.isMesh)return;
  const name=o.material?.name;
  if(name==='cork'){o.material.color.set('#79502f');}
  if(name==='outer-glass'||name==='inner-glass'){const inside=name==='inner-glass';o.material=inside?inner:glass;o.renderOrder=inside?1:6}
  if(name==='paper'){o.material.transparent=false;o.material.alphaTest=.33;o.material.depthWrite=true;o.material.side=T.FrontSide;o.material.needsUpdate=true}
 });
 function glaze(inner=false){
  return new T.ShaderMaterial({
   transparent:true, depthWrite:false, side:inner?T.BackSide:T.FrontSide,
   uniforms:{strength:{value:inner?.53:1}},
   vertexShader:`
    varying vec3 n,v,p;
    void main(){
     vec4 eye=modelViewMatrix*vec4(position,1.);
     n=normalize(normalMatrix*normal);v=normalize(-eye.xyz);p=position;
     gl_Position=projectionMatrix*eye;
    }
   `,
   fragmentShader:`
    varying vec3 n,v,p;
    uniform float strength;
    void main(){
     vec3 N=normalize(n),V=normalize(v);
     float grazing=pow(1.-abs(dot(N,V)),2.15);
     vec3 r=reflect(-V,N);
     float strip=pow(max(0.,dot(r,normalize(vec3(-.55,.73,.7)))),17.);
     float strip2=pow(max(0.,dot(r,normalize(vec3(.7,.3,.82)))),27.);
     float base=1.-smoothstep(.006,.026,p.y);
     vec3 outline=mix(vec3(.21,.35,.31),vec3(.56,.64,.56),.4+(.6*N.y));
     vec3 c=mix(outline,vec3(1.,.99,.91),clamp(strip+strip2+.22*base,0.,1.));
     float a=strength*clamp(.018+.47*grazing+.20*strip+.13*strip2+.12*base,0.,.54);
     gl_FragColor=vec4(c,a);
    }
   `
  });
 }
 const makeGeometry=(max)=>{
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(max*3),3).setUsage(T.DynamicDrawUsage));
  g.setAttribute('normal',new T.BufferAttribute(new Float32Array(max*3),3).setUsage(T.DynamicDrawUsage));
  g.setDrawRange(0,0);
  return g;
 };
 const wall=makeGeometry(28000),cap=makeGeometry(12500);
 const sourceWall=new Float32Array(12300),sourceCap=new Float32Array(7200);
 const liquidColor=(top)=>new T.ShaderMaterial({
  transparent:true, depthWrite:top, side:T.FrontSide,
  vertexShader:`
    varying vec3 n,v,p;
    void main(){
     vec4 eye=modelViewMatrix*vec4(position,1.);
     n=normalize(normalMatrix*normal);v=normalize(-eye.xyz);p=position;
     gl_Position=projectionMatrix*eye;
    }
   `,
  fragmentShader:`
    varying vec3 n,v,p;
    void main(){
     vec3 N=normalize(n),V=normalize(v);
     float facing=clamp(dot(N,V),0.,1.);
     float fr=.035+.965*pow(1.-facing,4.2);
     vec3 ref=reflect(-V,N);
     float bounce=pow(max(0.,dot(ref,normalize(vec3(-.45,.61,.73)))),17.);
     float fine=pow(max(0.,dot(ref,normalize(vec3(-.42,.58,.75)))),90.);
     float kicker=pow(max(0.,dot(ref,normalize(vec3(.79,.29,.78)))),28.);
     float tint=clamp(.28+.50*facing+.15*sin(p.x*39.+p.y*17.),0.,1.);
     vec3 copper=vec3(.36,.069,.009),honey=vec3(.89,.39,.048);
     vec3 caustic=vec3(1.,.79,.36);
     float lightBand=.5+.5*sin(dot(p,vec3(56.,53.,46.)) + 6.*N.x + 4.6*N.y);
     float amberTint=clamp(.31+.46*lightBand+.14*facing,0.,1.);
     vec3 c=mix(copper,honey,${top?'amberTint':'clamp(1.-tint+.15*lightBand,0.,1.)'});
     float crease=pow(max(0.,sin(dot(p,vec3(85.,-92.,52.))+7.*N.x+5.*N.y)),20.);
     ${top?'c=mix(c,vec3(1.,.69,.21),.21*crease*(.5+.5*facing));':''}
     c=mix(c,caustic,clamp(.46*bounce+.43*kicker+.66*fine+.40*fr,0.,1.));
     ${top?'float a=clamp(.62+.24*facing+.19*fr+.15*bounce,.63,.92);':'float a=clamp(.48+.42*facing+.12*fr,.58,.91);'}
     gl_FragColor=vec4(c,a);
    }
  `
 });
 const wallMesh=new T.Mesh(wall,liquidColor(false)),capMesh=new T.Mesh(cap,liquidColor(true));
 wallMesh.frustumCulled=capMesh.frustumCulled=false;
 wallMesh.renderOrder=2;capMesh.renderOrder=3;
 bottle.add(wallMesh,capMesh);
 const current=new T.Vector3(0,1,0),velocity=new T.Vector3(),target=new T.Vector3(),north=new T.Vector3(0,1,0);
 const inv=new T.Quaternion(),rot=new T.Quaternion(),err=new T.Vector3(),axis=new T.Vector3();
 function drawFluid(){
  const n=current.toArray(),h=solvePlane(n);
  const slice=liquidMesh(n,h,sourceWall,sourceCap);
  const bent=bendSurface({normal:n,h,srcWall:sourceWall,wc:slice.wallCount,srcCap:sourceCap,cc:slice.capCount,
   boundary:slice.boundary,wall:wall.attributes.position.array,cap:cap.attributes.position.array,phase,amplitude:energy,travel});
  const {wallCount,capCount}=bent;
  for(const [g,num] of [[wall,wallCount],[cap,capCount]]){
   g.setDrawRange(0,num);g.attributes.position.needsUpdate=true;
   const p=g.attributes.position.array,arr=g.attributes.normal.array;
   for(let j=0;j<num*3;j+=9){
    const a=p[j+3]-p[j],b=p[j+4]-p[j+1],c=p[j+5]-p[j+2];
    const x=p[j+6]-p[j],y=p[j+7]-p[j+1],z=p[j+8]-p[j+2];
    const nx=b*z-c*y,ny=c*x-a*z,nz=a*y-b*x,n=Math.max(Math.hypot(nx,ny,nz),1e-9);
    for(let k=0;k<9;k+=3){arr[j+k]=nx/n;arr[j+k+1]=ny/n;arr[j+k+2]=nz/n;}
   }
   g.attributes.normal.needsUpdate=true;
  }
  waveHeight=bent.waveHeight;
 }
 function reset(q){current.copy(north).applyQuaternion(inv.copy(q).invert());energy=0;velocity.set(0,0,0);lag=0;drawFluid();}
 function kick(amount, direction=0){if(!reduced){energy=Math.min(.0062,energy*.77+amount);travel=direction;}}
 function update(q,dt,throttle=false){
  target.copy(north).applyQuaternion(inv.copy(q).invert());
  err.crossVectors(current,target);
  const angle=Math.atan2(err.length(),current.dot(target));
  const moving=angle>.0015||velocity.lengthSq()>1e-5, waves=energy>.00020;
  if(!moving&&!waves&&!energy)return false;
  lag+=dt;
  if(reduced){reset(q);return false;}
  if(err.lengthSq()>1e-12)err.normalize().multiplyScalar(angle);
  else if(angle>1)err.crossVectors(current,Math.abs(current.x)>.8?new T.Vector3(0,1,0):new T.Vector3(1,0,0)).normalize().multiplyScalar(angle);
  if(moving){
   velocity.addScaledVector(err,92*dt).multiplyScalar(Math.exp(-7.3*dt));
   axis.copy(velocity).addScaledVector(current,-velocity.dot(current));
   if(axis.lengthSq()>1e-12){const len=axis.length();current.applyAxisAngle(axis.multiplyScalar(1/len),len*dt).normalize()}
  }else{current.copy(target);velocity.set(0,0,0);}
  if(waves){energy*=Math.exp(-2.5*dt);phase+=dt*(9.5+120*energy);}
  else if(energy!==0){energy=0;lag=1;}
  if(lag>=(throttle?.058:.028)){drawFluid();lag=0;}
  return true;
 }
 return {reset,kick,update,diagnostic:()=>({normal:current.toArray(),energy,waveHeight})};
}
