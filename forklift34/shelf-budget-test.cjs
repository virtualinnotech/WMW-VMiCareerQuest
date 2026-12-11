// Budget only the additional rack asset, not the overall fair or a Chromebook.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const glb=fs.readFileSync(path.join(__dirname,'warehouse-shelf.glb'));
assert.equal(glb.readUInt32LE(0),0x46546c67);
assert(glb.length<=384*1024,'rack transfer exceeds 384 KiB');
const jsonBytes=glb.readUInt32LE(12),j=JSON.parse(glb.subarray(20,20+jsonBytes).toString());
const bin=glb.subarray(28+jsonBytes);
let triangles=0,vertices=0,draws=0;
for(const m of j.meshes)for(const p of m.primitives){
  assert.equal(p.mode??4,4,'triangle primitives only');
  const v=j.accessors[p.attributes.POSITION].count;
  vertices+=v;triangles+=(p.indices===undefined?v:j.accessors[p.indices].count)/3;draws++;
}
assert.equal(draws,1,'reuse one mesh draw per rack');
assert(Number.isInteger(triangles)&&triangles>0&&triangles<=2500);
assert(vertices<=5000);
assert.equal(j.images.length,1);
const image=j.images[0],view=j.bufferViews[image.bufferView];
assert(Number.isInteger(image.bufferView)&&!image.uri,'texture must be embedded and self-contained');
const tex=bin.subarray(view.byteOffset??0,(view.byteOffset??0)+view.byteLength);
function size(){
 if(image.mimeType==='image/png')return [tex.readUInt32BE(16),tex.readUInt32BE(20)];
 if(image.mimeType!=='image/jpeg')throw Error('Unexpected rack atlas format');
 for(let i=2;i+7<tex.length;){
  assert.equal(tex[i++],0xff);
  while(tex[i]===0xff)i++;
  const m=tex[i++],len=tex.readUInt16BE(i);
  if([0xc0,0xc1,0xc2,0xc3].includes(m))return [tex.readUInt16BE(i+5),tex.readUInt16BE(i+3)];
  if(m===0xda||m===0xd9||len<2)break;
  i+=len;
 }
 throw Error('JPEG dimensions missing');
}
const [w,h]=size();
assert(w>0&&h>0&&w<=512&&h<=512,'rack atlas must be at most 512 px');
assert(!j.animations?.length&&!j.skins?.length,'rack must be static');
const textureMipBytes=Math.ceil(w*h*4*4/3);
console.log(JSON.stringify({transferBytes:glb.length,trianglesPerRack:triangles,trianglesSixRacks:triangles*6,vertices,drawsPerRack:draws,atlas:[w,h],estimatedSharedTextureMiB:Math.round(textureMipBytes/1048576*100)/100}));
