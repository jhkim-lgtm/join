/* Playback stays in the project card. External players load only on request. */
(() => {
  'use strict';
  let active, youtubeAPI;
  function loadYouTube() {
    if (window.YT?.Player) return Promise.resolve(window.YT);
    if (!youtubeAPI) youtubeAPI = new Promise((resolve, reject) => {
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { previous?.(); resolve(window.YT); };
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.onerror = () => { youtubeAPI = undefined; script.remove(); reject(Error('YouTube')); };
      document.head.append(script);
    });
    return youtubeAPI;
  }
  const time = s => Math.floor(s/60) + ':' + String(Math.floor(s%60)).padStart(2,'0');
  const icons = {
    play:'<path d="M6 3l12 9-12 9z" fill="currentColor"/>',
    pause:'<path d="M6 4v16m10-16v16" stroke="currentColor" stroke-width="4"/>',
    sound:'<path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/><path d="M15 8q5 4 0 8m3-11q8 7 0 14" fill="none" stroke="currentColor" stroke-width="2"/>',
    muted:'<path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/><path d="m16 9 6 6m0-6-6 6" fill="none" stroke="currentColor" stroke-width="2"/>',
    full:'<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6" fill="none" stroke="currentColor" stroke-width="2"/>',
    collapse:'<path d="M9 3v6H3m12-6v6h6m0 6h-6v6M3 15h6v6" fill="none" stroke="currentColor" stroke-width="2"/>'
  };
  function label(button,icon,description) {
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">'+icons[icon]+'</svg>';
    button.title=description;
    button.setAttribute('aria-label',description);
  }
  function mount(card) {
    const frame=card.querySelector('.work-visual'), poster=frame.querySelector('img');
    const title=card.querySelector('.work-name').textContent.trim();
    frame.classList.add('project-film');
    const screen=document.createElement('div');
    screen.className='film-screen';
    frame.insertBefore(screen,poster);
    screen.append(poster);
    const controls=document.createElement('div');
    controls.className='film-controls';
    controls.innerHTML='<button class="film-play" type="button"></button><input class="film-seek" type="range" min="0" max="100" step="0.1" value="0" disabled><span class="film-time">0:00</span><button class="film-audio" type="button"></button><button class="film-full" type="button"></button>';
    frame.append(controls);
    const play=controls.querySelector('.film-play'), seek=controls.querySelector('input');
    const display=controls.querySelector('.film-time'), full=controls.querySelector('.film-full');
    const sound=controls.querySelector('.film-audio');
    const silent=Boolean(card.querySelector('.film-excerpt'));
    sound.hidden=silent;
    let muted=silent;
    function soundLabel() { label(sound,muted?'muted':'sound',muted?'소리 켜기':'음소거'); }
    soundLabel();
    sound.addEventListener('click',()=>{
      muted=!muted;
      if(video) video.muted=muted;
      if(ready && yt) muted?yt.mute():yt.unMute();
      soundLabel();
    });
    const message=document.createElement('span');
    message.className='film-message'; message.setAttribute('role','status'); message.hidden=true;
    screen.append(message);
    seek.setAttribute('aria-label',title+' 재생 위치');
    let video, yt, ready=false, playing=false, wanted=false, started=false, interval, deadline;
    function state(willPlay) {
      playing=willPlay;
      label(play, willPlay?'pause':'play',title+(willPlay?' 일시정지':' 재생'));
    }
    function update() {
      const duration=(video ? video.duration : yt?.getDuration?.()) || 0;
      const current=(video ? video.currentTime : yt?.getCurrentTime?.()) || 0;
      if (!(duration>0 && Number.isFinite(duration))) return;
      seek.disabled=false;
      seek.max=duration;
      seek.value=current;
      seek.style.setProperty('--played', ((100*current)/duration)+'%');
      seek.setAttribute('aria-valuetext', time(current)+' / '+time(duration));
      display.textContent=time(current)+' / '+time(duration);
    }
    function track(value) {
      clearTimeout(deadline); clearInterval(interval);
      state(value); update();
      if (value && yt) interval=setInterval(update,250);
    }
    function pause() {
      wanted=false;
      video?.pause();
      yt?.pauseVideo?.();
      track(false);
    }
    function failed() {
      pause(); clearTimeout(deadline);
      yt?.destroy?.(); yt=undefined;
      video?.remove(); video=undefined;
      screen.querySelectorAll('iframe,.film-mount').forEach(el=>el.remove());
      started=false; ready=false; seek.disabled=true;
      message.textContent='영상을 불러오지 못했습니다. 아래 원본 링크에서 볼 수 있습니다.';
      message.hidden=false;
    }
    function onPlaying() {
      if (!wanted || active!==pause) { pause(); return; }
      message.hidden=true; track(true);
    }
    function nativeMedia() {
      video=document.createElement('video');
      video.playsInline=true; video.muted=muted; video.preload='none'; video.poster=poster.currentSrc||poster.src;
      video.setAttribute('aria-label',title);
      video.src=card.dataset.movie;
      for (const name of ['timeupdate','durationchange','loadedmetadata','seeked']) video.addEventListener(name,update);
      video.addEventListener('playing',onPlaying);
      video.addEventListener('pause',()=>{if(video)track(false)});
      video.addEventListener('ended',pause);
      video.addEventListener('error',failed,{once:true});
      screen.insertBefore(video,message);
      ready=true;
    }
    async function youtubeMedia() {
      try {
        const YT=await loadYouTube();
        if (!started) return;
        const placeholder=document.createElement('div');
        placeholder.className='film-mount'; screen.insertBefore(placeholder,message);
        yt=new YT.Player(placeholder,{host:'https://www.youtube-nocookie.com',videoId:card.dataset.youtube,
          width:'100%',height:'100%',playerVars:{playsinline:1,controls:0,rel:0,origin:location.origin},
          events:{onReady: e=>{
            clearTimeout(deadline); ready=true;
            e.target.getIframe().title=title;
            if(muted)e.target.mute();
            if(wanted && active===pause) e.target.playVideo();
          }, onStateChange:e=>{
            if (e.data===YT.PlayerState.PLAYING) onPlaying();
            else if(e.data===YT.PlayerState.PAUSED || e.data===YT.PlayerState.ENDED) track(false);
          },onError:failed,onAutoplayBlocked:()=>{wanted=false;track(false);}}});
      } catch { failed(); }
    }
    function toggle() {
      if (playing || (!ready && wanted)) { pause(); return; }
      if (active!==pause) active?.();
      active=pause; wanted=true; message.hidden=true;
      if (!started) {
        started=true;
        if(card.dataset.movie) nativeMedia();
        else { state(true); deadline=setTimeout(failed,30000); youtubeMedia(); return; }
      }
      if(video) video.play().catch(err=>{if(err.name!=='AbortError') failed()});
      else if(ready) yt.playVideo();
    }
    function showFullState() {
      const expanded=document.fullscreenElement===frame || frame.classList.contains('film-expanded');
      label(full,expanded?'collapse':'full',expanded?'전체화면 닫기':'전체화면');
    }
    function pseudoFull() {
      frame.classList.toggle('film-expanded');
      document.documentElement.classList.toggle('film-open',frame.classList.contains('film-expanded'));
      showFullState();
    }
    full.addEventListener('click',async()=>{
      if(frame.classList.contains('film-expanded')) {pseudoFull();return;}
      if(document.fullscreenElement===frame) {await document.exitFullscreen();return;}
      if(frame.requestFullscreen && document.fullscreenEnabled) {
        try {await frame.requestFullscreen();return;} catch {}
      }
      if(video?.webkitSupportsFullscreen && video.readyState>=1) {video.webkitEnterFullscreen();return;}
      pseudoFull();
    });
    document.addEventListener('fullscreenchange',showFullState);
    document.addEventListener('keydown',e=>{if(e.key==='Escape' && frame.classList.contains('film-expanded')){pseudoFull();full.focus();}});
    seek.addEventListener('input',()=>{
      const t=Number(seek.value);
      if(video) video.currentTime=t;
      else yt?.seekTo?.(t,true);
      display.textContent=time(t)+' / '+time(Number(seek.max));
    });
    play.addEventListener('click',toggle);
    screen.addEventListener('click',e=>{if(!e.target.closest('iframe,.film-message'))toggle();});
    state(false); showFullState();
  }
  document.querySelectorAll('#work li[data-movie], #work li[data-youtube]').forEach(mount);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)active?.();});
})();
