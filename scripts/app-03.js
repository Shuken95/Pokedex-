
(function(){var tabs=document.querySelectorAll('#style-tabs .mode-tab');
function mark(){var cur=document.documentElement.getAttribute('data-style');tabs.forEach(function(t){t.classList.toggle('is-active',t.getAttribute('data-style')===cur);});}
tabs.forEach(function(t){t.addEventListener('click',function(){var k=t.getAttribute('data-style');document.documentElement.setAttribute('data-style',k);try{localStorage.setItem('pokecheck_style_v1',k);}catch(e){}mark();});});
mark();})();
