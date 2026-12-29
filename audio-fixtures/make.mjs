import { writeFile } from 'node:fs/promises';
// Synthetic single-tone test signal; neither music nor recordings.
const frames=4800, rate=48000;
for (const name of ['clean','jump','quiet']) {
  const data=Buffer.alloc(44+frames*2);
  data.write('RIFF',0); data.writeUInt32LE(data.length-8,4); data.write('WAVEfmt ',8);
  data.writeUInt32LE(16,16); data.writeUInt16LE(1,20); data.writeUInt16LE(1,22);
  data.writeUInt32LE(rate,24); data.writeUInt32LE(rate*2,28);
  data.writeUInt16LE(2,32); data.writeUInt16LE(16,34);
  data.write('data',36); data.writeUInt32LE(frames*2,40);
  for(let i=0;i<frames;i++) {
    const a= name==='quiet' && (i<384 || i>=frames-384) ? 0 :
      0.45*Math.sin(2*Math.PI*(name==='jump'?102.5:100)*i/rate) +
      (name==='jump' && i>frames-240 ? 0.38 : 0);
    data.writeInt16LE(Math.round(a*32767),44+i*2);
  }
  await writeFile(new URL(name+'.wav',import.meta.url),data);
}
