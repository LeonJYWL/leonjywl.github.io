// All offsets, component widths and predictor codes come from the offline packer.
// Decode into the final typed-array backing store. Never round floats through JS.
function unpack(src, dst, code, width, lanes){
  if(!code){new Uint8Array(dst).set(src);return}
  const out=width===2?new Uint16Array(dst):new Uint32Array(dst)
  const n=out.length/lanes
  for(let j=0;j<lanes;j++){
    const m=((code>>>(4*j))&15)-1,base=j*n*width,linear=m===4||m===5
    let a=0,b=0
    for(let i=0;i<n;i++){
      let v=0
      for(let k=0;k<width;k++)v|=src[base+(linear?i*width+k:k*n+i)]<<(k*8)
      if(m===1||m===5||m===8)v^=a
      else if(m!==0&&m!==4){
        if(m!==9)v=(v>>>1)^-(v&1)
        v=(v+a+((m===3||m===7)?a-b:0))|0
      }
      b=a;a=width===2?v&65535:v
      out[i*lanes+j]=m>=6&&v<0?v^0x7fffffff:v
    }
  }
}
export function records(chunk,source){
  const h=new DataView(chunk.buffer,chunk.byteOffset,chunk.byteLength)
  for(let i=0;i<chunk.length;){
    const index=h.getUint16(i,true),code=h.getUint16(i+2,true),length=h.getUint32(i+4,true)
    const bytes=chunk.subarray(i+12,i+12+length)
    if(bytes.length!==length)throw Error('Truncated record')
    if(index===65535){
      source.json=new TextDecoder().decode(bytes.subarray(20,-8))
    }else{
      const dst=source.views[index]??=new ArrayBuffer(length)
      if(length!==dst.byteLength)throw Error('Invalid view')
      unpack(bytes,dst,code,h.getUint8(i+8),h.getUint8(i+9))
      source.present.add(index)
    }
    i+=length+12
  }
}
export async function expand(data,size){
  if(!globalThis.DecompressionStream){
    await import('../vendor/fflate-0.8.2.js')
    return globalThis.fflate.gunzipSync(data)
  }
  const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip')).getReader()
  const out=new Uint8Array(size)
  let pos=0
  for(;;){
    const {done,value}=await stream.read()
    if(done)break
    out.set(value,pos);pos+=value.length
  }
  if(pos!==size)throw Error('Invalid expanded size')
  return out
}
