
/* v5-8-3 · filtros plegables, animación al capturar, brillo holo */
(function(){
  var btn=document.getElementById('dex-filters-toggle'), box=document.getElementById('dex-controls');
  if(btn&&box){
    btn.addEventListener('click',function(e){
      e.preventDefault();
      var open=box.classList.toggle('filters-open');
      btn.setAttribute('aria-expanded',open?'true':'false');
    });
    var mark=function(){
      var m=document.getElementById('missing-toggle'), so=document.getElementById('dex-sort-select');
      btn.classList.toggle('has-active',!!((m&&m.checked)||(so&&so.value!=='num')));
    };
    ['missing-toggle','dex-sort-select'].forEach(function(id){var el=document.getElementById(id); if(el) el.addEventListener('change',mark);});
    mark();
  }
  var tabs=document.getElementById('main-tabs');
  if(tabs){
    var sync=function(){ tabs.querySelectorAll('.mode-tab').forEach(function(t){ if(t.classList.contains('is-active')) t.setAttribute('aria-current','page'); else t.removeAttribute('aria-current'); }); };
    new MutationObserver(sync).observe(tabs,{attributes:true,subtree:true,attributeFilter:['class']}); sync();
  }
  if('MutationObserver' in window){
    new MutationObserver(function(list){
      list.forEach(function(m){
        var t=m.target;
        if(!t.classList||!t.classList.contains('poke-card')||!t.classList.contains('owned')) return;
        if(((m.oldValue||'').split(/\s+/)).indexOf('owned')!==-1) return;
        t.classList.add('just-owned');
        setTimeout(function(){ t.classList.remove('just-owned'); },700);
      });
    }).observe(document.body,{attributes:true,subtree:true,attributeFilter:['class'],attributeOldValue:true});
  }
  if(!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)){
    var sheen=function(wrap){
      var h=wrap.querySelector('.holo-sheen');
      if(!h){ h=document.createElement('div'); h.className='holo-sheen'; wrap.appendChild(h); }
      return h;
    };
    var activeWrap=null;
    var move=function(e){
      var t=e.target;
      var wrap=(t&&t.closest&&t.closest('.tcg-lightbox-img-wrap'))||activeWrap;
      if(!wrap) return;
      var lb=document.getElementById('tcg-lightbox');
      if(!lb||lb.hidden) return;
      var img=wrap.querySelector('img');
      if(!img) return;
      var pt=e.touches?e.touches[0]:e;
      if(!pt||pt.clientX==null) return;
      var r=img.getBoundingClientRect();
      if(!r.width||!r.height) return;
      var mx=((pt.clientX-r.left)/r.width)*100;
      var my=((pt.clientY-r.top)/r.height)*100;
      mx=Math.max(0,Math.min(100,mx));
      my=Math.max(0,Math.min(100,my));
      var h=sheen(wrap);
      h.style.left=(r.left-wrap.getBoundingClientRect().left)+'px';
      h.style.top=(r.top-wrap.getBoundingClientRect().top)+'px';
      h.style.width=r.width+'px';
      h.style.height=r.height+'px';
      h.style.setProperty('--mx',mx+'%');
      h.style.setProperty('--my',my+'%');
      h.classList.add('on');
      // Inclinación suave según el dedo/ratón
      var ry=((mx-50)/50)*12;
      var rx=((50-my)/50)*10;
      wrap.classList.add('is-holo-drag');
      wrap.style.setProperty('--rx',rx.toFixed(2)+'deg');
      wrap.style.setProperty('--ry',ry.toFixed(2)+'deg');
      wrap.style.setProperty('--sc','1.03');
      img.style.transform='rotateX('+rx.toFixed(2)+'deg) rotateY('+ry.toFixed(2)+'deg) scale(1.03)';
      activeWrap=wrap;
    };
    var off=function(){
      var h=document.querySelector('.tcg-lightbox .holo-sheen');
      if(h) h.classList.remove('on');
      if(activeWrap){
        activeWrap.classList.remove('is-holo-drag');
        var img=activeWrap.querySelector('img');
        if(img) img.style.transform='';
        activeWrap.style.removeProperty('--rx');
        activeWrap.style.removeProperty('--ry');
        activeWrap.style.removeProperty('--sc');
        activeWrap=null;
      }
    };
    document.addEventListener('pointerdown',function(e){
      var wrap=e.target&&e.target.closest&&e.target.closest('.tcg-lightbox-img-wrap');
      if(wrap){ activeWrap=wrap; move(e); }
    },true);
    document.addEventListener('pointermove',move,true);
    ['pointerup','pointercancel','pointerleave'].forEach(function(n){
      document.addEventListener(n,off,true);
    });
  }
})();
