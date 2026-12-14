import * as T from './vendor/three.module.js';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {makePile} from './pile-physics.mjs?v=3';
import {makeBourbon} from './bourbon.mjs?v=3';
const objects=[
 {id:'plush',name:'Frankie’s hot dog',kind:'Plush toy',color:'#ca803b',size:1.52,story:'A Bills-themed toy with a two-tone bun, a shallow channel for the hot dog, and a mustard stitch that sits nearly flat. The little Bills patch comes from the original toy.'},
 {id:'headphones',name:'Arctis 7P headphones',kind:'Gaming headset',color:'#3479c5',size:1.7,story:'The SteelSeries headset study is all about the details: how the cups join the frame, how thin the stretchy sling is, and where the blue fabric and marks sit.'},
 {id:'cooker',name:'COMFEE rice cooker',kind:'Kitchen appliance',color:'#e8e8e5',size:1.73,story:'A little countertop cooker with a white shell, a dark lid, and the compact controls that make this everyday object recognizable.'},
 {id:'pump',name:'SEAFLO water pump',kind:'Van hardware',color:'#eb6827',size:1.66,story:'The van’s freshwater pump, reconstructed with its orange motor label, clear inlet strainer, and wires routed outside the housing.'},
 {id:'bottle',name:'Maker’s Mark 46',kind:'French oaked bourbon',color:'#be302b',size:1.56,story:'The bottle study follows the red wax, paper label, and raised glass crest just above it. Tilt it to watch the whiskey slosh, then settle level.'}
];
const $=id=>document.getElementById(id),world=$('world'),loading=$('loading'),loadVisual=$('load-visual');
const reset=$('reset'),scatterButton=$('scatter'),stage=$('stage');
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const catalogue=$('tiles');
let selected=0,mode='browse',scene,renderer,cam,models=objects.map(()=>null),version=0,frame=0,last=0,browseObj=null,pilePromise=null,readyCount=0;
let baseDpr=1,animDpr=false,animStart=0,scattering=false,pileSolver=null,detail=null;
let yaw=.25,pitch=.23,zoom=1,down=null,gesture=null,idleAt=0,nextPaint=0;
const touch=new Map(),loader=new GLTFLoader(),RAY=new T.Raycaster(),pointer=new T.Vector2();
const v=(x,y,z)=>new T.Vector3(x,y,z), target=v(0,.85,0);
const qa=new URLSearchParams(location.search).has('qa');
const captures=objects.map((o,i)=>{
 const b=document.createElement('button');b.type='button';b.className='tile';
 const art=document.createElement('span');art.className='tile-art';art.setAttribute('aria-hidden','true');
 const silhouette=document.createElement('span');silhouette.className='tile-skeleton';
 silhouette.style.setProperty('--shape','url("./assets/'+o.id+'-skeleton.png")');art.append(silhouette);
 const name=document.createElement('span');name.className='tile-name';name.textContent=o.name;
 b.append(art,name);b.onclick=()=>{selected=i;setMode('browse',true)};catalogue.append(b);return b;
});
const previous=$('previous'),next=$('next');
const wrap=i=>(i+objects.length)%objects.length;
function moveBy(n){selected=wrap(selected+n);setMode('browse',true)}
function status(message,error=false){
 const show=!!message&&!error,wasVisible=!loadVisual.hidden;
 loading.textContent=message;loading.hidden=!message;loading.classList.toggle('error',!!message&&error);
 stage.setAttribute('aria-busy',String(show&&mode!=='grid'));
 catalogue.setAttribute('aria-busy',String(show&&mode==='grid'));
 loadVisual.dataset.screen=mode;
 if(show&&!wasVisible)loadVisual.classList.add('delayed');
 loadVisual.hidden=!show;
}
function info(){
 const p=mode==='pile',g=mode==='grid',o=objects[selected];document.body.dataset.mode=mode;
 $('browse').setAttribute('aria-pressed',String(!p&&!g));$('pile').setAttribute('aria-pressed',String(p));$('grid').setAttribute('aria-pressed',String(g));
 stage.hidden=g;catalogue.hidden=!g;$('paging').hidden=p||g;$('pile-controls').hidden=!p;
 scatterButton.disabled=p&&!pileSolver;reset.disabled=p&&!pileSolver;
 $('current').textContent=p?'Pile mode. Tap the pile to scatter it.':o.name+'. '+o.story;
 world.setAttribute('aria-label',p?'3D pile. Tap to scatter. Drag to orbit.':'3D model of '+o.name+'. Drag to rotate; flick sideways to browse.');
 for(const [b,n,action] of [[previous,-1,'Previous'],[next,1,'Next']]){
  const adjacent=objects[wrap(selected+n)].name;b.querySelector('span').textContent=adjacent;b.setAttribute('aria-label',action+': '+adjacent);
 }
}
const paper=document.createElement('canvas');paper.width=paper.height=64;const pc=paper.getContext('2d');if(pc){const d=pc.createRadialGradient(32,32,4,32,32,31);d.addColorStop(0,'rgba(30,34,39,.38)');d.addColorStop(.6,'rgba(30,34,39,.16)');d.addColorStop(1,'rgba(30,34,39,0)');pc.fillStyle=d;pc.fillRect(0,0,64,64)}
const stain=new T.CanvasTexture(paper);
function shadow(){
 const o=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:stain,transparent:true,depthWrite:false,opacity:.76}));o.rotation.x=-Math.PI/2;o.position.y=.012;return o;
}
function room(){
 renderer=new T.WebGLRenderer({antialias:true,powerPreference:'low-power',alpha:false});
 baseDpr=Math.min(devicePixelRatio||1,matchMedia('(max-width:760px)').matches?1.48:1.75);renderer.setPixelRatio(baseDpr);renderer.setClearColor(0xf5f4f0);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.22;
 world.append(renderer.domElement);renderer.domElement.setAttribute('aria-hidden','true');
 scene=new T.Scene();scene.background=new T.Color(0xf5f4f0);scene.fog=new T.Fog(0xf5f4f0,15,37);
 cam=new T.PerspectiveCamera(37,1,.05,70);
 scene.add(new T.HemisphereLight(0xffffff,0xb1adab,2.25));
 for(const [p,c,n] of [[[-3,5,4],0xfff6e9,2.7],[[5,4,-3],0xe5edff,1.5],[[0,2,6],0xffffff,.55]]){const l=new T.DirectionalLight(c,n);l.position.set(...p);scene.add(l)}
 const floor=new T.Mesh(new T.PlaneGeometry(120,120),new T.MeshBasicMaterial({color:0xf1f0eb,toneMapped:false}));floor.rotation.x=-Math.PI/2;floor.position.y=-.006;scene.add(floor);
 new ResizeObserver(resize).observe(world);resize();
 renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();if(frame)cancelAnimationFrame(frame);frame=0;status('3D paused by your browser. Reload to reopen the room.',true);renderer=null});
}
function resize(){if(!renderer)return;const w=world.clientWidth,h=world.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();draw()}
function orbit(){
 const pile=mode==='pile';const a=cam.aspect;const sizeFactor=Math.max(1,(pile?1.19:.8)/a);
 const range=(pile?7.55:4.42)*sizeFactor*zoom;
 target.set(0,pile?.85:.75,0);
 const cp=Math.cos(pitch);
 cam.position.copy(target).add(v(Math.sin(yaw)*cp*range,Math.sin(pitch)*range,Math.cos(yaw)*cp*range));cam.lookAt(target);cam.updateMatrixWorld();
}
function draw(){
 if(!renderer||!scene||!cam||mode==='grid')return;orbit();renderer.render(scene,cam);
 if(qa)window.__objectRoom={mode,selected,dpr:renderer.getPixelRatio(),aa:renderer.getContext().getContextAttributes().antialias,readyCount,detail:!!browseObj?.high,scattering,pile:models.map(m=>m?.group?.position.toArray()??null),contacts:pileSolver?.contacts()??0,bottle:(mode==='pile'?models[4]:browseObj)?.fluid?.diagnostic()};
}
function homeView(){const p=mode==='pile';yaw=p?.54:.26;pitch=p?.37:.22;zoom=1;idleAt=performance.now()+275;}
function dispose(m){
 if(!m?.group)return;
 scene.remove(m.group,m.shadow);
 m.group.traverse(o=>{
  if(!o.isMesh)return;
  o.geometry.dispose();
  for(const mat of Array.isArray(o.material)?o.material:[o.material]){
   for(const value of Object.values(mat))if(value?.isTexture)value.dispose();
   mat.dispose();
  }
 });
 m.shadow.geometry.dispose();m.shadow.material.dispose();
}
async function modelFor(i,high){
 const {scene:root}=await loader.loadAsync('./'+(high?'detail':'assets')+'/'+objects[i].id+'.glb?v=3');
 const bounds=new T.Box3().setFromObject(root),size=bounds.getSize(v(0,0,0)),center=bounds.getCenter(v(0,0,0)),max=Math.max(size.x,size.y,size.z);
 if(!Number.isFinite(max)||max<=0)throw Error('Empty model');
 const content=new T.Group(),model=new T.Group(),group=new T.Group();
 content.position.copy(center).negate();content.add(root);model.add(content);group.add(model);model.scale.setScalar(objects[i].size/max);
 const m={group,model,high,index:i,sizes:size.multiplyScalar(objects[i].size/max),shadow:shadow()};
 m.half=m.sizes.y*.5; m.clearance=m.half;
 if(i===4)m.fluid=makeBourbon(content,reduce.matches);
 scene.add(group,m.shadow);group.visible=false;m.shadow.visible=false;return m;
}
function positionShadow(m){
 const g=m.group,h=Math.max(0,g.position.y-m.clearance);
 m.shadow.position.x=g.position.x;m.shadow.position.z=g.position.z;
 m.shadow.scale.set((m.sizes.x*.95+.38)*(1+.28*h),(m.sizes.z*.95+.38)*(1+.28*h),1);m.shadow.material.opacity=.75/(1+h*.72);
}
function selectPose(m,i){m.group.quaternion.identity();m.group.position.set(.12,m.half+.12,0);if(i===0)m.group.rotateY(-.32);if(i===3)m.group.rotateY(-.35);if(i===4)m.group.rotateY(-.1);m.fluid?.reset(m.group.quaternion);positionShadow(m)}
function setVisible(m,on){if(m){m.group.visible=m.shadow.visible=on;}}
function makeThumbnail(m,i){
 if(mode!=='grid'||!renderer||captures[i].querySelector('img'))return;
 const studio=new T.Scene(),camera=new T.PerspectiveCamera(32,1.22,.03,20);
 studio.background=new T.Color(0xffffff);
 if(m.fluid)m.fluid.reset(new T.Quaternion());
 const clone=m.model.clone();clone.rotateY([-.26,.24,-.18,-.25,-.16][i]);studio.add(clone);
 const hemi=new T.HemisphereLight(0xffffff,0xbab4a9,2.3);studio.add(hemi);
 for(const [x,y,z,w] of [[-3,4,4,2.6],[5,3,-3,1.5],[1,0,4,.6]]){const l=new T.DirectionalLight(0xfff9eb,w);l.position.set(x,y,z);studio.add(l)}
 camera.position.set(.65,.82,3.33);camera.lookAt(0,0,0);
 const pr=renderer.getPixelRatio(),size=renderer.getSize(new T.Vector2());
 try{
  renderer.setPixelRatio(1);renderer.setSize(366,300,false);renderer.render(studio,camera);
  const art=captures[i].querySelector('.tile-art'),img=new Image();img.alt='';img.decoding='async';
  art.classList.remove('preview-unavailable');
  img.onload=()=>art.classList.add('preview-ready');
  img.onerror=()=>{img.remove();art.classList.add('preview-unavailable')};
  img.src=renderer.domElement.toDataURL('image/webp',.87);art.append(img);
 }catch(err){captures[i].querySelector('.tile-art').classList.add('preview-unavailable');console.warn('Thumbnail rendering failed',err)}finally{renderer.setPixelRatio(pr);renderer.setSize(size.x,size.y,false)}
}
async function getPileAssets(){
 if(pilePromise)return pilePromise;
 pilePromise=(async()=>{
  for(let i=0;i<objects.length;i++){
   if(!models[i])try{models[i]=await modelFor(i,false);readyCount++;}catch(err){console.warn('Object could not load',objects[i].id,err)}
   if(models[i]&&mode==='grid')makeThumbnail(models[i],i);
  }
  return readyCount;
 })();
 try{return await pilePromise}finally{pilePromise=null}
}
function syncBodies(){
 for(const [i,m] of models.entries()){
  if(!m)continue;const b=pileSolver.bodies[i];m.group.position.set(b.position.x,b.position.y,b.position.z);m.group.quaternion.set(b.quaternion.x,b.quaternion.y,b.quaternion.z,b.quaternion.w);positionShadow(m);
 }
}
async function setMode(next,force=false){
 if(!force&&next===mode)return;
 quality(false);
 if(frame)cancelAnimationFrame(frame);frame=0;last=0;
 const now=++version;mode=next;scattering=false;pileSolver=null;
 if(detail){dispose(detail);detail=null;}browseObj=null;
 models.forEach(m=>setVisible(m,false));homeView();info();
 if(mode==='grid'){
  if(!renderer){status('3D previews are unavailable in this browser.',true);return}
  models.forEach((m,i)=>{if(m)makeThumbnail(m,i)});
  if(readyCount===objects.length){status('');return}
  captures.forEach((tile,i)=>{if(!models[i])tile.querySelector('.tile-art').classList.remove('preview-unavailable')});
  status('Loading object previews…');
  const count=await getPileAssets();
  if(now===version){
   models.forEach((m,i)=>{if(!m)captures[i].querySelector('.tile-art').classList.add('preview-unavailable')});
   status(count===objects.length?'':'Some previews didn’t load. Reopen Grid to retry.',count!==objects.length);
  }
  return;
 }
 resize();
 if(!renderer){status('3D is unavailable in this browser.',true);return}
 if(mode==='browse'){
  const index=selected;status('Loading detailed model…');draw();let m;
  try{
   try{m=await modelFor(index,true)}catch{m=await modelFor(index,false)}
   if(now!==version){dispose(m);return}
   browseObj=detail=m;selectPose(m,index);setVisible(m,true);draw();status('');if(!reduce.matches)animate();
  }catch{if(now===version)status('Model didn’t load. Try another object.',true)}
 }else{
  status('Stacking the objects…');draw();const count=await getPileAssets();if(now!==version)return;
  if(!count){status('The objects didn’t load. Switch modes to retry.',true);return}
  pileSolver=makePile(models.map(m=>m?.sizes));syncBodies();
  models.forEach(m=>setVisible(m,true));models[4]?.fluid?.reset(models[4].group.quaternion);
  info();draw();status(count===objects.length?'':('Loaded '+count+' of '+objects.length+' objects.'),count!==objects.length);
 }
}
function scatter(){
 if(mode!=='pile'||!renderer||!pileSolver)return;
 const b=models[4];pileSolver.scatter();
 if(reduce.matches){
  for(let i=0;i<100;i++)pileSolver.advance(.08);
  syncBodies();b?.fluid?.reset(b.group.quaternion);scattering=false;
  draw();return;
 }
 b?.fluid?.kick(.005,.6);scattering=true;animStart=performance.now();animate();
}
function doReset(){
 homeView();if(mode!=='pile'){if(browseObj)selectPose(browseObj,selected);draw();return}
 scattering=false;quality(false);
 if(frame)cancelAnimationFrame(frame);frame=0;last=0;
 if(pileSolver){pileSolver.reset();syncBodies();models[4]?.fluid?.reset(models[4].group.quaternion);}
 draw();
}
function quality(fast){
 if(!renderer||fast===animDpr)return;
 animDpr=fast;renderer.setPixelRatio(fast?Math.min(1.18,baseDpr):baseDpr);
}
function animate(){if(mode==='pile')quality(true);if(!frame){last=0;frame=requestAnimationFrame(tick)}}
function tick(t){
 frame=0;if(!renderer||document.hidden||mode==='grid'){quality(false);return}
 const gap=last?(t-last)/1000:.016,dt=Math.min(.04,gap);last=t;let active=false;
 if(mode==='browse'&&browseObj&&!reduce.matches){
  active=true;
  if(t>=nextPaint&&!down&&t>=idleAt)browseObj.group.rotateOnWorldAxis(v(0,1,0),Math.min(.11,gap+1/60)*.145);
 }
 if(mode==='pile'&&scattering&&pileSolver){
  pileSolver.advance(gap);syncBodies();
  if(t-animStart>7300||pileSolver.asleep())scattering=false;
  active=scattering;
 }
 const m=mode==='pile'?models[4]:browseObj;
 if(m?.fluid){
  if(mode==='pile'&&scattering){const b=pileSolver.bodies[4];const n=b.angularVelocity.length();if(n>.8)m.fluid.kick(Math.min(.0012,n*.00025),t*.002)}
  active=m.fluid.update(m.group.quaternion,dt,mode==='pile')||active;
 }
 if(!active)quality(false);if(mode!=='browse'||!active||t>=nextPaint){draw();nextPaint=t+24;}if(active)frame=requestAnimationFrame(tick);
}
function hit(e){const b=world.getBoundingClientRect();pointer.set((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2);RAY.setFromCamera(pointer,cam);return RAY.intersectObjects(models.filter(m=>m?.group&&m.group.visible).map(m=>m.group),true).length>0}
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const browseBounds=new T.Box3();
function rotate(dx,dy){
 if(mode==='browse'&&browseObj){
  idleAt=performance.now()+1250;
  const m=browseObj;m.group.rotateOnWorldAxis(v(0,1,0),dx);
  const horizontal=v(1,0,0).applyQuaternion(cam.quaternion);m.group.rotateOnWorldAxis(horizontal,dy);
  browseBounds.setFromObject(m.group);m.group.position.y+=.09-browseBounds.min.y;positionShadow(m);
  if(m.fluid){m.fluid.kick(Math.min(.0045,Math.hypot(dx,dy)*.019),Math.atan2(dy,dx));if(reduce.matches)m.fluid.reset(m.group.quaternion);else animate();}
 }else{yaw+=dx;pitch=clamp(pitch+dy,-.05,1.37)}
}
world.addEventListener('pointerdown',e=>{if(!renderer||(e.pointerType==='mouse'&&e.button!==0))return;world.setPointerCapture(e.pointerId);touch.set(e.pointerId,[e.clientX,e.clientY]);if(touch.size===1)down={x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,startTime:performance.now(),moved:false};if(touch.size===2){const [a,b]=Array.from(touch.values());gesture={d:Math.hypot(a[0]-b[0],a[1]-b[1]),zoom};if(down)down.moved=true}});
world.addEventListener('pointermove',e=>{if(!touch.has(e.pointerId))return;touch.set(e.pointerId,[e.clientX,e.clientY]);if(touch.size>1&&gesture){const [a,b]=Array.from(touch.values());zoom=clamp(gesture.zoom*gesture.d/Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1])),.64,2.1);draw();return}
 if(!down||gesture)return; if(Math.hypot(e.clientX-down.startX,e.clientY-down.startY)>5)down.moved=true;if(!down.moved)return;
 rotate(-(e.clientX-down.x)*.011,(e.clientY-down.y)*.011);down.x=e.clientX;down.y=e.clientY;draw()
});
function up(e){
 if(!touch.has(e.pointerId))return;
 touch.delete(e.pointerId);if(touch.size)return;
 if(!gesture&&down&&e.type==='pointerup'){
  if(!down.moved&&mode==='pile'&&hit(e))scatter();
  if(mode==='browse'&&e.pointerType==='touch'&&down.moved){
   const x=e.clientX-down.startX,y=e.clientY-down.startY,t=performance.now()-down.startTime;
   if(Math.abs(x)>64&&Math.abs(x)>1.47*Math.abs(y)&&t<465)moveBy(x<0?1:-1);
  }
 }
 down=null;gesture=null;
}
world.addEventListener('pointerup',up);world.addEventListener('pointercancel',up);
world.addEventListener('wheel',e=>{if(!renderer||(!e.ctrlKey&&!e.metaKey))return;e.preventDefault();zoom=clamp(zoom*Math.exp(e.deltaY*.003),.64,2.1);draw()},{passive:false});
world.addEventListener('keydown',e=>{if(!renderer)return;const key=e.key;if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','-','=',' ','Enter'].includes(key))return;e.preventDefault();
 if(key==='ArrowLeft'||key==='ArrowRight'){const delta=key==='ArrowLeft'?-1:1;if(mode==='browse'&&!e.shiftKey){moveBy(delta);return}rotate(delta*.15,0);}if(key==='ArrowUp')rotate(0,.15);if(key==='ArrowDown')rotate(0,-.15);
 if(key==='+'||key==='=')zoom=clamp(zoom*.9,.64,2.1);if(key==='-')zoom=clamp(zoom*1.11,.64,2.1);if((key===' '||key==='Enter')&&mode==='pile')scatter();draw()});
$('browse').onclick=()=>setMode('browse');$('pile').onclick=()=>setMode('pile');$('grid').onclick=()=>setMode('grid');previous.onclick=()=>moveBy(-1);next.onclick=()=>moveBy(1);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&mode==='browse'&&browseObj&&!reduce.matches)animate()});
reduce.addEventListener('change',()=>{if(mode==='browse'&&browseObj&&!reduce.matches)animate()});reset.onclick=doReset;scatterButton.onclick=scatter;info();try{room();setMode('browse',true)}catch{renderer=null;status('3D is unavailable in this browser.',true)}
