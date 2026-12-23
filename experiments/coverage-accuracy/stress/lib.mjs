// own geometry: 3D pinhole + sight-line against prisms/panels
export const PPM={detect:25,observe:63,recognize:125,identify:250};
export const X='../';
export function rng(s){return ()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const inR=(x,y,p)=>{let c=false;for(let i=0;i<p.length;i++){const [ax,ay]=p[i],[bx,by]=p[(i+1)%p.length];if((ay>y)!==(by>y)&&x<ax+(y-ay)*(bx-ax)/(by-ay))c=!c}return c};
function hit(ex,ey,dx,dy,a,b){const wx=b[0]-a[0],wy=b[1]-a[1],den=dx*wy-dy*wx;if(den===0)return null;const qx=a[0]-ex,qy=a[1]-ey;const t=(qx*wy-qy*wx)/den,u=(qx*dy-qy*dx)/den;return u>=0&&u<=1&&t>0&&t<=1?t:null}
export function sees(c,bars,H,level,x,y){
 const dx=x-c.x,dy=y-c.y,dz=H-c.height; if(dz>=0||Math.hypot(dx,dy)>c.range)return false;
 const B=c.bearing*Math.PI/180,T=c.tilt*Math.PI/180;
 // rotate into camera coordinates
 const fwd=dx*Math.sin(B)+dy*Math.cos(B),lat=dx*Math.cos(B)-dy*Math.sin(B);
 const depth=fwd*Math.cos(T)-dz*Math.sin(T),v=fwd*Math.sin(T)+dz*Math.cos(T);
 if(depth<=0)return false; const w=c.sensorWidth/(2*c.lens);
 if(Math.abs(lat)>w*depth||Math.abs(v)>w/c.aspectRatio*depth)return false;
 if(level&&c.imageWidth/(2*w*depth)<PPM[level])return false;
 for(const b of bars){const p=b.points,z=t=>c.height+dz*t;
  if(b.kind==='wall'){for(let i=1;i<p.length;i++){const t=hit(c.x,c.y,dx,dy,p[i-1],p[i]);if(t!==null&&z(t)<b.height)return false}}
  else{const s=[0,1];for(let i=0;i<p.length;i++){const t=hit(c.x,c.y,dx,dy,p[i],p[(i+1)%p.length]);if(t!==null)s.push(t)}s.sort((m,n)=>m-n);
   for(let i=1;i<s.length;i++){if(s[i]-s[i-1]<1e-12)continue;const m=(s[i]+s[i-1])/2;if(z(s[i])<b.height&&inR(c.x+dx*m,c.y+dy*m,p))return false}}}
 return true}
/** robust union verdict: 1/0 or null near an edge */
export function truth(cs,H,x,y,e=2e-5){const f=(x,y)=>cs.cameras.some(c=>sees(c,cs.barriers,H,cs.level,x,y));const v=f(x,y);for(let k=0;k<6;k++)if(f(x+e*Math.cos(k+.3),y+e*Math.sin(k+.3))!==v)return null;return v?1:0}
