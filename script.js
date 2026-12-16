'use strict';
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlayTitle');
const overlayText = document.getElementById('overlayText');
const startButton = document.getElementById('startButton');
const pauseButton = document.getElementById('pauseButton');
const restartButton = document.getElementById('restartButton');
const muteButton = document.getElementById('muteButton');
const scoreLabel = document.getElementById('score');
const healthLabel = document.getElementById('health');
const statusLabel = document.getElementById('status');
const W = canvas.width, H = canvas.height;
const keys = new Set();
const stars = Array.from({length:110},()=>({x:Math.random()*W,y:Math.random()*H,r:.5+Math.random()*1.5,speed:15+Math.random()*55}));
let player={x:W/2,y:H-55,w:46,h:38,speed:360,health:3,invulnerable:0};
let bullets=[],enemies=[],particles=[];
let score=0,elapsed=0,spawnTimer=.7,fireTimer=0,flash=0;
let state='ready',lastTime=0,frameId=0;
let muted=false,audioContext=null;

function unlockAudio(){
  if(muted)return;
  try{
    const AudioCtor=window.AudioContext||window.webkitAudioContext;
    if(!AudioCtor)return;
    if(!audioContext)audioContext=new AudioCtor();
    if(audioContext.state==='suspended')audioContext.resume().catch(()=>{});
  }catch(error){/* Audio is optional; game remains playable. */}
}
function sound(kind){
  if(muted||!audioContext||audioContext.state!=='running')return;
  try{
    const now=audioContext.currentTime;
    const osc=audioContext.createOscillator();
    const gain=audioContext.createGain();
    osc.connect(gain);gain.connect(audioContext.destination);
    const duration=kind==='shoot'?.085:kind==='hit'?.22:.16;
    osc.type=kind==='shoot'?'square':'sawtooth';
    osc.frequency.setValueAtTime(kind==='shoot'?700:kind==='hit'?160:270,now);
    osc.frequency.exponentialRampToValueAtTime(kind==='shoot'?260:kind==='hit'?55:85,now+duration);
    gain.gain.setValueAtTime(.0001,now);
    gain.gain.exponentialRampToValueAtTime(kind==='shoot'?.035:.075,now+.008);
    gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
    osc.start(now);osc.stop(now+duration+.01);
  }catch(error){/* Ignore unsupported audio behavior. */}
}
function updateHud(){
  scoreLabel.textContent=`Score: ${score}`;
  healthLabel.textContent=`Health: ${'♥ '.repeat(player.health)}${'♡ '.repeat(3-player.health)}`.trim();
  healthLabel.setAttribute('aria-label',`Health: ${player.health} of 3`);
  statusLabel.textContent=state==='playing'?'Playing':state==='paused'?'Paused':state==='over'?'Game Over':'Ready';
}
function start(){
  unlockAudio();cancelAnimationFrame(frameId);
  player={x:W/2,y:H-55,w:46,h:38,speed:360,health:3,invulnerable:0};
  bullets=[];enemies=[];particles=[];score=0;elapsed=0;spawnTimer=.7;fireTimer=0;flash=0;
  keys.clear();state='playing';overlay.classList.add('hidden');
  pauseButton.disabled=false;pauseButton.textContent='Pause';restartButton.disabled=false;
  updateHud();lastTime=performance.now();frameId=requestAnimationFrame(loop);
}
function pause(){
  if(state==='playing'){
    state='paused';keys.clear();cancelAnimationFrame(frameId);
    overlayTitle.textContent='Paused';overlayText.textContent='Press Resume or P to continue.';
    startButton.textContent='Resume';overlay.classList.remove('hidden');pauseButton.textContent='Resume';
  }else if(state==='paused'){
    unlockAudio();state='playing';overlay.classList.add('hidden');pauseButton.textContent='Pause';
    lastTime=performance.now();frameId=requestAnimationFrame(loop);
  }
  updateHud();
}
function gameOver(){
  state='over';keys.clear();pauseButton.disabled=true;
  overlayTitle.textContent='Game Over';overlayText.textContent=`Final score: ${score}. Ready for another round?`;
  startButton.textContent='Restart Game';overlay.classList.remove('hidden');updateHud();
}
function overlap(a,b){
  return Math.abs(a.x-b.x)*2<a.w+b.w && Math.abs(a.y-b.y)*2<a.h+b.h;
}
function burst(x,y,color,count=13){
  for(let i=0;i<count;i++){
    const angle=Math.random()*Math.PI*2,speed=55+Math.random()*155;
    particles.push({x,y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,life:.35+Math.random()*.3,maxLife:.65,color,r:2+Math.random()*3});
  }
}
function damage(){
  if(player.invulnerable>0)return;
  player.health--;player.invulnerable=1.35;flash=.2;
  burst(player.x,player.y,'#65eaff',19);sound('hit');updateHud();
  if(player.health<=0)gameOver();
}
function update(dt){
  elapsed+=dt;
  const difficulty=Math.min(elapsed/100,1);
  const direction=Number(keys.has('ArrowRight')||keys.has('KeyD'))-Number(keys.has('ArrowLeft')||keys.has('KeyA'));
  player.x=Math.max(player.w/2,Math.min(W-player.w/2,player.x+direction*player.speed*dt));
  player.invulnerable=Math.max(0,player.invulnerable-dt);
  flash=Math.max(0,flash-dt);
  fireTimer-=dt;
  if(keys.has('Space')&&fireTimer<=0){
    bullets.push({x:player.x,y:player.y-25,w:6,h:17});fireTimer=.21;sound('shoot');
  }
  for(const star of stars){star.y+=star.speed*dt;if(star.y>H){star.y=0;star.x=Math.random()*W;}}
  for(const b of bullets)b.y-=560*dt;
  bullets=bullets.filter(b=>b.y+b.h/2>=0);
  spawnTimer-=dt;
  if(spawnTimer<=0){
    enemies.push({x:25+Math.random()*(W-50),y:-30,w:38,h:32,speed:75+Math.random()*35+95*difficulty});
    spawnTimer=(.95+Math.random()*.4)*(1-.53*difficulty);
  }
  for(const e of enemies)e.y+=e.speed*dt;
  // Resolve projectile collisions first. A bullet can destroy only one enemy.
  for(let i=enemies.length-1;i>=0;i--){
    const e=enemies[i];let destroyed=false;
    for(let j=bullets.length-1;j>=0;j--){
      if(overlap(e,bullets[j])){bullets.splice(j,1);destroyed=true;break;}
    }
    if(destroyed){burst(e.x,e.y,'#ff9475');sound('explosion');enemies.splice(i,1);score+=10;updateHud();continue;}
    if(overlap(e,player)){
      enemies.splice(i,1);burst(e.x,e.y,'#ff657c');damage();
      if(state==='over')break;
      continue;
    }
    if(e.y-e.h/2>H)enemies.splice(i,1);
  }
  for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;}
  particles=particles.filter(p=>p.life>0);
}
function drawShip(x,y,enemy=false){
  ctx.save();ctx.translate(x,y);ctx.fillStyle=enemy?'#ff657c':'#66eaff';ctx.beginPath();
  if(enemy){ctx.moveTo(0,16);ctx.lineTo(-19,-12);ctx.lineTo(-10,-7);ctx.lineTo(0,-16);ctx.lineTo(10,-7);ctx.lineTo(19,-12);}
  else{ctx.moveTo(0,-19);ctx.lineTo(-23,17);ctx.lineTo(-8,11);ctx.lineTo(0,17);ctx.lineTo(8,11);ctx.lineTo(23,17);}
  ctx.closePath();ctx.fill();ctx.fillStyle=enemy?'#ffcb76':'#ffffff';ctx.fillRect(-4,-6,8,11);ctx.restore();
}
function draw(){
  ctx.fillStyle='#050b1d';ctx.fillRect(0,0,W,H);
  for(const s of stars){ctx.globalAlpha=.35+s.r*.25;ctx.fillStyle='#b6d8ff';ctx.beginPath();ctx.arc(s.x,s.y,s.r,0,Math.PI*2);ctx.fill();}
  ctx.globalAlpha=1;
  for(const e of enemies)drawShip(e.x,e.y,true);
  if(player.health>0&&(player.invulnerable<=0||Math.floor(player.invulnerable*12)%2===0))drawShip(player.x,player.y);
  ctx.fillStyle='#ffe784';ctx.shadowColor='#ffe784';ctx.shadowBlur=12;
  for(const b of bullets)ctx.fillRect(b.x-b.w/2,b.y-b.h/2,b.w,b.h);
  ctx.shadowBlur=0;
  for(const p of particles){ctx.globalAlpha=Math.min(1,p.life/p.maxLife);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill();}
  ctx.globalAlpha=1;
  if(flash>0){ctx.fillStyle=`rgba(255,70,95,${flash*.55})`;ctx.fillRect(0,0,W,H);}
}
function loop(time){
  if(state!=='playing')return;
  const dt=Math.min(Math.max((time-lastTime)/1000,0),.04);lastTime=time;
  update(dt);draw();
  if(state==='playing')frameId=requestAnimationFrame(loop);
}
window.addEventListener('keydown',e=>{
  if(['ArrowLeft','ArrowRight','Space','KeyA','KeyD','KeyP'].includes(e.code)){
    if(state==='playing'||state==='paused')e.preventDefault();
    if(e.code==='KeyP'&&!e.repeat&&(state==='playing'||state==='paused')){pause();return;}
    if(state==='playing')keys.add(e.code);
  }
});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',()=>keys.clear());
startButton.addEventListener('click',()=>state==='paused'?pause():start());
pauseButton.addEventListener('click',pause);
restartButton.addEventListener('click',start);
muteButton.addEventListener('click',()=>{
  muted=!muted;muteButton.textContent=muted?'Sound: Off':'Sound: On';
  muteButton.setAttribute('aria-pressed',String(muted));if(!muted)unlockAudio();
});
updateHud();draw();
