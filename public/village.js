// Two depths of falling snow and small pools of gaslight across the painted street.
const flakes=document.querySelector('.flurries');
for(let i=0;i<168;i++){
  const flake=document.createElement('i');
  flake.style.left=(i*37%103)+'%';
  flake.style.setProperty('--size',(1+i%5)+'px');
  flake.style.animationDuration=(5+i%9)+'s';
  flake.style.animationDelay=-(i*1.79)+'s';
  flake.style.pointerEvents='none';
  flakes.append(flake);
}
const lights=document.querySelector('.lights');
// Victorian street scene: windows and gas lamps scattered throughout
for(const [x,y] of [
  [15,38],[18,42],[22,45],[25,40],[28,43],[32,39],[35,44],
  [42,41],[45,38],[48,43],[52,40],[55,44],[58,39],[62,42],
  [68,45],[72,41],[75,38],[78,43],[82,40],[85,44],[88,39]
]){
  const glow=document.createElement('i');
  glow.style.left=x+'%';glow.style.top=y+'%';
  glow.style.animationDelay=-(x/3.7)+'s';
  glow.style.animationDuration=(3.5+(x*y)%2.5)+'s';
  lights.append(glow);
}
