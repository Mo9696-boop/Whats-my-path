// The 3D logo of the home page (made in Blender): plays once, then rests on its last image.
// Each video image is redrawn on a canvas without its background, so no video box shows on the page.
// Still image instead: reduced motion, blocked autoplay, or a video that is slow to arrive.
(function(root){
  const W=670,H=504,SLOW_MS=1500,MP4='/img/logo-3d.mp4',STILL='/img/logo-3d.webp';
  // Opacity of a pixel, from its distance to the background colour of the same image.
  function opacity(k){return k<=1?0:k>=9?255:(k-1)*32;}
  // Clears the background in place; the top left pixel is always background.
  function cutout(d){
    const r=d[0],g=d[1],b=d[2];
    for(let i=0;i<d.length;i+=4)d[i+3]=opacity(Math.max(Math.abs(d[i]-r),Math.abs(d[i+1]-g),Math.abs(d[i+2]-b)));
    return d;
  }
  let video=null,run=0;
  function load(){
    if(video)return video;
    video=document.createElement('video');video.muted=true;video.playsInline=true;video.preload='auto';video.src=MP4;
    return video;
  }
  function stop(){run++;if(video)video.pause();}
  function play(box){
    if(!box)return;
    stop();const me=run;box.replaceChildren();
    const still=()=>{const i=new Image(W,H);i.alt='';i.src=STILL;box.replaceChildren(i);};
    if(root.matchMedia&&root.matchMedia('(prefers-reduced-motion: reduce)').matches){still();return;}
    const c=document.createElement('canvas'),off=document.createElement('canvas');
    c.width=off.width=W;c.height=off.height=H;
    const x=c.getContext('2d'),o=off.getContext('2d',{willReadFrequently:true});
    if(!x||!o){still();return;}
    const v=load();let last=-1,shown=false;
    const giveUp=()=>{if(me!==run||shown)return;stop();still();};
    function draw(){
      if(me!==run)return;
      if(shown&&!box.isConnected){stop();return;}
      if(v.readyState>1&&!v.seeking&&v.currentTime!==last){
        last=v.currentTime;o.drawImage(v,0,0,W,H);
        const im=o.getImageData(0,0,W,H);cutout(im.data);x.putImageData(im,0,0);
        if(!shown){shown=true;box.replaceChildren(c);}
      }
      if(v.ended&&shown)return;
      requestAnimationFrame(draw);
    }
    try{v.currentTime=0;}catch{}
    setTimeout(giveUp,SLOW_MS);
    Promise.resolve(v.play()).then(()=>requestAnimationFrame(draw)).catch(giveUp);
  }
  root.Logo3D={play,stop,cutout,opacity};
})(typeof window==='undefined'?globalThis:window);
