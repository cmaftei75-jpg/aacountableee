// Short synthesized UI sounds (no audio files needed).
let ctx=null;
function ac(){
 if(!ctx){const C=window.AudioContext||window.webkitAudioContext;if(!C)return null;ctx=new C();}
 if(ctx.state==='suspended')ctx.resume();
 return ctx;
}
function tone(a,freq,start,dur,vol,type='sine'){
 const o=a.createOscillator(),g=a.createGain();
 o.type=type;o.frequency.setValueAtTime(freq,start);
 g.gain.setValueAtTime(0.0001,start);
 g.gain.exponentialRampToValueAtTime(vol,start+0.012);
 g.gain.exponentialRampToValueAtTime(0.0001,start+dur);
 o.connect(g).connect(a.destination);o.start(start);o.stop(start+dur+0.02);
}
// pop: soft bubble when an invoice is read. coin: bright two-note chime for a positive result.
export function playSfx(name,volume=0.5){
 const a=ac();if(!a)return;
 const t0=a.currentTime+0.01;
 if(name==='coin'){
  tone(a,988,t0,0.18,0.12*volume*2,'triangle');
  tone(a,1319,t0+0.09,0.42,0.1*volume*2,'triangle');
 }else{
  const o=a.createOscillator(),g=a.createGain();
  o.type='sine';o.frequency.setValueAtTime(520,t0);o.frequency.exponentialRampToValueAtTime(880,t0+0.12);
  g.gain.setValueAtTime(0.0001,t0);g.gain.exponentialRampToValueAtTime(0.14*volume*2,t0+0.02);g.gain.exponentialRampToValueAtTime(0.0001,t0+0.2);
  o.connect(g).connect(a.destination);o.start(t0);o.stop(t0+0.22);
 }
}
