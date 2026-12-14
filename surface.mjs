// Add a curved free surface over the volume-preserving gravity slice.
// Vertices with exactly zero liquid depth share the displaced meniscus height
// across wall/cap tessellation. Near the interface the wall tapers the offset.
const midpoint=(a,b)=>[(a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
function sqToLine(p,a,b){
 const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
 const x=p[0]-a[0],y=p[1]-a[1],z=p[2]-a[2];
 const t=Math.min(1,Math.max(0,(x*dx+y*dy+z*dz)/Math.max(1e-20,dx*dx+dy*dy+dz*dz)));
 return (x-dx*t)**2+(y-dy*t)**2+(z-dz*t)**2;
}
export function bendSurface({normal,h,srcWall,wc,srcCap,cc,boundary,wall,cap,phase,amplitude,travel}){
 const nz=Math.abs(normal[1])<.9?[0,1,0]:[1,0,0];
 const u=[nz[1]*normal[2]-nz[2]*normal[1],nz[2]*normal[0]-nz[0]*normal[2],nz[0]*normal[1]-nz[1]*normal[0]];
 const ul=Math.hypot(...u);for(let j=0;j<3;j++)u[j]/=ul;
 const v=[normal[1]*u[2]-normal[2]*u[1],normal[2]*u[0]-normal[0]*u[2],normal[0]*u[1]-normal[1]*u[0]];
 function bend(p,top) {
  const x=dot(p,u),z=dot(p,v);
  let rim=1;
  if(top) {
    let sq=1e-4;
    for(const [a,b] of boundary)sq=Math.min(sq,sqToLine(p,a,b));
    rim=Math.exp(-Math.sqrt(sq)/.0034);
  }
  // Long, broad slosh with a small trailing, cross-axis ripple.
  return .0016*rim+amplitude*(.71*Math.sin((x*63+z*42)-phase+travel)+.23*Math.sin((-x*123+z*79)-1.29*phase)+.11*Math.cos((x*41-z*109)+1.63*phase));
 }
 function triangles(input,total,levels,emit){
  function recurse(a,b,c,i){
   if(i===0){emit(a,b,c);return;}
   const ab=midpoint(a,b),bc=midpoint(b,c),ca=midpoint(c,a);
   recurse(a,ab,ca,i-1);recurse(ab,b,bc,i-1);recurse(ca,bc,c,i-1);recurse(ab,bc,ca,i-1);
  }
  for(let i=0;i<total*3;i+=9)
   recurse([input[i],input[i+1],input[i+2]],[input[i+3],input[i+4],input[i+5]],[input[i+6],input[i+7],input[i+8]],levels);
 }
 let ci=0,wi=0,weighted=0,area=0,max=-Infinity,min=Infinity;
 const heights=new Float32Array(cc*16);
 triangles(srcCap,cc,2,(a,b,c)=>{
  const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],i=c[0]-a[0],j=c[1]-a[1],k=c[2]-a[2];
  const A=Math.hypot(y*k-z*j,z*i-x*k,x*j-y*i);
  const va=bend(a,true),vb=bend(b,true),vc=bend(c,true);
  weighted+=A*(va+vb+vc)/3;area+=A;
  for(const [p,dy] of [[a,va],[b,vb],[c,vc]]){
   heights[ci/3]=dy;cap[ci++]=p[0];cap[ci++]=p[1];cap[ci++]=p[2];min=Math.min(min,dy);max=Math.max(max,dy);
  }
 });
 const mean=area?weighted/area:0;
 for(let i=0;i<ci;i+=3)for(let k=0;k<3;k++)cap[i+k]+=normal[k]*(heights[i/3]-mean);
 triangles(srcWall,wc,2,(a,b,c)=>{
  for(const p of [a,b,c]){
   const depth=h-dot(p,normal);
   const fade=Math.max(0,1-Math.max(0,depth)/.015);
   const d=(bend(p,false)-mean)*fade*fade;
   wall[wi++]=p[0]+normal[0]*d;wall[wi++]=p[1]+normal[1]*d;wall[wi++]=p[2]+normal[2]*d;
  }
 });
 return {wallCount:wi/3,capCount:ci/3,waveHeight:max-min,waveMean:mean};
}
