import * as C from './vendor/cannon-es.mjs';
const V=(x=0,y=0,z=0)=>new C.Vec3(x,y,z), step=1/100;
const seeds=[
 [ .03,1.78,-.03,.01,.32,0],
 [ .34,1.00,-1.48,.17,-.12,.11],
 [ .00, .80, .00,0,-.08,0],
 [-1.56,.91, .35,0,.08,0],
 [1.15,.40, .40,Math.PI/2,.08,0]
];
const masses=[.5,1.05,2.3,1.35,1.45];
export function makePile(sizes){
 const w=new C.World({gravity:V(0,-5.7,0),allowSleep:true});
 w.solver.iterations=16;w.solver.tolerance=.0001;
 Object.assign(w.defaultContactMaterial,{friction:.60,restitution:.36,contactEquationStiffness:1e6,contactEquationRelaxation:3});
 const floor=new C.Body({mass:0,shape:new C.Plane()});floor.quaternion.setFromEuler(-Math.PI/2,0,0);w.addBody(floor);
 const limits=[[3.15,.3,0,.2,3,3.5],[-3.15,.3,0,.2,3,3.5],[0,.3,3.15,3.5,3,.2],[0,.3,-3.15,3.5,3,.2]];
 for(const [x,y,z,a,b,c] of limits)w.addBody(new C.Body({mass:0,position:V(x,y,z),shape:new C.Box(V(a,b,c))}));
 const shapes=[
  [[0,-.05,0,.50,.42,.49],[0,.27,0,.45,.23,.30]],
  [[0,.36,0,.44,.14,.42],[-.33,-.17,0,.17,.33,.47],[.33,-.17,0,.17,.33,.47]],
  [[0,-.06,0,.49,.44,.48],[0,.40,0,.43,.10,.43]],
  [[-.16,0,0,.33,.46,.45],[.32,-.02,0,.18,.40,.46]],
  [[0,-.21,0,.47,.29,.47],[0,.08,0,.40,.12,.42],[0,.34,0,.21,.16,.24]]
 ];
 const bodies=sizes.map((s,i)=>{
  if(!s)return null;
  const [x,y,z,rx,ry,rz]=seeds[i], b=new C.Body({mass:masses[i],position:V(x,y,z),linearDamping:.21,angularDamping:.23,sleepSpeedLimit:.19,sleepTimeLimit:.47});
  b.quaternion.setFromEuler(rx,ry,rz,'XYZ');
  for(const [ox,oy,oz,hx,hy,hz] of shapes[i]) b.addShape(new C.Box(V(Math.max(.05,s.x*hx),Math.max(.05,s.y*hy),Math.max(.05,s.z*hz))),V(s.x*ox,s.y*oy,s.z*oz));
  return b;
 });
 let contacts=0,dt=0;
 for(const b of bodies)if(b)b.addEventListener('collide',e=>{if(e.body.mass>0)contacts++});
 w.gravity.y=-8.5;
 for(const i of [2,3,1,4,0]){const b=bodies[i];if(!b)continue;w.addBody(b);for(let n=0;n<145;n++)w.step(step);}
 const presets=bodies.map(b=>b?{p:b.position.clone(),q:b.quaternion.clone()}:null);
 function reset(){
  contacts=0;dt=0;
  bodies.forEach((b,i)=>{if(!b)return;const {p,q}=presets[i];b.position.copy(p);b.previousPosition.copy(p);b.interpolatedPosition.copy(p);b.quaternion.copy(q);b.previousQuaternion.copy(q);b.interpolatedQuaternion.copy(q);b.velocity.setZero();b.angularVelocity.setZero();b.force.setZero();b.torque.setZero();b.aabbNeedsUpdate=true;b.sleep()});
 }
 w.gravity.y=-5.25;Object.assign(w.defaultContactMaterial,{friction:.44,restitution:.44});reset();
 function scatter(){
  contacts=0;dt=0;
  bodies.forEach((b,i)=>{if(!b)return;b.wakeUp();const a=[2.20,-1.28,1.11,3.04,.38][i], k=[3.20,2.30,2.32,2.62,3.04][i];b.velocity.set(b.velocity.x*.12+Math.cos(a)*k,3.05+(i%3)*.29,b.velocity.z*.12+Math.sin(a)*k);b.angularVelocity.set(1.4+i*.26,1.5-i*.28,i%2?1.52:-1.29)});
 }
 function advance(seconds){
  dt+=Math.min(.13,seconds)*.79;
  for(let n=0;dt>=step&&n<14;n++,dt-=step)w.step(step);
 }
 return {bodies,presets,reset,scatter,advance,asleep:()=>bodies.every(b=>!b||b.sleepState===C.Body.SLEEPING),contacts:()=>contacts};
}
