// Rasterize the icon (same shapes as app/icon.svg) to PNG with no dependencies.
const zlib = require("zlib"), fs = require("fs"), path = require("path");
function crc32(buf){let c,crc=~0;for(const b of buf){c=(crc^b)&255;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;crc=(crc>>>8)^c;}return ~crc>>>0;}
function chunk(t,d){const l=Buffer.alloc(4);l.writeUInt32BE(d.length);const td=Buffer.concat([Buffer.from(t),d]);const c=Buffer.alloc(4);c.writeUInt32BE(crc32(td));return Buffer.concat([l,td,c]);}
function inPoly(x,y,p){let i,j,c=false;for(i=0,j=p.length-1;i<p.length;j=i++){if(((p[i][1]>y)!=(p[j][1]>y))&&(x<(p[j][0]-p[i][0])*(y-p[i][1])/(p[j][1]-p[i][1])+p[i][0]))c=!c;}return c;}
function color(u,v,full){ // u,v in 0..64 icon space
  const r=14; const inRect=(()=>{const cx=Math.min(Math.max(u,r),64-r),cy=Math.min(Math.max(v,r),64-r);return (u-cx)**2+(v-cy)**2<=r*r;})();
  if(!inRect) return full?[122,31,31,255]:[0,0,0,0];
  if(inPoly(u,v,[[22,14],[46,14],[40,22],[46,30],[22,30]])) return [255,107,91,255];
  const d = u>=17.5&&u<=22.5&&v>=12&&v<=54 || (u-20)**2+(v-12)**2<=6.25 || (u-20)**2+(v-54)**2<=6.25;
  if(d) return [255,255,255,255];
  return [122,31,31,255];
}
function png(size,file,full){
  const raw=Buffer.alloc((size*4+1)*size);const S=4;
  for(let y=0;y<size;y++){raw[y*(size*4+1)]=0;for(let x=0;x<size;x++){const acc=[0,0,0,0];
    for(let sy=0;sy<S;sy++)for(let sx=0;sx<S;sx++){const c=color((x+(sx+.5)/S)/size*64,(y+(sy+.5)/S)/size*64,full);for(let k=0;k<4;k++)acc[k]+=c[k];}
    const o=y*(size*4+1)+1+x*4;for(let k=0;k<4;k++)raw[o+k]=Math.round(acc[k]/(S*S));}}
  const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(size,0);ihdr.writeUInt32BE(size,4);ihdr[8]=8;ihdr[9]=6;
  fs.writeFileSync(file,Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",ihdr),chunk("IDAT",zlib.deflateSync(raw)),chunk("IEND",Buffer.alloc(0))]));
}
const out=path.join(__dirname,"..","app");
png(192,path.join(out,"icon-192.png"),false);
png(512,path.join(out,"icon-512.png"),true); // full-bleed for maskable
console.log("ok");
