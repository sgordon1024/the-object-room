// Meter-scale inner bottle, Y-up. Conservative inner glass envelope.
export const rings = [
 [.013,.0340,.0258,4.15],[.029,.0396,.0303,4.25],[.046,.0405,.0305,4.2],
 [.066,.0433,.0320,4.1],[.085,.0452,.0333,4.05],[.103,.0464,.0342,3.9],
 [.117,.0462,.0341,3.72],[.130,.0433,.0322,3.45],[.141,.0388,.0296,3.07],
 [.150,.0314,.0243,2.76],[.157,.0235,.0188,2.55],[.164,.0173,.0143,2.35],
 [.175,.0117,.0109,2.02],[.195,.0114,.0109,2],[.232,.0120,.0115,2],
 [.250,.0125,.0118,2]
];
export const level = .064;
const N=24;
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>a.map(x=>x/Math.hypot(...a));
const vol=(a,b,c)=>dot(a,cross(b,c))/6;
const aff=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
export function contour([y,rx,rz,p],j) {
 const t=j/N*Math.PI*2, c=Math.cos(t),s=Math.sin(t);
 return [rx*Math.sign(c)*Math.abs(c)**(2/p),y,rz*Math.sign(s)*Math.abs(s)**(2/p)];
}
const verts=rings.flatMap(r=>Array.from({length:N},(_,j)=>contour(r,j)));
const faces=[]; const lo=verts.push([0,rings[0][0],0])-1, hi=verts.push([0,rings.at(-1)[0],0])-1;
for(let j=0;j<N;j++){
 const k=(j+1)%N, top=(rings.length-1)*N;
 faces.push([lo,j,k],[hi,top+k,top+j]);
 for(let i=0;i<rings.length-1;i++) {
 const a=i*N+j,b=i*N+k,c=(i+1)*N+k,d=(i+1)*N+j;
 faces.push([a,d,c],[a,c,b]);
 }
}
const tetraV=(ax,ay,az,bx,by,bz,cx,cy,cz)=>
 (ax*(by*cz-bz*cy)+ay*(bz*cx-bx*cz)+az*(bx*cy-by*cx))/6;
const fulls=faces.map(f=>vol(...f.map(i=>verts[i])));
const basis=n=>{const a=unit(cross(Math.abs(n[0])>.8?[0,1,0]:[1,0,0],n));return [a,cross(n,a)]};
export function solvePlane(normal, fill=targetVolume, iterations=14){
 const s=verts.map(p=>dot(normal,p)); let a=Math.min(...s),b=Math.max(...s);
 // Translate origin onto the clipping plane. Cap tetrahedra have zero volume,
 // so measuring closed volume doesn't need cap construction/sorting.
 for(let i=0;i<iterations;i++) {
 const h=(a+b)*.5;
 const v=measure(normal,h,s);
 if(v<fill)a=h;else b=h;
 }
 return (a+b)*.5;
}
function measure(n,h,s=verts.map(p=>dot(n,p))){
 const x=n[0]*h,y=n[1]*h,z=n[2]*h;
 let v=0;
 for(let k=0;k<faces.length;k++) {
   const [ia,ib,ic]=faces[k], da=s[ia]-h,db=s[ib]-h,dc=s[ic]-h;
   const a=verts[ia],b=verts[ib],c=verts[ic];
   let mask=(da<=0?1:0)|(db<=0?2:0)|(dc<=0?4:0);
   if(mask===0)continue;
   if(mask===7){
    v+=tetraV(a[0]-x,a[1]-y,a[2]-z,b[0]-x,b[1]-y,b[2]-z,c[0]-x,c[1]-y,c[2]-z);
    continue;
   }
   if(mask===1||mask===2||mask===4) {
    const p=mask===1?a:mask===2?b:c,q=mask===1?b:mask===2?c:a,r=mask===1?c:mask===2?a:b;
    const dp=mask===1?da:mask===2?db:dc,dq=mask===1?db:mask===2?dc:da,dr=mask===1?dc:mask===2?da:db;
    const t=dp/(dp-dq), u=dp/(dp-dr);
    v+=tetraV(p[0]-x,p[1]-y,p[2]-z,p[0]+(q[0]-p[0])*t-x,p[1]+(q[1]-p[1])*t-y,p[2]+(q[2]-p[2])*t-z,p[0]+(r[0]-p[0])*u-x,p[1]+(r[1]-p[1])*u-y,p[2]+(r[2]-p[2])*u-z);
   } else {
    const p=mask===6?a:mask===5?b:c,q=mask===6?b:mask===5?c:a,r=mask===6?c:mask===5?a:b;
    const dp=mask===6?da:mask===5?db:dc,dq=mask===6?db:mask===5?dc:da,dr=mask===6?dc:mask===5?da:db;
    const t=dp/(dp-dq),u=dp/(dp-dr);
    v+=tetraV(a[0]-x,a[1]-y,a[2]-z,b[0]-x,b[1]-y,b[2]-z,c[0]-x,c[1]-y,c[2]-z)-
       tetraV(p[0]-x,p[1]-y,p[2]-z,p[0]+(q[0]-p[0])*t-x,p[1]+(q[1]-p[1])*t-y,p[2]+(q[2]-p[2])*t-z,p[0]+(r[0]-p[0])*u-x,p[1]+(r[1]-p[1])*u-y,p[2]+(r[2]-p[2])*u-z);
   }
 }
 return v;
}
export const volume=measure;
export const targetVolume=measure([0,1,0],level);
export const totalVolume=fulls.reduce((a,b)=>a+b,0);
export function liquidMesh(normal,h,wall,cap){
 const d=verts.map(v=>dot(v,normal)-h), cuts=new Map(), links=[];
 let wi=0,ci=0;
 const push=(out,index,p)=>{out[index++]=p[0];out[index++]=p[1];out[index++]=p[2];return index;};
 for(const f of faces){
  const poly=[],hit=[];
  for(let j=0;j<3;j++){
   const a=f[j],b=f[(j+1)%3],pa=verts[a],pb=verts[b];
   if(d[a]<=0)poly.push(pa);
   if((d[a]<=0)!==(d[b]<=0)){
    const key=Math.min(a,b)*verts.length+Math.max(a,b);
    if(!cuts.has(key))cuts.set(key,aff(pa,pb,d[a]/(d[a]-d[b])));
    poly.push(cuts.get(key));hit.push(key);
   }
  }
  if(hit.length===2)links.push(hit);
  for(let i=1;i+1<poly.length;i++){
   wi=push(wall,wi,poly[0]);wi=push(wall,wi,poly[i]);wi=push(wall,wi,poly[i+1]);
  }
 }
 // Track edge connectivity instead of sorting about a center, so e.g. a ring
 // through a shoulder and through the neck can be separate closed surfaces.
 const nodes=new Map();
 links.forEach(([a,b])=>{if(!nodes.has(a))nodes.set(a,[]);if(!nodes.has(b))nodes.set(b,[]);nodes.get(a).push(b);nodes.get(b).push(a);});
 const seen=new Set();
 const [u,v]=basis(normal);
 for(const start of nodes.keys()){
  if(seen.has(start))continue;
  const path=[];let k=start;
  while(!seen.has(k)){
   seen.add(k);path.push(cuts.get(k));k=nodes.get(k).find(j=>!seen.has(j));
   if(k===undefined)break;
  }
  if(path.length<3)continue;
  const xy=path.map(p=>[dot(p,u),dot(p,v)]);
  const signed=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  const idx=path.map((_,i)=>i);
  if(xy.reduce((sum,p,i)=>sum+p[0]*xy[(i+1)%xy.length][1]-p[1]*xy[(i+1)%xy.length][0],0)<0)idx.reverse();
  let tries=idx.length*idx.length;
  while(idx.length>=3&&tries-->0){
   let removed=false;
   for(let i=0;i<idx.length;i++){
    const a=idx[(i+idx.length-1)%idx.length],b=idx[i],c=idx[(i+1)%idx.length];
    const A=xy[a],B=xy[b],C=xy[c];
    if(signed(A,B,C)<1e-13) continue;
    if(idx.some(p=>p!==a&&p!==b&&p!==c&&signed(A,B,xy[p])>1e-13&&signed(B,C,xy[p])>1e-13&&signed(C,A,xy[p])>1e-13))continue;
    ci=push(cap,ci,path[a]);ci=push(cap,ci,path[b]);ci=push(cap,ci,path[c]);idx.splice(i,1);removed=true;break;
   }
   if(!removed)break;
  }
 }
 return {wallCount:wi/3,capCount:ci/3,boundary:links.map(([a,b])=>[cuts.get(a),cuts.get(b)])};
}
