
(function(){
  var box=document.getElementById('push-onboard'), ok=document.getElementById('push-onboard-btn'), later=document.getElementById('push-onboard-close');
  if(!box||!ok) return;
  function close(){ box.hidden=true; try{localStorage.setItem('pokecheck_push_onboard_v1','1');}catch(e){} }
  ok.addEventListener('click',function(){ close(); var b=document.getElementById('push-webpush-btn'); if(b) b.click(); });
  if(later) later.addEventListener('click',close);
  var seen=false; try{seen=localStorage.getItem('pokecheck_push_onboard_v1')==='1';}catch(e){}
  if(!seen && 'Notification' in window && Notification.permission==='default' && 'serviceWorker' in navigator && 'PushManager' in window){ setTimeout(function(){box.hidden=false;},1200); }
})();
