
(function(){
  var btn=document.getElementById('diagnostics-btn'), out=document.getElementById('diagnostics-status');
  if(!btn||!out) return;
  function check(url,label){
    var ctl=new AbortController(), timer=setTimeout(function(){ctl.abort();},7000);
    return fetch(url,{cache:'no-store',signal:ctl.signal}).then(function(r){if(!r.ok) throw new Error();return label+': correcto';}).catch(function(){return label+': no disponible';}).then(function(x){clearTimeout(timer);return x;});
  }
  btn.addEventListener('click',function(){
    btn.disabled=true; out.hidden=false; out.className='diagnostics-status'; out.textContent='Comprobando…';
    var support=('serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window)?'Notificaciones del dispositivo: compatibles':'Notificaciones del dispositivo: no disponibles';
    function storageHealth(){
      try { var k='__pokecheck_diag__'; localStorage.setItem(k,'1'); localStorage.removeItem(k); return Promise.resolve('Almacenamiento local: disponible'); }
      catch(e){ return Promise.resolve('Almacenamiento local: no disponible'); }
    }
    function pushHealth(){
      if (!('serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window)) return Promise.resolve(support);
      return navigator.serviceWorker.getRegistration().then(function(reg){
        if (Notification.permission !== 'granted') return support + ' · permiso no concedido';
        return reg && reg.pushManager.getSubscription().then(function(sub){ return support + (sub ? ' · suscripción activa' : ' · sin suscripción'); });
      }).catch(function(){ return support + ' · estado no comprobable'; });
    }
    Promise.all([check('https://api.tcgdex.net/v2/en/cards?name=Pikachu*&category=Pokemon','Catálogo TCG'),check('https://pokeapi.co/api/v2/pokemon/pikachu','Datos Pokédex'),check('https://pokedex-avisos.danicrevi95.workers.dev/health','Worker de avisos'),storageHealth(),pushHealth()]).then(function(rows){
      out.textContent=rows.join(String.fromCharCode(10));
      out.classList.toggle('is-ok',rows.slice(0,3).every(function(x){return x.indexOf('correcto')!==-1;}) && rows[3].indexOf('disponible')!==-1);
      out.classList.toggle('is-error',rows.some(function(x){return x.indexOf('no disponible')!==-1;}));
      btn.disabled=false;
    });
  });
})();
