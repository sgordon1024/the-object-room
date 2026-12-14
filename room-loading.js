(() => {
 'use strict';
 const shell=document.getElementById('load-visual'),host=document.getElementById('load-lottie');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let player,ready=false,requested=false;
 function sync(){
  if(!player||!ready)return;
  if(shell.hidden||document.hidden)player.pause();
  else if(reduced.matches)player.goToAndStop(18,true);
  else player.play();
 }
 function start(){
  if(requested||reduced.matches&&shell.hidden)return;
  requested=true;
  const script=document.createElement('script');
  script.src='./vendor/lottie-light-5.13.0.min.js';
  script.async=true;
  script.onload=()=>{
   try{
    player=window.lottie.loadAnimation({container:host,renderer:'svg',loop:true,autoplay:false,path:'./assets/cube-loader.json',rendererSettings:{progressiveLoad:false}});
    player.addEventListener('DOMLoaded',()=>{ready=true;shell.classList.add('has-lottie');sync()});
    player.addEventListener('data_failed',()=>{shell.classList.remove('has-lottie');ready=false});
   }catch{ /* The inline SVG remains visible. */ }
  };
  document.head.append(script);
 }
 new MutationObserver(()=>{if(!shell.hidden)start();sync()}).observe(shell,{attributes:true,attributeFilter:['hidden']});
 document.addEventListener('visibilitychange',sync);
 reduced.addEventListener('change',sync);
 document.getElementById('room-app').addEventListener('error',()=>{
  shell.hidden=true;
  const message=document.getElementById('loading');
  message.textContent='The room didn’t load. Reload to try again.';
  message.hidden=false;message.classList.add('error');
 });
 start();
})();
