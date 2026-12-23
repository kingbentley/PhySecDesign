// Written by a separate reviewer to break bounded.mjs: random layouts, each settled square checked
// against sight lines worked out in 3D. node fuzz.mjs <seed> <seconds>. An empty `bad` means none broke.
import {X,rng,truth} from './lib.mjs';
const {measure,zoneModels}=await import('../bounded.mjs');
const [seed0,secs,mode='all']=[+process.argv[2],+process.argv[3],process.argv[4]];
const r=rng(seed0),U=(a,b)=>a+(b-a)*r(),P=l=>l[Math.floor(r()*l.length)];
function solid(cx,cy,s){const k=P(['box','L','U','star','tri']);const a=U(0,6.28),R=([x,y])=>[cx+s*(x*Math.cos(a)-y*Math.sin(a)),cy+s*(x*Math.sin(a)+y*Math.cos(a))];
 const o={box:[[-1,-.4],[1,-.4],[1,.4],[-1,.4]],L:[[-1,-1],[1,-1],[1,-.3],[-.3,-.3],[-.3,1],[-1,1]],U:[[-1,-1],[1,-1],[1,1],[.5,1],[.5,-.5],[-.5,-.5],[-.5,1],[-1,1]],star:Array.from({length:10},(_,i)=>{const q=i*Math.PI/5,l=i%2?.4:1;return[l*Math.cos(q),l*Math.sin(q)]}),tri:[[-1,-1],[1,-.6],[0,1]]}[k];
 const p=o.map(R);return r()<.5?p:p.reverse()}
const T0=Date.now();let n=0,pts=0,bad={},cnt={};
while(Date.now()-T0<secs*1000){
 const H=P([0,0,1.5]),h=U(2,6),tags=[];const S=P([.05,.5,3,12]);
 const cam=()=>({x:U(-12,12),y:U(-12,12),height:h,bearing:P([0,90,U(0,360),U(0,360)]),tilt:P([0,90,U(0,90),U(0,90),U(10,40)]),lens:U(1.2,8),sensorWidth:6.4,aspectRatio:P([1,16/9]),range:P([U(3,15),40,150]),imageWidth:2688});
 const cameras=Array.from({length:P([1,1,2,3])},cam),c=cameras[0];const barriers=[];
 for(let i=P([0,1,2,3]);i>0;i--){const k=P(['wall','wall','solid','over','nearwall','nearwall']);tags.push(k);
  const hh=P([U(.3,2),h,h-1e-9,h-1e-3,h-.05,h+1,H+1e-6,H+.01]);
  if(k==='wall')barriers.push({kind:'wall',height:hh,points:Array.from({length:P([2,3,5])},()=>[U(-12,12),U(-12,12)])});
  if(k==='solid')barriers.push({kind:'obstacle',height:hh,points:solid(U(-10,10),U(-10,10),U(.3,4))});
  if(k==='over')barriers.push({kind:'obstacle',height:hh,points:solid(c.x+U(-.6,.6),c.y+U(-.6,.6),U(.3,3))});
  if(k==='nearwall'||k==='thruwall'){const a=U(0,6.28),d=k==='thruwall'?0:P([1e-6,1e-3,.02,.1,.3]),L=U(1,20),M=U(1,20),u=[Math.cos(a),Math.sin(a)];
   barriers.push({kind:'wall',height:hh,points:[[c.x-L*u[0]-d*u[1],c.y-L*u[1]+d*u[0]],[c.x+M*u[0]-d*u[1],c.y+M*u[1]+d*u[0]]]})}}
 const zx=U(-12,12),zy=U(-12,12);let zone=P([[[0,0],[S,0],[S,S],[0,S]],[[0,0],[S,0],[S*.3,S*.3],[0,S]],[[0,0],[S*3,0],[S*3,S*.02],[0,S*.02]]]).map(([x,y])=>[x+zx,y+zy]);
 const cs={cameras,barriers,zone,level:P(['detect','observe','recognize']),targetHeight:H};n++;
 // settle, then check every settled 1-piece verdict by sampling
 const models=zoneModels(cs),m=measure(zone,models,{done:(l,u)=>u-l<=.05,limit:20000});
 for(let i=0;i<6;i++){const f=P([.02,.1,.4])*S,x=zx+U(0,S*(1)),y=zy+U(0,zone[2][1]-zy);const q=[[x,y],[x+f,y],[x+f*.8,y+f],[x,y+f]];
  const k=measure(q,models,{cell:1e6,limit:0});const v=k.low>99.999?1:k.high<.001?0:null;if(v===null)continue;
  for(let j=0;j<25;j++){const s=r(),t=r()*(1-0),px=q[0][0]+f*s*(1-.2*t),py=y+f*t,tr=truth(cs,H,px,py);if(tr===null)continue;pts++;
   if(tr!==v){const key=[...new Set(tags)].sort().join('+');bad[key]=(bad[key]||0)+1;if(bad[key]===1)console.log('BAD',key,'claimed',v,'truth',tr,[px,py],JSON.stringify(cs));break}}}
 if(!(m.low<=m.high+1e-9)||m.low<-1e-9||m.high>100+1e-6)console.log('ORDER',m,JSON.stringify(cs));
}
console.log({n,pts,bad});
