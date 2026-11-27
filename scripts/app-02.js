
(function(){
  "use strict";

  var CACHE_KEY = 'pokecheck_cache_v1';
  var POKE_TYPES_CACHE_KEY = 'pokecheck_pokemon_types_v1';
  var OWNED_KEY = 'pokecheck_owned_v1';
  var TCG_OWNED_KEY = 'pokecheck_tcg_owned_v1';
  var TCG_OWNED_META_KEY = 'pokecheck_tcg_owned_meta_v1';
  var TCG_SAVED_KEY = 'pokecheck_tcg_saved_v1';
  var TCG_SAVED_META_KEY = 'pokecheck_tcg_saved_meta_v1';
  var TCG_CUSTOM_KEY = 'pokecheck_tcg_custom_v1';
  var TCG_LANG_KEY = 'pokecheck_tcg_lang_v1';
  var TCG_FILTERS_KEY = 'pokecheck_tcg_filters_v1';
  var THEME_KEY = 'pokecheck_theme_v1';
  var TCG_IMAGE_OVERRIDE_KEY = 'pokecheck_tcg_image_override_v1';
  var SWIPE_HINT_KEY = 'pokecheck_swipe_hint_seen_v1';
  var TABTIPS_KEY = 'pokecheck_tabtips_seen_v1';
  var AI_WORKER_ENABLED_KEY = 'pokecheck_ai_worker_enabled_v1';
  var PRICE_ALERTS_KEY = 'pokecheck_price_alerts_v1';
  var TCG_HUCHA_CACHE_KEY = 'pokecheck_tcg_hucha_cache_v1';
  var TCG_HUCHA_HISTORY_KEY = 'pokecheck_tcg_hucha_history_v1';
  var TCG_QUANTITIES_KEY = 'pokecheck_tcg_quantities_v1';
  var TCG_MISSING_COST_KEY = 'pokecheck_tcg_missing_cost_v1';
  var NOTIFY_DROPS_KEY = 'pokecheck_notify_drops_v1';
  var TCG_PRICE_PAID_KEY = 'pokecheck_tcg_price_paid_v1';
  var TCG_PRICE_CHANGES_KEY = 'pokecheck_tcg_price_changes_v1';

  var owned = new Set();
  try {
    var storedOwned = JSON.parse(localStorage.getItem(OWNED_KEY) || '[]');
    owned = new Set(storedOwned);
  } catch (e) { owned = new Set(); }

  var tcgOwned = new Set();
  try {
    var storedTcgOwned = JSON.parse(localStorage.getItem(TCG_OWNED_KEY) || '[]');
    tcgOwned = new Set(storedTcgOwned);
  } catch (e) { tcgOwned = new Set(); }

  // Mapa cardId -> slug del Pokémon (para poder clasificar "Tus colecciones" por Pokémon)
  var tcgOwnedMeta = {};
  try {
    tcgOwnedMeta = JSON.parse(localStorage.getItem(TCG_OWNED_META_KEY) || '{}');
    if (!tcgOwnedMeta || typeof tcgOwnedMeta !== 'object') tcgOwnedMeta = {};
  } catch (e) { tcgOwnedMeta = {}; }

  var tcgSaved = new Set();
  try {
    var storedTcgSaved = JSON.parse(localStorage.getItem(TCG_SAVED_KEY) || '[]');
    tcgSaved = new Set(storedTcgSaved);
  } catch (e) { tcgSaved = new Set(); }

  // Mapa cardId -> datos de la carta (imagen, set, etc.) para poder pintar la
  // sección "Guardadas" sin tener que volver a buscarla en la API.
  var tcgSavedMeta = {};
  try {
    tcgSavedMeta = JSON.parse(localStorage.getItem(TCG_SAVED_META_KEY) || '{}');
    if (!tcgSavedMeta || typeof tcgSavedMeta !== 'object') tcgSavedMeta = {};
  } catch (e) { tcgSavedMeta = {}; }

  // Cartas añadidas a mano desde un enlace de Cardmarket (no vienen de TCGdex).
  // Mapa id "custom-..." -> { slug, displayName, setName, number, lang, image, cardmarketUrl, addedAt }
  var tcgCustom = {};
  try {
    tcgCustom = JSON.parse(localStorage.getItem(TCG_CUSTOM_KEY) || '{}');
    if (!tcgCustom || typeof tcgCustom !== 'object') tcgCustom = {};
  } catch (e) { tcgCustom = {}; }

  // Caché persistida de precio de tendencia por carta poseída (id -> { price, at }), para no
  // tener que volver a consultar Cardmarket en cada apertura de las estadísticas. "price" puede
  // ser null si se consultó y no hay dato; "at" se usa para no refrescar más de una vez al día.
  var huchaPriceCache = {};
  try {
    huchaPriceCache = JSON.parse(localStorage.getItem(TCG_HUCHA_CACHE_KEY) || '{}');
    if (!huchaPriceCache || typeof huchaPriceCache !== 'object') huchaPriceCache = {};
  } catch (e) { huchaPriceCache = {}; }

  // Histórico del valor total de la colección, un punto por día como mucho, para la gráfica.
  var huchaHistory = [];
  try {
    huchaHistory = JSON.parse(localStorage.getItem(TCG_HUCHA_HISTORY_KEY) || '[]');
    if (!Array.isArray(huchaHistory)) huchaHistory = [];
  } catch (e) { huchaHistory = []; }
  var huchaRefreshing = false;

  // Copias por carta (id -> número entero > 1; si no aparece aquí se asume 1) y precio medio
  // pagado por copia (id -> número en euros). Ambas son independientes de tcgOwned/tcgOwnedMeta
  // para no tocar la lógica de posesión ya existente: solo se leen para calcular totales.
  var tcgQuantities = {};
  try {
    tcgQuantities = JSON.parse(localStorage.getItem(TCG_QUANTITIES_KEY) || '{}');
    if (!tcgQuantities || typeof tcgQuantities !== 'object') tcgQuantities = {};
  } catch (e) { tcgQuantities = {}; }

  var tcgPricePaid = {};
  try {
    tcgPricePaid = JSON.parse(localStorage.getItem(TCG_PRICE_PAID_KEY) || '{}');
    if (!tcgPricePaid || typeof tcgPricePaid !== 'object') tcgPricePaid = {};
  } catch (e) { tcgPricePaid = {}; }

  // <copies-model>
  // Modelo de copias (paso 1 de la tanda "coleccionismo"): id de carta -> lista de líneas
  // { q, cond, fin, lang, grade, paid, trade }. Cada línea agrupa copias idénticas (q = cantidad).
  // De momento no hay interfaz para tener más de una línea por carta: mientras haya una sola,
  // las claves antiguas (tcgQuantities / tcgPricePaid) siguen mandando y la línea las refleja;
  // cuando haya varias, la lista manda y las claves antiguas se derivan de ella (cantidad total
  // y precio medio ponderado), así hucha, CSV y estadísticas siguen funcionando sin cambios.
  var TCG_COPIES_KEY = 'pokecheck_tcg_copies_v1';
  var TCG_PREMIG_KEY = 'pokecheck_tcg_premigration_v1';
  var TCG_COPY_CONDS = ['MT', 'NM', 'EX', 'GD', 'LP', 'PL', 'PO'];
  var tcgCopies = {};
  var tcgCopiesFresh = true;
  var tcgCopiesBusy = false;

  function tcgSanitizeCopyLine(l) {
    if (!l || typeof l !== 'object') return null;
    var q = Math.floor(Number(l.q));
    if (!isFinite(q) || q < 1) return null;
    var g = null;
    if (l.grade && typeof l.grade === 'object' && typeof l.grade.co === 'string' && l.grade.co) {
      var n = Number(l.grade.n);
      g = { co: l.grade.co.slice(0, 12), n: isFinite(n) ? n : null };
    }
    return {
      q: q,
      cond: TCG_COPY_CONDS.indexOf(l.cond) !== -1 ? l.cond : null,
      fin: (typeof l.fin === 'string' && l.fin) ? l.fin.slice(0, 20) : null,
      lang: (typeof l.lang === 'string' && l.lang) ? l.lang.slice(0, 8) : null,
      grade: g,
      paid: (typeof l.paid === 'number' && isFinite(l.paid) && l.paid >= 0) ? l.paid : null,
      trade: l.trade === true
    };
  }
  function tcgSanitizeCopies(obj) {
    var out = {};
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return out;
    Object.keys(obj).forEach(function(id) {
      if (!Array.isArray(obj[id])) return;
      var lines = obj[id].map(tcgSanitizeCopyLine).filter(Boolean);
      if (lines.length) out[id] = lines;
    });
    return out;
  }
  function saveTcgCopies() {
    try { localStorage.setItem(TCG_COPIES_KEY, JSON.stringify(tcgCopies)); } catch (e) {}
  }

  // Cantidad total y precio medio ponderado (solo líneas con precio) -> claves antiguas.
  function tcgCopiesDeriveLegacy(id) {
    var res = { qty: false, paid: false };
    var lines = tcgCopies[id];
    if (!lines || !lines.length) return res;
    var tq = 0, pq = 0, ps = 0;
    lines.forEach(function(l) {
      tq += l.q;
      if (l.paid !== null) { pq += l.q; ps += l.paid * l.q; }
    });
    if (tq > 1) { if (tcgQuantities[id] !== tq) { tcgQuantities[id] = tq; res.qty = true; } }
    else if (tcgQuantities[id] !== undefined) { delete tcgQuantities[id]; res.qty = true; }
    if (pq > 0) {
      var avg = ps / pq;
      if (tcgPricePaid[id] !== avg) { tcgPricePaid[id] = avg; res.paid = true; }
    } else if (tcgPricePaid[id] !== undefined) { delete tcgPricePaid[id]; res.paid = true; }
    return res;
  }
  // La interfaz edita las líneas y llama aquí: se derivan las claves antiguas y se guarda todo.
  function tcgCopiesCommit(id) {
    tcgCopiesDeriveLegacy(id);
    saveTcgCopies();
    saveTcgQuantities();
    saveTcgPricePaid();
  }
  function tcgCopiesSnapshot(id) {
    return tcgCopies[id] ? JSON.parse(JSON.stringify(tcgCopies[id])) : null;
  }
  function tcgCopiesRestore(id, snap) {
    if (snap) tcgCopies[id] = snap;
  }

  function tcgCopiesReconcile() {
    if (tcgCopiesBusy || !tcgCopies || !tcgOwned) return;
    tcgCopiesBusy = true;
    try {
      var changed = false, qtyChanged = false, paidChanged = false;
      Object.keys(tcgCopies).forEach(function(id) {
        if (!tcgOwned.has(id)) { delete tcgCopies[id]; changed = true; }
      });
      tcgOwned.forEach(function(id) {
        var lines = tcgCopies[id];
        var qty = tcgQuantityOf(id);
        var paid = (typeof tcgPricePaid[id] === 'number') ? tcgPricePaid[id] : null;
        if (!lines || !lines.length) {
          var lang = (tcgOwnedMeta[id] && tcgOwnedMeta[id].lang) || null;
          tcgCopies[id] = [{ q: qty, cond: null, fin: null, lang: lang, grade: null, paid: paid, trade: false }];
          changed = true;
        } else if (lines.length === 1) {
          if (lines[0].q !== qty || lines[0].paid !== paid) {
            lines[0].q = qty;
            lines[0].paid = paid;
            changed = true;
          }
        } else {
          var r = tcgCopiesDeriveLegacy(id);
          if (r.qty) qtyChanged = true;
          if (r.paid) paidChanged = true;
        }
      });
      if (changed) saveTcgCopies();
      if (qtyChanged) saveTcgQuantities();
      if (paidChanged) saveTcgPricePaid();
    } finally {
      tcgCopiesBusy = false;
    }
  }

  try {
    var rawCopies = localStorage.getItem(TCG_COPIES_KEY);
    if (rawCopies !== null) { tcgCopies = tcgSanitizeCopies(JSON.parse(rawCopies)); tcgCopiesFresh = false; }
  } catch (e) { tcgCopies = {}; tcgCopiesFresh = true; }
  // Primera migración: foto única de las claves antiguas por si algo saliera mal.
  if (tcgCopiesFresh && tcgOwned.size > 0) {
    try {
      if (localStorage.getItem(TCG_PREMIG_KEY) === null) {
        localStorage.setItem(TCG_PREMIG_KEY, JSON.stringify({
          at: new Date().toISOString(),
          tcgOwned: Array.from(tcgOwned),
          tcgOwnedMeta: tcgOwnedMeta,
          tcgQuantities: tcgQuantities,
          tcgPricePaid: tcgPricePaid
        }));
      }
    } catch (e) {}
  }
  tcgCopiesReconcile();
  // </copies-model>

  // Precio de referencia (una sola edición, no necesariamente la más barata) por especie
  // que falta en la Pokédex, para el botón "Estimar coste" del panel de faltantes.
  var tcgMissingCostCache = {};
  try {
    tcgMissingCostCache = JSON.parse(localStorage.getItem(TCG_MISSING_COST_KEY) || '{}');
    if (!tcgMissingCostCache || typeof tcgMissingCostCache !== 'object') tcgMissingCostCache = {};
  } catch (e) { tcgMissingCostCache = {}; }

  // URL de imagen puesta a mano para cartas del catálogo a las que a TCGdex todavía le falta
  // el escaneo (id de carta real -> URL). No tiene nada que ver con tcgCustom (cartas
  // enteramente añadidas a mano): estas SÍ existen en el catálogo, solo les falta la imagen.
  var tcgImageOverrides = {};
  // Cartas cuya imagen automática era incorrecta: no se vuelve a poner sola.
  var TCG_IMAGE_BLOCK_KEY = 'pokecheck_tcg_image_block_v1';
  var tcgImageBlocked = {};
  try { tcgImageBlocked = JSON.parse(localStorage.getItem(TCG_IMAGE_BLOCK_KEY) || '{}') || {}; } catch (e) { tcgImageBlocked = {}; }
  function saveTcgImageBlocked() { try { localStorage.setItem(TCG_IMAGE_BLOCK_KEY, JSON.stringify(tcgImageBlocked)); } catch (e) {} }
  var TCG_CM_URL_KEY = 'pokecheck_tcg_cm_url_v1';
  var tcgCardmarketUrls = {};
  try { tcgCardmarketUrls = JSON.parse(localStorage.getItem(TCG_CM_URL_KEY) || '{}') || {}; } catch (e) { tcgCardmarketUrls = {}; }
  function saveTcgCardmarketUrls() { try { localStorage.setItem(TCG_CM_URL_KEY, JSON.stringify(tcgCardmarketUrls)); } catch (e) {} }
  var TCG_EXTERNAL_IMAGE_CACHE_KEY = 'pokecheck_tcg_external_images_v1';
  var tcgExternalImageCache = {};
  try { tcgExternalImageCache = JSON.parse(localStorage.getItem(TCG_EXTERNAL_IMAGE_CACHE_KEY) || '{}') || {}; } catch (e) { tcgExternalImageCache = {}; }
  function saveTcgExternalImageCache() { try { localStorage.setItem(TCG_EXTERNAL_IMAGE_CACHE_KEY, JSON.stringify(tcgExternalImageCache)); } catch (e) {} }
  var TCG_JP_TO_INT_SET = { 'SV2a':'sv3pt5', 'SV1S':'sv1', 'SV1V':'sv1', 'SV3':'sv3', 'SV4K':'sv4', 'SV4M':'sv4', 'SV5K':'sv5', 'SV5M':'sv5', 'SV6':'sv6', 'SV6a':'sv6', 'SV7':'sv7', 'SV8':'sv8', 'SV8a':'sv8', 'SV9':'sv9', 'SV9a':'sv9', 'SM11a':'sm11', 'SM11b':'sm12', 'SM12a':'sm12', 'S8a':'swsh4.5', 'S8b':'swsh4.5', 'S12a':'swsh12.5' };

  // Adivina la serie TCGdex a partir del id de set (evita esperar a /sets cuando se puede).
  function tcgGuessSerieId(setId) {
    if (!setId) return null;
    var s = String(setId);
    if (/^SM/i.test(s)) return 'SM';
    if (/^SV/i.test(s)) return 'SV';
    if (/^S\d/i.test(s)) return 'S';
    if (/^M\d/i.test(s)) return 'M';
    if (/^PMCG/i.test(s)) return 'PMCG';
    if (/^neo/i.test(s)) return 'neo';
    if (/^E\d/i.test(s)) return 'e';
    if (/^base/i.test(s)) return 'base';
    if (/^gym/i.test(s)) return 'gym';
    if (/^swsh/i.test(s)) return 'swsh';
    if (/^xy/i.test(s)) return 'xy';
    if (/^bw/i.test(s)) return 'bw';
    return null;
  }

  function externalTcgImageCandidates(card) {
    var setId = (typeof tcgCardSetId === 'function' ? tcgCardSetId(card) : null) || (card.id && card.id.indexOf('-') !== -1 ? card.id.slice(0, card.id.indexOf('-')) : '');
    var number = String(card.localId || '').replace(/[^0-9A-Za-z-]/g, '');
    if (/^\d+$/.test(number)) number = String(parseInt(number, 10));
    var mapped = TCG_JP_TO_INT_SET[setId];
    if (!mapped || !number) return [];
    return ['https://images.pokemontcg.io/' + mapped + '/' + number + '.png', 'https://images.pokemontcg.io/' + mapped + '/' + number + '_hires.png'];
  }

  // Resolución agresiva de imagen JP/otros: CDN al momento (sin esperar worker ni 5 idiomas).
  function tryExternalTcgImage(card, img, done) {
    if (!card || !img) { done(); return; }
    var cached = tcgExternalImageCache[card.id] || tcgImageOverrides[card.id];
    if (cached && lang !== 'ja') { img.src = cached; return; }

    var candidates = [], seen = {}, finished = false, metaDone = false, probing = false;
    function add(url) { if (url && !seen[url]) { seen[url] = true; candidates.push(url); } }

    var lang = card._matchLang || (typeof tcgLang === 'string' && tcgLang !== 'all' ? tcgLang : 'ja') || 'ja';
    var setId = (card.set && card.set.id) || (card.id && card.id.indexOf('-') !== -1 ? card.id.slice(0, card.id.indexOf('-')) : '');
    var num = String(card.localId || (card.id && card.id.indexOf('-') !== -1 ? card.id.slice(card.id.indexOf('-') + 1) : '') || '').replace(/[^0-9A-Za-z-]/g, '');
    var n = parseInt(num, 10);
    var nums = [];
    if (num) nums.push(num);
    if (!isNaN(n)) {
      var bare = String(n);
      if (nums.indexOf(bare) === -1) nums.push(bare);
      var pad = ('000' + n).slice(-3);
      if (nums.indexOf(pad) === -1) nums.push(pad);
    }

    function pushCdn(serieId, setSid) {
      if (!serieId || !setSid) return;
      var langsTry = [lang];
      if (lang !== 'ja') langsTry.push('ja');
      langsTry.forEach(function(L) {
        nums.forEach(function(x) {
          add('https://assets.tcgdex.net/' + L + '/' + serieId + '/' + setSid + '/' + x + '/low.webp');
          add('https://assets.tcgdex.net/' + L + '/' + serieId + '/' + setSid + '/' + x + '/high.webp');
          add('https://assets.tcgdex.net/' + L + '/' + serieId + '/' + setSid + '/' + x + '/low.png');
        });
      });
    }

    function applyUrl(url) {
      finished = true;
      tcgExternalImageCache[card.id] = url;
      tcgImageOverrides[card.id] = url;
      try { saveTcgExternalImageCache(); saveTcgImageOverrides(); } catch (e) {}
      if (!img) return;
      if (!img.parentNode) {
        var wrap = document.querySelector('.tcg-card[data-card-id="' + String(card.id).replace(/"/g, '') + '"] .tcg-card-img-wrap');
        if (wrap) {
          var ph = wrap.querySelector('.tcg-card-no-image-label');
          if (ph) ph.remove();
          var cardEl = wrap.closest('.tcg-card');
          if (cardEl) { cardEl.classList.remove('tcg-card-no-image'); cardEl.dataset.hasImage = 'true'; }
          wrap.insertBefore(img, wrap.firstChild);
        }
      }
      img.src = url;
    }

    var probeIndex = 0;
    function probe() {
      if (finished) return;
      if (probeIndex >= candidates.length) {
        probing = false;
        if (metaDone) done();
        return;
      }
      var url = candidates[probeIndex++];
      var test = new Image();
      var timer = setTimeout(function() { if (!finished) probe(); }, 2800);
      test.onload = function() { if (!finished) { clearTimeout(timer); applyUrl(url); } };
      test.onerror = function() { clearTimeout(timer); probe(); };
      try { test.referrerPolicy = 'no-referrer'; } catch (e) {}
      test.src = url;
    }
    function startProbe() {
      if (finished) return;
      if (probing) return; // ya en curso; al acabar retomará si hay más candidatos
      probing = true;
      probe();
    }
    function resumeProbeIfNeeded() {
      if (finished) return;
      if (probing) return;
      if (probeIndex < candidates.length) {
        probing = true;
        probe();
      } else if (metaDone) {
        done();
      }
    }

    pushCdn(tcgGuessSerieId(setId), setId);
    externalTcgImageCandidates(card).forEach(add);

    var detailP = (typeof fetchTcgCardDetail === 'function')
      ? fetchTcgCardDetail(card.id, lang).catch(function() { return null; })
      : Promise.resolve(null);
    var setP = setId && typeof tcgFetchJson === 'function'
      ? tcgFetchJson('https://api.tcgdex.net/v2/' + encodeURIComponent(lang) + '/sets/' + encodeURIComponent(setId))
          .catch(function() { return tcgFetchJson('https://api.tcgdex.net/v2/ja/sets/' + encodeURIComponent(setId)); })
          .catch(function() { return tcgFetchJson('https://api.tcgdex.net/v2/en/sets/' + encodeURIComponent(setId)); })
          .catch(function() { return null; })
      : Promise.resolve(null);
    var workerP = fetch('https://pokedex-avisos.danicrevi95.workers.dev/ptcg-images?name=' + encodeURIComponent(card._searchName || card.name || ''))
      .then(function(res) { return res.ok ? res.json() : null; })
      .catch(function() { return null; });


    Promise.all([detailP, setP, workerP]).then(function(results) {
      var detail = results[0], set = results[1], data = results[2];
      if (detail && detail.image) {
        var exact = tcgCardImageUrl(detail.image, 'low');
        if (exact) candidates.unshift(exact);
      }
      if (detail && detail.variants_detailed) {
        detail.variants_detailed.forEach(function(v) {
          var id = v && v.thirdParty && v.thirdParty.tcgplayer;
          if (id) add('https://product-images.tcgplayer.com/fit-in/437x437/' + id + '.jpg');
        });
      }
      var serie = (set && set.serie && set.serie.id)
        || (detail && detail.set && detail.set.serie && detail.set.serie.id)
        || tcgGuessSerieId(setId);
      var sid = (set && set.id) || (detail && detail.set && detail.set.id) || setId;
      pushCdn(serie, sid);
      if (data && data.cards) {
        var wanted = String(num).replace(/^0+/, '') || num;
        data.cards.forEach(function(x) {
          var xn = String(x.number || '').replace(/^0+/, '') || String(x.number || '');
          var sourceName = String(x.name || '').trim();
          var expectedName = String(card._searchName || card.name || '').trim();
          var nameOk = !sourceName || !expectedName || (typeof tcgNameMatches === 'function' && tcgNameMatches(sourceName, expectedName));
          if (xn === wanted && nameOk && x.image) add(x.image);
        });
      }
      metaDone = true;
      startProbe();
    }).catch(function() {
      metaDone = true;
      resumeProbeIfNeeded();
    });
  }

  try {
    tcgImageOverrides = JSON.parse(localStorage.getItem(TCG_IMAGE_OVERRIDE_KEY) || '{}');
    if (!tcgImageOverrides || typeof tcgImageOverrides !== 'object') tcgImageOverrides = {};
  } catch (e) { tcgImageOverrides = {}; }

  // La IA usa Groq a través del Worker; la clave permanece en el servidor.
  var aiWorkerEnabled = true;

  // Aviso de bajada de precio: IMPORTANTE, no es push real en segundo plano (esta app no
  // tiene backend). Solo comprueba precios cuando se abre la app o las Estadísticas, y si
  // hay permiso de notificaciones, avisa con un aviso local. Con la app cerrada no llega nada.
  var priceAlertsEnabled = false;
  try { priceAlertsEnabled = localStorage.getItem(PRICE_ALERTS_KEY) === 'on'; } catch (e) { priceAlertsEnabled = false; }

  var notifyDropsEnabled = false;
  try { notifyDropsEnabled = localStorage.getItem(NOTIFY_DROPS_KEY) === '1'; } catch (e) { notifyDropsEnabled = false; }

  var gensContainer = document.getElementById('generations');
  var loadingEl = document.getElementById('loading');
  var swipeHintEl = document.getElementById('swipe-hint');
  var errorEl = document.getElementById('error');
  var noResultsEl = document.getElementById('no-results');
  var searchInput = document.getElementById('search');
  var missingToggle = document.getElementById('missing-toggle');
  var retryBtn = document.getElementById('retry-btn');
  var overallCountEl = document.getElementById('overall-count');
  var overallFillEl = document.getElementById('overall-fill');
  var shelfViewEl = document.getElementById('shelf-view');
  var detailViewEl = document.getElementById('detail-view');
  var binderGridEl = document.getElementById('binder-grid');
  var backBtn = document.getElementById('back-btn');

  var tabDexBtn = document.getElementById('tab-dex');
  var tabHomeBtn = document.getElementById('tab-home');
  var homeViewEl = document.getElementById('home-view');
  var tabTcgBtn = document.getElementById('tab-tcg');
  var dexControlsEl = document.getElementById('dex-controls');
  var tcgControlsEl = document.getElementById('tcg-controls');
  var dexViewEl = document.getElementById('dex-view');
  var tcgViewEl = document.getElementById('tcg-view');
  var tcgSearchInput = document.getElementById('tcg-search');
  var tcgLangBtn = document.getElementById('tcg-lang-btn');
  var tcgLangFlagEl = document.getElementById('tcg-lang-flag');
  var tcgLangNameEl = document.getElementById('tcg-lang-name');
  var tcgLangPopup = document.getElementById('tcg-lang-popup');
  var tcgLangBackdrop = document.getElementById('tcg-lang-backdrop');
  var tcgLangClose = document.getElementById('tcg-lang-close');
  var tcgLangList = document.getElementById('tcg-lang-list');
  var tcgFiltersBtn = document.getElementById('tcg-filters-btn');
  var tcgFiltersBadge = document.getElementById('tcg-filters-badge');
  var tcgFiltersPopup = document.getElementById('tcg-filters-popup');
  var tcgFiltersBackdrop = document.getElementById('tcg-filters-backdrop');
  var tcgFiltersClose = document.getElementById('tcg-filters-close');
  var tcgSortGroup = document.getElementById('tcg-sort-group');
  var tcgImageGroup = document.getElementById('tcg-image-group');
  var tcgMissingToggle = document.getElementById('tcg-missing-toggle');
  var tcgNoPriceToggle = document.getElementById('tcg-no-price-toggle');
  var tcgMissingDexEl = document.getElementById('tcg-missing-dex');
  var tcgMissingDexToggleBtn = document.getElementById('tcg-missing-dex-toggle');
  var tcgMissingDexBadgeEl = document.getElementById('tcg-missing-dex-badge');
  var tcgMissingDexGridEl = document.getElementById('tcg-missing-dex-grid');
  var tcgFiltersReset = document.getElementById('tcg-filters-reset');
  var tcgAddBtn = document.getElementById('tcg-add-btn');
  var tcgAddPopup = document.getElementById('tcg-add-popup');
  var tcgAddBackdrop = document.getElementById('tcg-add-backdrop');
  var tcgAddClose = document.getElementById('tcg-add-close');
  var tcgAddTitleEl = document.getElementById('tcg-add-title');
  var tcgAddStepLink = document.getElementById('tcg-add-step-link');
  var tcgAddStepForm = document.getElementById('tcg-add-step-form');
  var tcgAddUrlInput = document.getElementById('tcg-add-url');
  var tcgAddLinkStatus = document.getElementById('tcg-add-link-status');
  var tcgAddAnalyzeBtn = document.getElementById('tcg-add-analyze-btn');
  var tcgAddManualLink = document.getElementById('tcg-add-manual-link');
  var tcgAddScanBtn = document.getElementById('tcg-add-scan-btn');
  var tcgScanFileInput = document.getElementById('tcg-scan-file-input');
  var tcgAddStepMatch = document.getElementById('tcg-add-step-match');
  var tcgAddMatchStatus = document.getElementById('tcg-add-match-status');
  var tcgAddMatchList = document.getElementById('tcg-add-match-list');
  var tcgAddMatchManualLink = document.getElementById('tcg-add-match-manual-link');
  var tcgAddFormStatus = document.getElementById('tcg-add-form-status');
  var tcgScanPreview = document.getElementById('tcg-scan-preview');
  var tcgScanPreviewImg = document.getElementById('tcg-scan-preview-img');
  var tcgAddPreview = document.getElementById('tcg-add-preview');
  var tcgAddPreviewImg = document.getElementById('tcg-add-preview-img');
  var tcgAddPreviewText = document.getElementById('tcg-add-preview-text');
  var tcgAddNameInput = document.getElementById('tcg-add-name');
  var tcgAddNameSuggestionsEl = document.getElementById('tcg-add-name-suggestions');
  var tcgAddContextNote = document.getElementById('tcg-add-context-note');
  var tcgAddSetInput = document.getElementById('tcg-add-set');
  var tcgAddNumberInput = document.getElementById('tcg-add-number');
  var tcgAddLangSelect = document.getElementById('tcg-add-lang');
  var tcgAddImageInput = document.getElementById('tcg-add-image');
  var tcgAddSubmitBtn = document.getElementById('tcg-add-submit-btn');
  var searchSuggestionsEl = document.getElementById('search-suggestions');
  var tcgSearchSuggestionsEl = document.getElementById('tcg-search-suggestions');
  var backupBtn = document.getElementById('backup-btn');
  var backupPopup = document.getElementById('backup-popup');
  var backupBackdrop = document.getElementById('backup-backdrop');
  var backupClose = document.getElementById('backup-close');
  var backupExportBtn = document.getElementById('backup-export-btn');
  var backupImportBtn = document.getElementById('backup-import-btn');
  var backupFileInput = document.getElementById('backup-file-input');
  var backupStatusEl = document.getElementById('backup-status');
  var collectionSyncTokenEl = document.getElementById('collection-sync-token');
  var collectionSyncCreateBtn = document.getElementById('collection-sync-create');
  var collectionSyncCopyBtn = document.getElementById('collection-sync-copy');
  var collectionSyncDownloadBtn = document.getElementById('collection-sync-download');
  var collectionSyncUploadBtn = document.getElementById('collection-sync-upload');
  var collectionSyncDeleteBtn = document.getElementById('collection-sync-delete');
  var collectionSyncStatusEl = document.getElementById('collection-sync-status');
  var csvExportBtn = document.getElementById('csv-export-btn');
  var statsBtn = null;
  var statsPopup = document.getElementById('stats-popup');
  var statsBackdrop = document.getElementById('stats-backdrop');
  var statsClose = document.getElementById('stats-close');
  var statsDexPctEl = document.getElementById('stats-dex-pct');
  var statsDexFracEl = document.getElementById('stats-dex-frac');
  var statsTcgCountEl = document.getElementById('stats-tcg-count');
  var statsBestGenEl = document.getElementById('stats-best-gen');
  var statsSetsListEl = document.getElementById('stats-sets-list');
  var huchaValueEl = document.getElementById('hucha-value');
  var huchaSubEl = document.getElementById('hucha-sub');
  var huchaGainEl = document.getElementById('hucha-gain');
  var huchaRefreshBtn = document.getElementById('hucha-refresh-btn');
  var huchaSparklineEl = document.getElementById('hucha-sparkline');
  var huchaMoversEl = document.getElementById('hucha-movers');
  var undoToastEl = document.getElementById('undo-toast');
  var undoToastMessageEl = document.getElementById('undo-toast-message');
  var undoToastBtn = document.getElementById('undo-toast-btn');
  var cardmarketBtn = null;
  var cardmarketPopup = document.getElementById('cardmarket-popup');
  var cardmarketBackdrop = document.getElementById('cardmarket-backdrop');
  var cardmarketClose = document.getElementById('cardmarket-close');
  var cardmarketListEl = document.getElementById('cardmarket-list');
  var tcgSavedEl = document.getElementById('tcg-saved');
  var tcgSavedToggleBtn = document.getElementById('tcg-saved-toggle');
  var tcgSavedBadgeEl = document.getElementById('tcg-saved-badge');
  var savedGridEl = document.getElementById('saved-grid');
  var savedEmptyEl = document.getElementById('saved-empty');
  var customSectionsContainer = document.getElementById('tcg-custom-sections');
  var customSectionCreateBtn = document.getElementById('tcg-custom-section-create-btn');
  var customSectionPopup = document.getElementById('custom-section-popup');
  var customSectionBackdrop = document.getElementById('custom-section-backdrop');
  var customSectionCloseBtn = document.getElementById('custom-section-close');
  var customSectionLabelInput = document.getElementById('custom-section-label');
  var customSectionModeNamesBtn = document.getElementById('custom-section-mode-names');
  var customSectionModeSetBtn = document.getElementById('custom-section-mode-set');
  var customSectionNamesStep = document.getElementById('custom-section-names-step');
  var customSectionSetStep = document.getElementById('custom-section-set-step');
  var customSectionNamesInput = document.getElementById('custom-section-names');
  var customSectionSetSearchInput = document.getElementById('custom-section-set-search');
  var customSectionSetSearchBtn = document.getElementById('custom-section-set-search-btn');
  var customSectionSetStatusEl = document.getElementById('custom-section-set-status');
  var customSectionSetListEl = document.getElementById('custom-section-set-list');
  var customSectionModeArtistBtn = document.getElementById('custom-section-mode-artist');
  var customSectionArtistStep = document.getElementById('custom-section-artist-step');
  var customSectionArtistSearchInput = document.getElementById('custom-section-artist-search');
  var customSectionArtistSearchBtn = document.getElementById('custom-section-artist-search-btn');
  var customSectionArtistStatusEl = document.getElementById('custom-section-artist-status');
  var customSectionArtistListEl = document.getElementById('custom-section-artist-list');
  var customSectionChosenArtist = null;
  var customSectionFormStatusEl = document.getElementById('custom-section-form-status');
  var customSectionSubmitBtn = document.getElementById('custom-section-submit');
  var settingsBtn = document.getElementById('settings-btn');
  var settingsPopup = document.getElementById('settings-popup');
  var settingsBackdrop = document.getElementById('settings-backdrop');
  var settingsClose = document.getElementById('settings-close');
  var settingsApiKeyInput = document.getElementById('settings-api-key');
  var settingsApiKeyStatus = document.getElementById('settings-api-key-status');
  var priceAlertsBtn = document.getElementById('price-alerts-btn');
  var priceAlertsLabelEl = document.getElementById('price-alerts-label');
  var summaryBtn = document.getElementById('summary-btn');
  var summaryPopup = document.getElementById('daily-summary-popup');
  var summaryClose = document.getElementById('daily-summary-close');
  var summaryBody = document.getElementById('daily-summary-body');
  var summaryIntro = document.getElementById('daily-summary-intro');
  var summaryRefresh = document.getElementById('daily-summary-refresh');
  var shareExportBtn = document.getElementById('share-export-btn');
  var themeBtn = document.getElementById('theme-btn');
  var themeIconMoon = document.getElementById('theme-icon-moon');
  var themeIconSun = document.getElementById('theme-icon-sun');
  var tcgStatusEl = document.getElementById('tcg-status');
  var tcgCompletionEl = document.getElementById('tcg-completion');
  var tcgGridEl = document.getElementById('tcg-grid');
  var tcgLightboxEl = document.getElementById('tcg-lightbox');
  var tcgLightboxImg = document.getElementById('tcg-lightbox-img');
  var tcgLightboxImgWrapEl = document.getElementById('tcg-lightbox-img-wrap');
  var tcgLightboxPrevBtn = document.getElementById('tcg-lightbox-prev');
  var tcgLightboxNextBtn = document.getElementById('tcg-lightbox-next');
  var tcgLightboxCounterEl = document.getElementById('tcg-lightbox-counter');
  var tcgLightboxClose = document.getElementById('tcg-lightbox-close');
  var tcgLightboxNameEl = document.getElementById('tcg-lightbox-name');
  var tcgLightboxMetaEl = document.getElementById('tcg-lightbox-meta');
  var tcgLightboxBadgesEl = document.getElementById('tcg-lightbox-badges');
  var tcgLightboxOwnedBox = document.getElementById('tcg-lightbox-owned-box');
  var tcgLightboxCopiesEl = document.getElementById('tcg-lightbox-copies');
  var tcgLightboxCopiesTotalEl = document.getElementById('tcg-copies-total');
  var tcgCopiesToggleEl = document.getElementById('tcg-copies-toggle');
  var tcgCopiesBodyEl = document.getElementById('tcg-copies-body');
  function setTcgCopiesOpen(open) {
    tcgCopiesBodyEl.hidden = !open;
    tcgCopiesToggleEl.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  tcgCopiesToggleEl.addEventListener('click', function() { setTcgCopiesOpen(tcgCopiesBodyEl.hidden); });
  var tcgLightboxCopyAddBtn = document.getElementById('tcg-lightbox-copy-add');
  var tcgLightboxPriceBodyEl = document.getElementById('tcg-lightbox-price-body');
  var tcgLightboxCardmarketLink = document.getElementById('tcg-lightbox-cardmarket-link');
  var tcgCollectionBackEl = document.getElementById('tcg-collection-back');

  // ---------- Iconos SVG (sustituyen a los emojis) ----------
  var ICO_ATTR = ' viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="1em" height="1em" style="vertical-align:-0.14em;flex-shrink:0" aria-hidden="true"';
  var ICO = {
    bell: '<svg' + ICO_ATTR + '><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
    bookmark: '<svg' + ICO_ATTR + '><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
    check: '<svg' + ICO_ATTR + '><circle cx="12" cy="12" r="10"/><path d="m8 12.5 3 3 5-6"/></svg>',
    tick: '<svg' + ICO_ATTR.replace('stroke-width="2"','stroke-width="2.6"') + '><path d="M20 6 9 17l-5-5"/></svg>',
    cross: '<svg' + ICO_ATTR.replace('stroke-width="2"','stroke-width="2.6"') + '><path d="M18 6 6 18M6 6l12 12"/></svg>',
    sparkle: '<svg' + ICO_ATTR + '><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.7 1.8L21.5 17.5l-1.8.7L19 20l-.7-1.8-1.8-.7 1.8-.7z"/></svg>'
  };
  var FLAG_PATHS = {
    'jp': '<rect x="0" y="0" width="30" height="20" fill="#fff"/><circle cx="15" cy="10" r="6" fill="#BC002D"/>',
    'gb': '<rect x="0" y="0" width="30" height="20" fill="#012169"/><path d="M0 0L30 20M30 0L0 20" stroke="#fff" stroke-width="4"/><path d="M0 0L30 20M30 0L0 20" stroke="#C8102E" stroke-width="1.6"/><path d="M15 0V20M0 10H30" stroke="#fff" stroke-width="6.5"/><path d="M15 0V20M0 10H30" stroke="#C8102E" stroke-width="3.6"/>',
    'es': '<rect x="0" y="0" width="30" height="5" fill="#AA151B"/><rect x="0" y="5" width="30" height="10" fill="#F1BF00"/><rect x="0" y="15" width="30" height="5" fill="#AA151B"/>',
    'mx': '<rect x="0.0" y="0" width="10.05" height="20" fill="#006847"/><rect x="10.0" y="0" width="10.05" height="20" fill="#fff"/><rect x="20.0" y="0" width="10.05" height="20" fill="#CE1126"/><circle cx="15" cy="10" r="2.6" fill="#8C6A3F"/>',
    'fr': '<rect x="0.0" y="0" width="10.05" height="20" fill="#0055A4"/><rect x="10.0" y="0" width="10.05" height="20" fill="#fff"/><rect x="20.0" y="0" width="10.05" height="20" fill="#EF4135"/>',
    'de': '<rect x="0" y="0.0" width="30" height="6.72" fill="#000"/><rect x="0" y="6.67" width="30" height="6.72" fill="#DD0000"/><rect x="0" y="13.33" width="30" height="6.72" fill="#FFCE00"/>',
    'it': '<rect x="0.0" y="0" width="10.05" height="20" fill="#009246"/><rect x="10.0" y="0" width="10.05" height="20" fill="#fff"/><rect x="20.0" y="0" width="10.05" height="20" fill="#CE2B37"/>',
    'pt': '<rect x="0" y="0" width="12" height="20" fill="#006600"/><rect x="12" y="0" width="18" height="20" fill="#FF0000"/><circle cx="12" cy="10" r="3.4" fill="#FFCC00"/><circle cx="12" cy="10" r="1.8" fill="#fff"/>',
    'br': '<rect x="0" y="0" width="30" height="20" fill="#009C3B"/><polygon points="15,2.2 27.2,10 15,17.8 2.8,10" fill="#FFDF00"/><circle cx="15" cy="10" r="4.6" fill="#002776"/>',
    'nl': '<rect x="0" y="0.0" width="30" height="6.72" fill="#AE1C28"/><rect x="0" y="6.67" width="30" height="6.72" fill="#fff"/><rect x="0" y="13.33" width="30" height="6.72" fill="#21468B"/>',
    'pl': '<rect x="0" y="0" width="30" height="10" fill="#fff"/><rect x="0" y="10" width="30" height="10" fill="#DC143C"/>',
    'ru': '<rect x="0" y="0.0" width="30" height="6.72" fill="#fff"/><rect x="0" y="6.67" width="30" height="6.72" fill="#0039A6"/><rect x="0" y="13.33" width="30" height="6.72" fill="#D52B1E"/>',
    'kr': '<rect x="0" y="0" width="30" height="20" fill="#fff"/><path d="M10 10a5 5 0 0 1 10 0z" fill="#CD2E3A"/><path d="M10 10a5 5 0 0 0 10 0z" fill="#0047A0"/><g stroke="#000" stroke-width="1.1"><path d="M4 3.5l3 -1.8M5 5.2l3 -1.8M26 3.5l-3 -1.8M25 5.2l-3 -1.8M4 16.5l3 1.8M5 14.8l3 1.8M26 16.5l-3 1.8M25 14.8l-3 1.8"/></g>',
    'tw': '<rect x="0" y="0" width="30" height="20" fill="#FE0000"/><rect x="0" y="0" width="15" height="10" fill="#000095"/><circle cx="7.5" cy="5" r="2.6" fill="#fff"/>',
    'cn': '<rect x="0" y="0" width="30" height="20" fill="#DE2910"/><g fill="#FFDE00"><polygon points="5.50,2.10 6.26,4.45 8.73,4.45 6.74,5.90 7.50,8.25 5.50,6.80 3.50,8.25 4.26,5.90 2.27,4.45 4.74,4.45"/><polygon points="11.00,1.30 11.25,2.06 12.05,2.06 11.40,2.53 11.65,3.29 11.00,2.82 10.35,3.29 10.60,2.53 9.95,2.06 10.75,2.06"/><polygon points="13.00,3.50 13.25,4.26 14.05,4.26 13.40,4.73 13.65,5.49 13.00,5.02 12.35,5.49 12.60,4.73 11.95,4.26 12.75,4.26"/><polygon points="13.00,6.30 13.25,7.06 14.05,7.06 13.40,7.53 13.65,8.29 13.00,7.82 12.35,8.29 12.60,7.53 11.95,7.06 12.75,7.06"/><polygon points="11.00,8.50 11.25,9.26 12.05,9.26 11.40,9.73 11.65,10.49 11.00,10.02 10.35,10.49 10.60,9.73 9.95,9.26 10.75,9.26"/></g>',
    'id': '<rect x="0" y="0.0" width="30" height="10.05" fill="#FF0000"/><rect x="0" y="10.0" width="30" height="10.05" fill="#fff"/>',
    'th': '<rect x="0" y="0" width="30" height="3.4" fill="#A51931"/><rect x="0" y="3.4" width="30" height="3.3" fill="#fff"/><rect x="0" y="6.7" width="30" height="6.6" fill="#2D2A4A"/><rect x="0" y="13.3" width="30" height="3.3" fill="#fff"/><rect x="0" y="16.6" width="30" height="3.4" fill="#A51931"/>'
  };
  var FLAG_BY_LANG = { ja: 'jp', en: 'gb', es: 'es', 'es-mx': 'mx', fr: 'fr', de: 'de', it: 'it', pt: 'pt', 'pt-br': 'br', 'pt-pt': 'pt', nl: 'nl', pl: 'pl', ru: 'ru', ko: 'kr', 'zh-tw': 'tw', 'zh-cn': 'cn', id: 'id', th: 'th' };
  function flagSvg(code, w) {
    var k = FLAG_BY_LANG[code];
    if (!k) return '<svg' + ICO_ATTR.replace('width="1em" height="1em"', 'width="' + Math.round(w * 0.85) + '" height="' + Math.round(w * 0.85) + '"').replace('vertical-align:-0.14em', 'margin:0 ' + Math.round(w * 0.075) + 'px') + '><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>';
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + Math.round(w * 2 / 3) + '" viewBox="0 0 30 20" style="display:block;flex-shrink:0;border-radius:3px;box-shadow:0 0 0 1px rgba(128,128,128,.4)" aria-hidden="true">' + FLAG_PATHS[k] + '</svg>';
  }
  // Texto plano con marcas \u2705 que se muestran como icono SVG (sin usar innerHTML con texto externo)
  function setTextWithCheck(el, text) {
    var parts = String(text).split('\u2705');
    el.textContent = '';
    parts.forEach(function(part, i) {
      if (i > 0) el.insertAdjacentHTML('beforeend', ICO.check);
      if (part) el.appendChild(document.createTextNode(part));
    });
  }

  var TCG_LANGS = [
    ['all', 'Todos los idiomas', ''],
    ['ja', 'Japonés', ''],
    ['en', 'Inglés', ''],
    ['es', 'Español', ''],
    ['es-mx', 'Español (México)', ''],
    ['fr', 'Francés', ''],
    ['de', 'Alemán', ''],
    ['it', 'Italiano', ''],
    ['pt', 'Portugués', ''],
    ['pt-br', 'Portugués (Brasil)', ''],
    ['pt-pt', 'Portugués (Portugal)', ''],
    ['nl', 'Neerlandés', ''],
    ['pl', 'Polaco', ''],
    ['ru', 'Ruso', ''],
    ['ko', 'Coreano', ''],
    ['zh-tw', 'Chino (Taiwán)', ''],
    ['zh-cn', 'Chino (simplificado)', ''],
    ['id', 'Indonesio', ''],
    ['th', 'Tailandés', '']
  ];
  var tcgLang = 'all';
  try {
    var storedTcgLang = localStorage.getItem(TCG_LANG_KEY);
    if (storedTcgLang) tcgLang = storedTcgLang;
  } catch (e) {}
  var tcgSearchTimer = null;

  var tcgSort = 'default';
  var tcgImageFilter = 'all';
  var tcgMissingOnly = false;
  var tcgNoPriceOnly = false;
  try {
    var storedFilters = JSON.parse(localStorage.getItem(TCG_FILTERS_KEY) || 'null');
    if (storedFilters) {
      if (storedFilters.sort) tcgSort = storedFilters.sort;
      if (storedFilters.imageFilter) tcgImageFilter = storedFilters.imageFilter;
      if (typeof storedFilters.missingOnly === 'boolean') tcgMissingOnly = storedFilters.missingOnly;
      if (typeof storedFilters.noPriceOnly === 'boolean') tcgNoPriceOnly = storedFilters.noPriceOnly;
    }
  } catch (e) {}
  var tcgLastResults = null; // { cards, name, totalMatched, englishName } de la última búsqueda, para reordenar/filtrar sin volver a pedir datos

  function saveTcgFilters() {
    try {
      localStorage.setItem(TCG_FILTERS_KEY, JSON.stringify({ sort: tcgSort, imageFilter: tcgImageFilter, missingOnly: tcgMissingOnly, noPriceOnly: tcgNoPriceOnly }));
    } catch (e) {}
  }

  // Idiomas de TCGdex que PokeAPI puede traducir automáticamente (nombre real, no el inglés)
  var TCG_TO_POKEAPI_LANG = {
    'ja': ['ja-Hrkt', 'ja'],
    'en': ['en'],
    'fr': ['fr'],
    'de': ['de'],
    'es': ['es'],
    'es-mx': ['es'],
    'it': ['it'],
    'pt': ['pt-BR'],
    'pt-br': ['pt-BR'],
    'pt-pt': ['pt-BR'],
    'ko': ['ko'],
    'zh-tw': ['zh-Hant'],
    'zh-cn': ['zh-Hans']
  };
  var speciesNameCache = {};

  var tcgRequestId = 0;
  // true mientras se ve la colección de un Pokémon concreto desde "Tus colecciones":
  // los resultados se filtran para mostrar solo las cartas marcadas como "tengo".
  var tcgViewingOwnedOnly = false;

  var totalCount = 0;
  var searchQuery = '';
  var missingOnly = false;
  var currentGenId = null;
  var isAnimatingBinder = false;
  var REDUCE_MOTION = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // Tonos inspirados en binders de coleccionista reales (Ultra Pro, Vault X...): misma
  // banda de saturación/luminosidad para que se sientan un conjunto a juego, en vez de
  // un color plano distinto por generación sin relación entre sí.
  var BINDER_COLORS = [
    '#c9a253', '#8a9b6e', '#5a9691', '#7288ad', '#9575a8',
    '#b8778f', '#c9895a', '#6ba883', '#b25f5f'
  ];

  function toRoman(num) {
    var map = [[1000,'M'],[900,'CM'],[500,'D'],[400,'CD'],[100,'C'],[90,'XC'],
      [50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']];
    var res = '';
    for (var i = 0; i < map.length; i++) {
      while (num >= map[i][0]) { res += map[i][1]; num -= map[i][0]; }
    }
    return res;
  }

  function formatName(raw) {
    if (raw === 'nidoran-f') return 'Nidoran \u2640';
    if (raw === 'nidoran-m') return 'Nidoran \u2642';
    return raw.split('-').map(function(w){
      return w.charAt(0).toUpperCase() + w.slice(1);
    }).join(' ');
  }

  function formatNum(id) {
    return '#' + String(id).padStart(3, '0');
  }

  function officialArtUrl(id) {
    return 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/' + id + '.png';
  }
  function basicSpriteUrl(id) {
    return 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/' + id + '.png';
  }

  function idFromUrl(url) {
    var parts = url.split('/').filter(Boolean);
    return Number(parts[parts.length - 1]);
  }

  function loadCache() {
    try {
      var raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (parsed && parsed.v === 1 && Array.isArray(parsed.gens)) return parsed.gens;
    } catch (e) {}
    return null;
  }

  function saveCache(gens) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ v: 1, gens: gens, at: Date.now() }));
    } catch (e) {}
  }

  function saveOwned() {
    try {
      localStorage.setItem(OWNED_KEY, JSON.stringify(Array.from(owned)));
    } catch (e) {}
  }

  function saveTcgOwned() {
    try {
      localStorage.setItem(TCG_OWNED_KEY, JSON.stringify(Array.from(tcgOwned)));
    } catch (e) {}
    tcgCopiesReconcile();
  }

  function saveTcgLang() {
    try { localStorage.setItem(TCG_LANG_KEY, tcgLang); } catch (e) {}
  }

  function saveTcgOwnedMeta() {
    try { localStorage.setItem(TCG_OWNED_META_KEY, JSON.stringify(tcgOwnedMeta)); } catch (e) {}
  }

  function saveTcgSaved() {
    try { localStorage.setItem(TCG_SAVED_KEY, JSON.stringify(Array.from(tcgSaved))); } catch (e) {}
  }

  function saveTcgSavedMeta() {
    try { localStorage.setItem(TCG_SAVED_META_KEY, JSON.stringify(tcgSavedMeta)); } catch (e) {}
  }

  function saveTcgCustom() {
    try { localStorage.setItem(TCG_CUSTOM_KEY, JSON.stringify(tcgCustom)); } catch (e) {}
  }

  function saveHuchaCache() {
    try { localStorage.setItem(TCG_HUCHA_CACHE_KEY, JSON.stringify(huchaPriceCache)); } catch (e) {}
  }
  function saveHuchaHistory() {
    try { localStorage.setItem(TCG_HUCHA_HISTORY_KEY, JSON.stringify(huchaHistory)); } catch (e) {}
  }
  function saveTcgQuantities() {
    try { localStorage.setItem(TCG_QUANTITIES_KEY, JSON.stringify(tcgQuantities)); } catch (e) {}
    tcgCopiesReconcile();
  }
  function saveTcgPricePaid() {
    try { localStorage.setItem(TCG_PRICE_PAID_KEY, JSON.stringify(tcgPricePaid)); } catch (e) {}
    tcgCopiesReconcile();
  }
  function saveTcgImageOverrides() {
    try { localStorage.setItem(TCG_IMAGE_OVERRIDE_KEY, JSON.stringify(tcgImageOverrides)); } catch (e) {}
  }
  function tcgQuantityOf(id) {
    var q = tcgQuantities[id];
    return (typeof q === 'number' && q > 1) ? q : 1;
  }
  // Reutiliza el propio check de "poseída" para mostrar "×N" cuando hay más de una copia,
  // en vez de añadir un elemento nuevo a una rejilla que ya tiene las cuatro esquinas ocupadas.
  function updateTcgCheckBadge(wrap, id) {
    if (!wrap) return;
    var checkEl = wrap.querySelector('.tcg-check');
    if (!checkEl) return;
    var qty = tcgQuantityOf(id);
    if (qty > 1) {
      checkEl.classList.add('has-qty');
      checkEl.textContent = '\u00d7' + qty;
    } else {
      checkEl.classList.remove('has-qty');
      checkEl.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
    }
  }
  // Aviso breve con botón de deshacer, para acciones que antes solo perdían un check y
  // ahora también pierden cantidad/precio pagado (un toque sin querer pesa más que antes).
  var undoToastTimer = null;
  var undoToastRestoreFn = null;
  function showUndoToast(message, restoreFn) {
    clearTimeout(undoToastTimer);
    undoToastRestoreFn = restoreFn;
    undoToastMessageEl.textContent = message;
    undoToastEl.hidden = false;
    requestAnimationFrame(function() { undoToastEl.classList.add('is-visible'); });
    undoToastTimer = setTimeout(hideUndoToast, 5000);
  }
  function hideUndoToast() {
    undoToastEl.classList.remove('is-visible');
    clearTimeout(undoToastTimer);
    setTimeout(function() { undoToastEl.hidden = true; }, 200);
    undoToastRestoreFn = null;
  }
  undoToastBtn.addEventListener('click', function() {
    if (undoToastRestoreFn) undoToastRestoreFn();
    hideUndoToast();
  });

  // Elimina del todo la posesión de una carta (cantidad a 0): coherente con destocar la
  // tarjeta en la rejilla. Solo se usa desde el selector de copias del visor.
  function tcgRemoveOwnership(id, wrap) {
    var slug = tcgMetaSlug(tcgOwnedMeta[id]);
    var prevMeta = tcgOwnedMeta[id];
    var prevQty = tcgQuantities[id];
    var prevPaid = tcgPricePaid[id];
    var prevCopies = tcgCopiesSnapshot(id);
    tcgOwned.delete(id);
    delete tcgOwnedMeta[id];
    delete tcgQuantities[id];
    delete tcgPricePaid[id];
    saveTcgOwned();
    saveTcgOwnedMeta();
    saveTcgQuantities();
    saveTcgPricePaid();
    if (slug) unmarkPokedexOwnedBySlugIfNoCards(slug);
    if (wrap) { wrap.classList.remove('owned'); refreshTcgCardVisibility(wrap); updateTcgCheckBadge(wrap, id); }
    showUndoToast('Quitada de tu colección.', function() {
      tcgOwned.add(id);
      if (prevMeta) tcgOwnedMeta[id] = prevMeta;
      if (prevQty !== undefined) tcgQuantities[id] = prevQty;
      if (prevPaid !== undefined) tcgPricePaid[id] = prevPaid;
      tcgCopiesRestore(id, prevCopies);
      saveTcgOwned();
      saveTcgOwnedMeta();
      saveTcgQuantities();
      saveTcgPricePaid();
      if (slug) markPokedexOwnedBySlug(slug);
      if (wrap) { wrap.classList.add('owned'); refreshTcgCardVisibility(wrap); updateTcgCheckBadge(wrap, id); }
      if (tcgLightboxEl && !tcgLightboxEl.hidden && tcgLightboxEl.dataset.cardId === id) renderTcgLightboxOwnedBox(id);
    });
  }

  function openSettingsPopup() {
    settingsApiKeyInput.value = aiWorkerEnabled;
    settingsPopup.hidden = false;
    requestAnimationFrame(function() { settingsPopup.classList.add('is-open'); });
  }
  function closeSettingsPopup() {
    settingsPopup.classList.remove('is-open');
    setTimeout(function() { settingsPopup.hidden = true; }, 250);
  }

  // ---------- Popup flotante de ayuda, una vez por pestaña ----------
  var TAB_TIPS = {
    ai: { icon: '<path d="M11 3l1.8 4.7L17.5 9.5l-4.7 1.8L11 16l-1.8-4.7L4.5 9.5l4.7-1.8z"/>', title: 'Asistente IA',
      lead: 'Un consultor que conoce todos tus datos de la app.',
      items: ['Pregúntale qué comprar con un presupuesto, qué te falta o qué repetidas puedes intercambiar.', 'Analiza tu colección, tus cartas seguidas, los precios y los próximos lanzamientos.', 'Puede consultar la web para ver popularidad y tendencias.'] },
    trade: { icon: '<path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>', title: 'Cambios',
      lead: 'Intercambia cartas con otros jugadores.',
      items: ['Crea tu perfil con tu zona y tus repetidas se publican solas.', 'En el mapa y la lista ves quién tiene las cartas que te faltan.', 'Escríbele desde la app para quedar a intercambiar.'] },
    home: { icon: '<path d="M4 4h16v16H4z"/><path d="M4 10h16M10 4v16"/>', title: 'Mi colección',
      lead: 'Tu estantería de Pokémon, por generaciones.',
      items: ['Toca un Pokémon para marcarlo como tuyo y ver cómo avanza tu progreso.', 'Arriba tienes las estadísticas, la lista de compra y los ajustes.'] },
    dex: { icon: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>', title: 'Pokédex',
      lead: 'Todos los Pokémon con sus datos.',
      items: ['Busca por nombre o número y ordénalos por cualquier estadística.', 'Abre los filtros (icono a la derecha del buscador) y activa "Solo lo que me falta" para ver lo que no tienes.', 'Pulsa "+" en un Pokémon para abrir su ficha con tipos, formas y Shiny.', 'El ranking global compara todos, incluidas Mega y formas alternativas.'] },
    vgc: { icon: '<path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.3 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z"/>', title: 'VGC',
      lead: 'Ayuda para montar equipos de combate competitivo.',
      items: ['Muestra la regulación actual y los Pokémon más usados.', 'Elige los que quieras llevar sí o sí y se completa el resto del equipo con datos del meta.'] },
    tcg: { icon: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6"/>', title: 'TCG',
      lead: 'Cartas del juego de cartas coleccionables.',
      items: ['Busca un Pokémon por su nombre en inglés y elige el idioma de las cartas.', 'Toca la carta entera para marcarla como tuya.', 'Desde cada carta puedes verla en grande, guardarla en la lista de compra o abrirla en Cardmarket.', 'El botón "+" añade cartas desde Cardmarket.'] },
    shop: { icon: '<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>', title: 'Tienda',
      lead: 'Sigue los precios de lo que quieres comprar.',
      items: ['Verás el valor total de las cartas que sigues y cuánto han cambiado.', 'Puedes añadir cartas y productos sellados al seguimiento.', 'El calendario muestra los próximos lanzamientos.'] }
  };
  var ttPopup = document.getElementById('tt-popup');
  var ttCloseTimer = null;
  function ttSeenGet() { try { return JSON.parse(localStorage.getItem(TABTIPS_KEY)) || {}; } catch (e) { return {}; } }
  function ttSeenSet(mode) { var o = ttSeenGet(); o[mode] = 1; try { localStorage.setItem(TABTIPS_KEY, JSON.stringify(o)); } catch (e) {} }
  function closeTabTip() {
    ttPopup.classList.remove('is-open');
    clearTimeout(ttCloseTimer);
    ttCloseTimer = setTimeout(function() { ttPopup.hidden = true; }, 300);
  }
  function maybeShowTabTip(mode) {
    return; // tips desactivados
    var t = TAB_TIPS[mode];
    if (!t || ttSeenGet()[mode] || !ttPopup.hidden) return;
    ttSeenSet(mode);
    document.getElementById('tt-icon').innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + t.icon + '</svg>';
    document.getElementById('tt-title').textContent = t.title;
    document.getElementById('tt-lead').textContent = t.lead;
    document.getElementById('tt-list').innerHTML = t.items.map(function(i) { return '<li><span>' + i + '</span></li>'; }).join('');
    clearTimeout(ttCloseTimer);
    ttPopup.hidden = false;
    requestAnimationFrame(function() { requestAnimationFrame(function() { ttPopup.classList.add('is-open'); }); });
  }
  document.getElementById('tt-backdrop').addEventListener('click', closeTabTip);
  document.getElementById('tt-done').addEventListener('click', closeTabTip);
  document.addEventListener('keydown', function(e) { if (e.key === 'Escape' && !ttPopup.hidden) closeTabTip(); });

  function openBackupPopup() {
    backupStatusEl.hidden = true;
    backupPopup.hidden = false;
    requestAnimationFrame(function() { backupPopup.classList.add('is-open'); });
  }
  function closeBackupPopup() {
    backupPopup.classList.remove('is-open');
    setTimeout(function() { backupPopup.hidden = true; }, 250);
  }

  function computeBestGen() {
    var sections = gensContainer.querySelectorAll('.gen-section');
    var best = null;
    sections.forEach(function(section) {
      var total = section.querySelectorAll('.poke-card').length;
      if (!total) return;
      var ownedCount = section.querySelectorAll('.poke-card.owned').length;
      var pct = ownedCount / total;
      if (!best || pct > best.pct || (pct === best.pct && ownedCount > best.ownedCount)) {
        var regionEl = section.querySelector('.gen-region');
        best = { region: regionEl ? regionEl.textContent : '', ownedCount: ownedCount, total: total, pct: pct };
      }
    });
    return best && best.ownedCount > 0 ? best : null;
  }

  function computeTcgSetCounts() {
    var counts = {};
    tcgOwned.forEach(function(cardId) {
      var setName = tcgMetaSetName(tcgOwnedMeta[cardId]) || 'Otras ediciones';
      counts[setName] = (counts[setName] || 0) + 1;
    });
    var rows = Object.keys(counts).map(function(name) { return { name: name, count: counts[name] }; });
    rows.sort(function(a, b) { return b.count - a.count; });
    return rows;
  }

  function renderStats() {
    var ownedTotal = gensContainer.querySelectorAll('.poke-card.owned').length;
    var pct = totalCount ? Math.round((ownedTotal / totalCount) * 100) : 0;
    statsDexPctEl.textContent = pct + '%';
    statsDexFracEl.textContent = ownedTotal + ' / ' + totalCount;
    statsTcgCountEl.textContent = String(tcgOwned.size);

    var best = computeBestGen();
    statsBestGenEl.innerHTML = '';
    if (best) {
      var bestPct = Math.round(best.pct * 100);
      var nameSpan = document.createElement('span');
      nameSpan.textContent = best.region;
      var pctSpan = document.createElement('span');
      pctSpan.className = 'stats-best-gen-pct';
      pctSpan.textContent = bestPct + '% · ' + best.ownedCount + '/' + best.total;
      statsBestGenEl.appendChild(nameSpan);
      statsBestGenEl.appendChild(pctSpan);
    } else {
      statsBestGenEl.innerHTML = '<span class="stats-empty">Aún no has marcado ningún Pokémon.</span>';
    }

    var setRows = computeTcgSetCounts();
    statsSetsListEl.innerHTML = '';
    if (setRows.length === 0) {
      statsSetsListEl.innerHTML = '<p class="stats-empty">Aún no has marcado cartas TCG.</p>';
    } else {
      setRows.slice(0, 6).forEach(function(row) {
        var rowEl = document.createElement('div');
        rowEl.className = 'stats-set-row';
        var nameEl = document.createElement('span');
        nameEl.className = 'stats-set-name';
        nameEl.textContent = row.name;
        var countEl = document.createElement('span');
        countEl.className = 'stats-set-count';
        countEl.textContent = String(row.count);
        rowEl.appendChild(nameEl);
        rowEl.appendChild(countEl);
        statsSetsListEl.appendChild(rowEl);
      });
    }
  }

  function openStatsPopup() {
    renderStats();
    renderHuchaTotal();
    refreshHuchaPrices(false);
    statsPopup.hidden = false;
    requestAnimationFrame(function() { statsPopup.classList.add('is-open'); });
  }
  function closeStatsPopup() {
    statsPopup.classList.remove('is-open');
    setTimeout(function() { statsPopup.hidden = true; }, 250);
  }

  function buildCardmarketRow(name, dexId) {
    var displayName = formatName(name);
    var row = document.createElement('a');
    row.className = 'cardmarket-row';
    row.href = 'https://www.cardmarket.com/en/Pokemon/Products/Search?searchMode=v2&idCategory=0&idExpansion=0&searchString=' + encodeURIComponent(displayName) + '&idRarity=0&sortBy=price_asc';
    row.target = '_blank';
    row.rel = 'noopener';

    var num = document.createElement('span');
    num.className = 'cardmarket-row-num';
    num.textContent = formatNum(dexId);

    var nameEl = document.createElement('span');
    nameEl.className = 'cardmarket-row-name';
    nameEl.textContent = displayName;

    var icon = document.createElement('span');
    icon.className = 'cardmarket-row-icon';
    icon.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M8 7h9v9"/></svg>';

    row.appendChild(num);
    row.appendChild(nameEl);
    row.appendChild(icon);
    return row;
  }

  function renderCardmarketList() {
    var missing = gensContainer.querySelectorAll('.poke-card:not(.owned)');
    cardmarketListEl.innerHTML = '';
    if (missing.length === 0) {
      cardmarketListEl.innerHTML = '<p class="stats-empty">\u00a1Completaste la Pok\u00e9dex! No te falta nada.</p>';
      return;
    }
    missing.forEach(function(card) {
      cardmarketListEl.appendChild(buildCardmarketRow(card.dataset.name, card.dataset.id));
    });
  }

  function openCardmarketPopup() {
    renderCardmarketList();
    cardmarketPopup.hidden = false;
    requestAnimationFrame(function() { cardmarketPopup.classList.add('is-open'); });
  }
  function closeCardmarketPopup() {
    cardmarketPopup.classList.remove('is-open');
    setTimeout(function() { cardmarketPopup.hidden = true; }, 250);
  }
  // "Cartas guardadas" es un desplegable en la propia vista de TCG (igual que "Te faltan en
  // la Pokédex"), no un popup aparte: se oculta entero si no hay ninguna guardada, y el grid
  // interno solo se rellena la primera vez que se abre (o cuando cambia algo estando ya abierto).
  var tcgSavedExpanded = false;
  var tcgSavedDirty = true;

  function renderSavedGrid() {
    var ids = Array.from(tcgSaved).filter(function(id) { return !!tcgSavedMeta[id]; });
    savedGridEl.innerHTML = '';
    if (ids.length === 0) {
      savedGridEl.hidden = true;
      savedEmptyEl.hidden = false;
    } else {
      savedEmptyEl.hidden = true;
      savedGridEl.hidden = false;
      ids.forEach(function(id) {
        var meta = tcgSavedMeta[id];
        var card = { id: id, name: meta.name, image: meta.image, localId: meta.localId, set: meta.set || null, _matchLang: tcgInferCardLang(meta, id) };
        var setLabel = meta.set ? meta.set.name : (id.split('-')[0] || '');
        savedGridEl.appendChild(buildTcgCard(card, setLabel, meta.englishName));
      });
    }
    tcgSavedDirty = false;
  }

  // A diferencia de "Te faltan en la Pokédex", este desplegable se queda siempre visible
  // (aunque no haya ninguna carta guardada), mostrando un mensaje en vez del grid vacío.
  function renderTcgSavedSection() {
    var ids = Array.from(tcgSaved).filter(function(id) { return !!tcgSavedMeta[id]; });
    tcgSavedDirty = true;
    tcgSavedBadgeEl.textContent = ids.length;
    if (tcgSavedExpanded) renderSavedGrid();
  }

  tcgSavedToggleBtn.addEventListener('click', function() {
    tcgSavedExpanded = !tcgSavedExpanded;
    tcgSavedToggleBtn.setAttribute('aria-expanded', String(tcgSavedExpanded));
    if (!tcgSavedExpanded) {
      savedGridEl.hidden = true;
      savedEmptyEl.hidden = true;
      return;
    }
    if (tcgSavedDirty) {
      renderSavedGrid();
    } else {
      var hasSaved = Array.from(tcgSaved).some(function(id) { return !!tcgSavedMeta[id]; });
      savedGridEl.hidden = !hasSaved;
      savedEmptyEl.hidden = hasSaved;
    }
  });


  // "Mis cartas": solo tus cartas AR (Illustration Rare / Special Illustration Rare, se detectan
  // solas por su rareza) más las que tú elijas con el botón "Mostrar en «Mis cartas»" del visor
  // de la carta; así no se llena de básicas. Las cartas añadidas a mano solo entran si las
  // eliges. De cada carta solo se guardaba el id (+ slug/set/número), no la imagen ni la rareza,
  // así que se piden a TCGdex una sola vez (4 a la vez, en segundo plano) y se guardan en
  // localStorage: las siguientes veces sale al instante.
  var TCG_OWNED_CARDS_KEY = 'pokecheck_tcg_owned_cards_v2';
  var TCG_PINNED_KEY = 'pokecheck_tcg_pinned_v1';
  var TCG_AR_RE = /illustration|ilustraci[oó]n|art rare|^s?ar$/i;
  var tcgOwnedCardsCache = {};
  try { tcgOwnedCardsCache = JSON.parse(localStorage.getItem(TCG_OWNED_CARDS_KEY) || '{}') || {}; } catch (e) { tcgOwnedCardsCache = {}; }
  var tcgPinned = new Set();
  try { tcgPinned = new Set(JSON.parse(localStorage.getItem(TCG_PINNED_KEY) || '[]')); } catch (e) { tcgPinned = new Set(); }
  var tcgOwnedToggleBtn = document.getElementById('tcg-owned-toggle');
  var tcgOwnedBadgeEl = document.getElementById('tcg-owned-badge');
  var ownedGridEl = document.getElementById('owned-grid');
  var ownedStatusEl = document.getElementById('owned-status');
  var tcgLightboxPinBtn = document.getElementById('tcg-lightbox-pin');
  var tcgOwnedExpanded = false;
  var tcgOwnedDirty = true;
  var tcgOwnedRenderToken = 0;
  var tcgOwnedPrefetched = false;

  function saveTcgOwnedCardsCache() {
    try { localStorage.setItem(TCG_OWNED_CARDS_KEY, JSON.stringify(tcgOwnedCardsCache)); } catch (e) {}
  }
  function saveTcgPinned() {
    try { localStorage.setItem(TCG_PINNED_KEY, JSON.stringify(Array.from(tcgPinned))); } catch (e) {}
  }
  function tcgIsArCard(id) {
    var c = tcgOwnedCardsCache[id];
    return !!(c && TCG_AR_RE.test(c.rarity || ''));
  }
  // ¿Va esta carta en "Mis cartas"? Las normales: AR o elegida a mano. Las "custom-": solo elegidas.
  function tcgInOwnedSection(id) {
    if (!tcgOwned.has(id)) return false;
    if (tcgPinned.has(id)) return true;
    return id.indexOf('custom-') !== 0 && tcgIsArCard(id);
  }
  function tcgOwnedCardInfo(id) {
    var c = tcgOwnedCardsCache[id];
    return c && c.image ? c : null;
  }
  // Necesitan consulta las normales de las que aún no sabemos la rareza (o la imagen).
  function tcgOwnedIdsToFetch() {
    return Array.from(tcgOwned).filter(function(id) {
      return id.indexOf('custom-') !== 0 && !(tcgOwnedCardsCache[id] && tcgOwnedCardsCache[id].rarity !== undefined && tcgOwnedCardsCache[id].image);
    });
  }
  function fetchOwnedCardInfo(id) {
    var lang = (tcgOwnedMeta[id] && tcgOwnedMeta[id].lang) || 'en';
    function get(l) { return tcgFetchJson('https://api.tcgdex.net/v2/' + encodeURIComponent(l) + '/cards/' + encodeURIComponent(id)); }
    return get(lang)
      .catch(function(err) { if (lang === 'en') throw err; return get('en'); })
      .then(function(d) {
        if (!d || !d.image) return null;
        var info = { name: d.name, image: tcgCardImageUrl(d.image, 'low'), localId: d.localId, set: d.set ? { id: d.set.id, name: d.set.name } : null, rarity: d.rarity || '' };
        tcgOwnedCardsCache[id] = info;
        return info;
      })
      .catch(function() { return null; });
  }
  function loadOwnedCardInfos(ids, onProgress) {
    var queue = ids.slice(), done = 0, total = ids.length;
    return new Promise(function(resolve) {
      if (!total) { resolve(); return; }
      function next() {
        var id = queue.shift();
        if (!id) return;
        fetchOwnedCardInfo(id).then(function() {
          done++;
          if (onProgress) onProgress(done, total);
          if (done === total) resolve(); else next();
        });
      }
      for (var i = 0; i < Math.min(4, total); i++) next();
    });
  }

  function tcgOwnedSectionCount() {
    return Array.from(tcgOwned).filter(tcgInOwnedSection).length;
  }

  function renderOwnedGrid() {
    var token = ++tcgOwnedRenderToken;
    ownedGridEl.innerHTML = '';
    function paint() {
      if (token !== tcgOwnedRenderToken || !tcgOwnedExpanded) return;
      var ids = Array.from(tcgOwned).filter(tcgInOwnedSection);
      tcgOwnedBadgeEl.textContent = ids.length;
      if (!ids.length) {
        ownedGridEl.hidden = true;
        ownedStatusEl.hidden = false;
        ownedStatusEl.textContent = 'Aquí salen tus cartas AR y las que añadas con «Mostrar en Mis cartas» desde el visor de la carta.';
        tcgOwnedDirty = false;
        return;
      }
      var items = [];
      ids.forEach(function(id) {
        if (id.indexOf('custom-') === 0) {
          var entry = tcgCustom[id];
          if (entry) items.push({ set: entry.setName || 'Añadida a mano', num: parseInt(entry.number, 10), build: function() { return buildCustomTcgCard(entry); } });
          return;
        }
        var info = tcgOwnedCardInfo(id), meta = tcgOwnedMeta[id], slug = tcgMetaSlug(meta);
        var card = info
          ? { id: id, name: info.name, image: info.image, localId: info.localId, set: info.set }
          : { id: id, name: slug || id, image: '', localId: (meta && meta.number) || '', set: null };
        if (meta && meta.lang) card._matchLang = meta.lang;
        var setLabel = (info && info.set && info.set.name) || tcgMetaSetName(meta) || id.split('-')[0];
        items.push({ set: setLabel, num: parseInt(String(card.localId || '').replace(/\D/g, ''), 10), build: function() { return buildTcgCard(card, setLabel, slug || card.name); } });
      });
      items.sort(function(a, b) {
        var c = String(a.set).localeCompare(String(b.set));
        if (c) return c;
        return (isNaN(a.num) ? 999999 : a.num) - (isNaN(b.num) ? 999999 : b.num);
      });
      ownedStatusEl.hidden = true;
      ownedGridEl.hidden = false;
      items.forEach(function(it) { ownedGridEl.appendChild(it.build()); });
      tcgOwnedDirty = false;
    }
    var missing = tcgOwnedIdsToFetch();
    if (!missing.length) { paint(); return; }
    ownedGridEl.hidden = true;
    ownedStatusEl.hidden = false;
    ownedStatusEl.textContent = 'Buscando tus cartas AR… 0/' + missing.length;
    loadOwnedCardInfos(missing, function(done, total) {
      if (token === tcgOwnedRenderToken) ownedStatusEl.textContent = 'Buscando tus cartas AR… ' + done + '/' + total;
    }).then(function() { saveTcgOwnedCardsCache(); paint(); });
  }

  function renderTcgOwnedSection() {
    tcgOwnedDirty = true;
    tcgOwnedBadgeEl.textContent = tcgOwnedSectionCount();
    if (tcgOwnedExpanded) renderOwnedGrid();
    // Una sola vez por sesión, en segundo plano: averigua la rareza de las cartas que aún no
    // se conoce para que el contador ya esté bien sin abrir la sección.
    if (!tcgOwnedPrefetched) {
      tcgOwnedPrefetched = true;
      setTimeout(function() {
        var missing = tcgOwnedIdsToFetch();
        if (!missing.length) return;
        loadOwnedCardInfos(missing).then(function() {
          saveTcgOwnedCardsCache();
          tcgOwnedBadgeEl.textContent = tcgOwnedSectionCount();
          tcgOwnedDirty = true;
        });
      }, 1500);
    }
  }

  tcgOwnedToggleBtn.addEventListener('click', function() {
    tcgOwnedExpanded = !tcgOwnedExpanded;
    tcgOwnedToggleBtn.setAttribute('aria-expanded', String(tcgOwnedExpanded));
    if (!tcgOwnedExpanded) {
      tcgOwnedRenderToken++;
      ownedGridEl.hidden = true;
      ownedStatusEl.hidden = true;
      return;
    }
    renderOwnedGrid();
  });
  // Mantiene el contador al día cuando marcas/desmarcas una carta desde la pestaña TCG.
  document.getElementById('tcg-view').addEventListener('click', function() {
    setTimeout(function() {
      tcgOwnedBadgeEl.textContent = tcgOwnedSectionCount();
      tcgOwnedDirty = true;
    }, 0);
  });

  // Botón del visor de la carta: añadir/quitar a mano de "Mis cartas". Las AR entran solas.
  function tcgUpdatePinBtn(id) {
    var auto = tcgIsArCard(id), pinned = tcgPinned.has(id);
    tcgLightboxPinBtn.disabled = auto;
    tcgLightboxPinBtn.classList.toggle('is-pinned', pinned && !auto);
    tcgLightboxPinBtn.textContent = auto ? 'AR · automática' : (pinned ? 'Quitar' : 'Añadir');
  }
  tcgLightboxPinBtn.addEventListener('click', function() {
    var id = tcgLightboxEl.dataset.cardId;
    if (!id) return;
    if (tcgPinned.has(id)) tcgPinned.delete(id); else tcgPinned.add(id);
    saveTcgPinned();
    tcgUpdatePinBtn(id);
    renderTcgOwnedSection();
  });

  // Lista de Eevee y sus 8 evoluciones: ya no es una sección fija, solo es la plantilla de
  // una de las secciones que se crean de serie a quien ya usaba la app (se pueden borrar).
  var EEVEE_FAMILY_NAMES = ['Eevee', 'Vaporeon', 'Jolteon', 'Flareon', 'Espeon', 'Umbreon', 'Leafeon', 'Glaceon', 'Sylveon'];

  // El resultado ya deduplicado (y con ilustrador + fecha de cada carta) se guarda en
  // localStorage 14 días: ese dato en sí no cambia nunca, pero de vez en cuando sale un set
  // nuevo con cartas de la familia Eevee, así que conviene refrescarlo de cuando en cuando
  // en vez de guardarlo para siempre (a diferencia de los tipos de Pokémon, que sí son fijos).
  var TCG_EEVEE_CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000;

  // De cada grupo de cartas con el mismo nombre + mismo ilustrador (= mismo arte, aunque sean
  // de sets distintos) se queda solo una: la que ya tienes si alguna lo está (para que el
  // contador "tienes/total" no la dé por no-tuya solo por haberse quedado con otra edición),
  // y si no, la más antigua. Las cartas sin ilustrador conocido no se agrupan con nada (mejor
  // mostrarlas de más que esconder por error una que en realidad es arte distinto).
  function dedupeCardsByArt(cards) {
    var groups = {};
    var order = [];
    cards.forEach(function(c) {
      var key = c.name + '|' + (c.illustrator || ('__sin_ilustrador__' + c.id));
      if (!groups[key]) { groups[key] = []; order.push(key); }
      groups[key].push(c);
    });
    return order.map(function(key) {
      var group = groups[key];
      if (group.length === 1) return group[0];
      var ownedOne = group.filter(function(c) { return tcgOwned.has(c.id); })[0];
      if (ownedOne) return ownedOne;
      var withDate = group.filter(function(c) { return c.releaseDate; })
        .sort(function(a, b) { return new Date(a.releaseDate) - new Date(b.releaseDate); });
      return withDate.length ? withDate[0] : group[0];
    });
  }

  // ---------- Secciones personalizadas ----------
  // Cada una es: { id, label, mode: 'names'|'set', names?: [...], setId?: '...', setName?: '...' }.
  // Las guarda el propio usuario desde el popup "Crear sección". El resultado (ya deduplicado
  // en modo "names") se cachea 14 días por sección, igual que Eevee, con la misma clave de
  // caché por id de sección para no mezclarlas entre sí.
  var TCG_CUSTOM_SECTIONS_KEY = 'pokecheck_custom_tcg_sections_v1';
  var customSections = [];
  var customSectionCardsById = {}; // id de sección -> cartas ya cargadas (o null si aún no)
  var customSectionFetchingById = {};
  var customSectionExpandedById = {};
  var customSectionChosenSet = null; // { id, name } elegido en el paso de búsqueda de set

  function loadCustomSections() {
    try {
      var raw = localStorage.getItem(TCG_CUSTOM_SECTIONS_KEY);
      customSections = raw ? (JSON.parse(raw) || []) : [];
    } catch (e) { customSections = []; }
  }
  // Quien ya tenía datos (cartas, guardadas, seguimiento o secciones) conserva "30 Aniversario" y
  // "Eevee y evoluciones" como secciones normales, que se pueden borrar como cualquier otra.
  // Quien empieza de cero no recibe ninguna: cada uno crea las suyas. Se hace una sola vez.
  var TCG_DEFAULT_SECTIONS_SEEDED_KEY = 'pokecheck_default_sections_seeded_v1';
  function seedDefaultCustomSections() {
    try {
      if (localStorage.getItem(TCG_DEFAULT_SECTIONS_SEEDED_KEY)) return;
      localStorage.setItem(TCG_DEFAULT_SECTIONS_SEEDED_KEY, '1');
    } catch (e) { return; }
    var hasData = tcgOwned.size || tcgSaved.size || Object.keys(shopFollow).length || customSections.length;
    if (!hasData) return;
    var defaults = [
      { id: 'default-30th', label: '30 Aniversario', mode: 'set', setId: '30th', setName: '30th Celebration' },
      { id: 'default-eevee', label: 'Eevee y evoluciones', mode: 'names', names: EEVEE_FAMILY_NAMES.slice() }
    ];
    var have = {};
    customSections.forEach(function(d) { have[d.id] = true; });
    customSections = defaults.filter(function(d) { return !have[d.id]; }).concat(customSections);
    saveCustomSections();
  }
  function saveCustomSections() {
    try { localStorage.setItem(TCG_CUSTOM_SECTIONS_KEY, JSON.stringify(customSections)); } catch (e) {}
  }

  function customSectionCacheKey(def) { return 'pokecheck_custom_section_cards_' + def.id + (def.mode === 'set' ? '_v3' : ''); }
  function loadCustomSectionCache(def) {
    try {
      var raw = localStorage.getItem(customSectionCacheKey(def));
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.cards) || !parsed.cards.length || !parsed.ts) return null;
      if (Date.now() - parsed.ts > TCG_EEVEE_CACHE_TTL_MS) return null;
      return parsed.cards;
    } catch (e) { return null; }
  }
  function saveCustomSectionCache(def, cards) {
    if (!cards || !cards.length) return; // una carga fallida o vacía no se guarda
    try { localStorage.setItem(customSectionCacheKey(def), JSON.stringify({ ts: Date.now(), cards: cards })); } catch (e) {}
  }

  function fetchArtistCards(def, requireImage) {
    var base = 'https://api.tcgdex.net/v2/en/cards?illustrator=';
    return tcgFetchJson(base + 'eq:' + encodeURIComponent(def.artist)).catch(function() { return []; }).then(function(list) {
      if (Array.isArray(list) && list.length) return list;
      return tcgFetchJson(base + encodeURIComponent(def.artist)).catch(function() { return []; });
    }).then(function(list) {
      var cards = (Array.isArray(list) ? list : []).filter(function(c) { return c && c.id && (!requireImage || c.image); });
      var setIds = [], seen = {};
      cards.forEach(function(c) {
        var sid = tcgCardSetId(c);
        if (sid && !seen[sid]) { seen[sid] = true; setIds.push(sid); }
      });
      var chain = Promise.resolve();
      for (var i = 0; i < setIds.length; i += 10) {
        (function(chunk) {
          chain = chain.then(function() { return Promise.all(chunk.map(function(id) { return ensureSetInfo(id); })); });
        })(setIds.slice(i, i + 10));
      }
      return chain.then(function() {
        return cards.map(function(c) {
          var sid = tcgCardSetId(c);
          var info = sid ? tcgSetInfoCache[sid] : null;
          return {
            id: c.id, localId: c.localId, name: c.name, image: c.image,
            set: sid ? { id: sid, name: (info && info.name) || sid } : null,
            illustrator: def.artist,
            releaseDate: info ? info.releaseDate : null
          };
        });
      });
    });
  }

  // TCGdex tiene las 30 cartas de "30th-c" pero sin escaneos. Limitless sí (30C_CC1..CC30),
  // en otro orden que TCGdex, así que se asocian por nombre (el orden de TCGdex ya cambió una vez).
  var CLASSIC_30_CC = { pikachu:1, charizard:2, misty:3, erikasjigglypuff:4, sneasel:5, shiningcelebi:6, lugia:7, delcatty:8, darktyranitar:9, scizorex:10, metagross:11, palkia:12, uxie:13, crobatg:14, gengar:15, darkraicresselialegend:16, n:18, rayquazaex:19, genesectex:20, mgardevoirex:21, megagardevoirex:21, greninjabreak:22, solgaleogx:23, buzzwolegx:24, pikachuzekromgx:25, zacianv:26, raikou:27, mewvmax:28, arceusvstar:29, magikarp:30 };
  function classic30Images(cards) {
    var darkrai = cards.filter(function(c) { return /darkrai/i.test(c.name || ''); })
      .map(function(c) { return parseInt(String(c.localId || '').replace(/\D/g, ''), 10) || 0; })
      .sort(function(a, b) { return a - b; });
    cards.forEach(function(c) {
      if (c.image) return;
      var norm = String(c.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      var best = '';
      Object.keys(CLASSIC_30_CC).forEach(function(k) { if (norm.indexOf(k) === 0 && k.length > best.length) best = k; });
      if (!best) return;
      var n = CLASSIC_30_CC[best];
      // Las dos mitades de Darkrai & Cresselia LEGEND: la de menor número en TCGdex es la de arriba.
      if (best === 'darkraicresselialegend' && darkrai.length > 1 && (parseInt(String(c.localId || '').replace(/\D/g, ''), 10) || 0) !== darkrai[0]) n = 17;
      c.image = 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpci/30C/30C_CC' + n + '_R_EN_SM.png';
    });
    return cards;
  }

  function fetchCustomSectionCards(def) {
    if (customSectionCardsById[def.id]) return Promise.resolve(customSectionCardsById[def.id]);
    if (customSectionFetchingById[def.id]) return customSectionFetchingById[def.id];
    var cached = loadCustomSectionCache(def);
    if (cached) { customSectionCardsById[def.id] = cached; return Promise.resolve(cached); }

    var promise;
    if (def.mode === 'set') {
      // Un único set: igual de barato que "30 Aniversario", sin reimpresiones que deduplicar
      // dentro del propio set.
      promise = tcgFetchJson('https://api.tcgdex.net/v2/en/sets/' + encodeURIComponent(def.setId))
        .then(function(set) {
          // Se conservan también las cartas sin imagen (sets recientes que TCGdex aún no ilustra):
          // salen con su nombre y número, y cuentan en el total de la colección.
          var cards = (set && Array.isArray(set.cards)) ? set.cards : [];
          var mapped = cards.map(function(c) { return { id: c.id, localId: c.localId, name: c.name, image: c.image, set: { id: def.setId, name: def.setName } }; });
          return def.setId === '30th-c' ? classic30Images(mapped) : mapped;
        })
        .catch(function() { return []; });
    } else if (def.mode === 'artist') {
      // Todas las cartas de un ilustrador, de todos los sets.
      promise = fetchArtistCards(def, true).catch(function() { return []; });
    } else {
      // Varias especies: misma receta que Eevee y evoluciones (búsqueda por nombre + ficha
      // completa de cada carta para el ilustrador + fecha de su set, luego deduplicado por arte).
      promise = Promise.all(
        (def.names || []).map(function(speciesName) {
          return tcgFetchNameVariants('en', speciesName).catch(function() { return []; });
        })
      ).then(function(resultsPerSpecies) {
        var seen = {};
        var merged = [];
        resultsPerSpecies.forEach(function(matches) {
          (Array.isArray(matches) ? matches : []).forEach(function(card) {
            if (!card.image || seen[card.id]) return;
            seen[card.id] = true;
            merged.push(card);
          });
        });
        return Promise.all(merged.map(function(card) {
          return tcgFetchJson('https://api.tcgdex.net/v2/en/cards/' + encodeURIComponent(card.id))
            .catch(function() { return null; })
            .then(function(detail) {
              var setId = tcgCardSetId(card);
              return ensureSetInfo(setId).then(function(setInfo) {
                return {
                  id: card.id, localId: card.localId, name: card.name, image: card.image,
                  set: card.set || (setInfo && setInfo.name ? { id: setId, name: setInfo.name } : null),
                  illustrator: detail ? (detail.illustrator || null) : null,
                  releaseDate: setInfo ? setInfo.releaseDate : null
                };
              });
            });
        }));
      }).then(dedupeCardsByArt).catch(function() { return []; });
    }

    customSectionFetchingById[def.id] = promise.then(function(cards) {
      // Una carga fallida o vacía no se memoriza: si no, [] (que es "truthy") se quedaba fijo
      // hasta recargar la app y ni al cerrar y abrir la sección se volvía a intentar.
      if (cards && cards.length) customSectionCardsById[def.id] = cards;
      delete customSectionFetchingById[def.id];
      saveCustomSectionCache(def, cards);
      return cards;
    });
    return customSectionFetchingById[def.id];
  }

  function sortCustomSectionCards(def, cards) {
    if (def.mode === 'set') {
      return cards.slice().sort(function(a, b) {
        var an = parseInt(String(a.localId || '').replace(/\D/g, ''), 10);
        var bn = parseInt(String(b.localId || '').replace(/\D/g, ''), 10);
        if (isNaN(an)) an = 999999;
        if (isNaN(bn)) bn = 999999;
        return an - bn;
      });
    }
    var names = def.names || [];
    return cards.slice().sort(function(a, b) {
      var an = names.indexOf(a.name.split(' ')[0]);
      var bn = names.indexOf(b.name.split(' ')[0]);
      if (an === -1) an = names.length;
      if (bn === -1) bn = names.length;
      if (an !== bn) return an - bn;
      var aDate = a.releaseDate ? new Date(a.releaseDate).getTime() : Infinity;
      var bDate = b.releaseDate ? new Date(b.releaseDate).getTime() : Infinity;
      var dd = aDate - bDate;
      if (dd) return dd;
      var an2 = parseInt(String(a.localId || '').replace(/\D/g, ''), 10);
      var bn2 = parseInt(String(b.localId || '').replace(/\D/g, ''), 10);
      return (isNaN(an2) ? 999999 : an2) - (isNaN(bn2) ? 999999 : bn2);
    });
  }

  function renderCustomSectionGrid(def, gridEl, statusEl) {
    fetchCustomSectionCards(def).then(function(cards) {
      gridEl.innerHTML = '';
      if (cards.length === 0) {
        gridEl.hidden = true;
        statusEl.hidden = false;
        statusEl.textContent = 'No se pudo cargar esta sección. Inténtalo de nuevo más tarde.';
        return;
      }
      statusEl.hidden = true;
      gridEl.hidden = false;
      sortCustomSectionCards(def, cards).forEach(function(card) {
        var setLabel = card.set ? card.set.name : '';
        gridEl.appendChild(buildTcgCard(card, setLabel, card.name));
      });
    });
  }

  function buildCustomSectionBlock(def) {
    var wrap = document.createElement('div');
    wrap.className = 'tcg-missing-dex';

    var header = document.createElement('div');
    header.className = 'tcg-custom-section-header';

    var expanded = !!customSectionExpandedById[def.id];
    var toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'tcg-missing-dex-toggle';
    toggle.setAttribute('aria-expanded', String(expanded));
    toggle.innerHTML =
      '<span class="tcg-missing-dex-toggle-label">' + shareEscapeHtml(def.label) + '</span>' +
      '<span class="tcg-missing-dex-badge">0</span>' +
      '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="tcg-missing-dex-chevron"><polyline points="6 9 12 15 18 9"/></svg>';
    var badgeEl = toggle.querySelector('.tcg-missing-dex-badge');

    var deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'tcg-custom-section-delete';
    deleteBtn.setAttribute('aria-label', 'Eliminar sección');
    deleteBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>';

    header.appendChild(toggle);
    var listBtn = document.createElement('button');
    listBtn.type = 'button';
    listBtn.className = 'tcg-custom-section-delete';
    listBtn.setAttribute('aria-label', 'Lista de texto de las cartas que me faltan');
    listBtn.title = 'Lista de las que me faltan';
    listBtn.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>';
    listBtn.addEventListener('click', function() { openMissingListPopup(def); });
    header.appendChild(listBtn);
    header.appendChild(deleteBtn);
    wrap.appendChild(header);

    var gridEl = document.createElement('div');
    gridEl.className = 'tcg-grid tcg-missing-dex-grid';
    gridEl.hidden = !expanded;
    wrap.appendChild(gridEl);

    var statusEl = document.createElement('p');
    statusEl.className = 'tcg-missing-dex-empty';
    statusEl.hidden = true;
    wrap.appendChild(statusEl);

    if (expanded) renderCustomSectionGrid(def, gridEl, statusEl);

    toggle.addEventListener('click', function() {
      var expanded = !customSectionExpandedById[def.id];
      customSectionExpandedById[def.id] = expanded;
      toggle.setAttribute('aria-expanded', String(expanded));
      if (!expanded) { gridEl.hidden = true; statusEl.hidden = true; return; }
      renderCustomSectionGrid(def, gridEl, statusEl);
    });

    deleteBtn.addEventListener('click', function() {
      if (!window.confirm('¿Eliminar la sección "' + def.label + '"?')) return;
      customSections = customSections.filter(function(d) { return d.id !== def.id; });
      saveCustomSections();
      try { localStorage.removeItem(customSectionCacheKey(def)); } catch (e) {}
      delete customSectionCardsById[def.id];
      delete customSectionExpandedById[def.id];
      renderAllCustomSections();
    });

    var metaEl = document.createElement('div');
    metaEl.className = 'tcg-section-meta';
    metaEl.hidden = true;
    wrap.insertBefore(metaEl, gridEl);
    fetchCustomSectionCards(def).then(function(cards) {
      var ownedCards = cards.filter(function(c) { return tcgOwned.has(c.id); });
      var ownedCount = ownedCards.length;
      badgeEl.textContent = cards.length ? (ownedCount + '/' + cards.length) : '0';
      if (!cards.length) return;
      var value = 0, known = 0;
      ownedCards.forEach(function(c) {
        var pc = huchaPriceCache[c.id];
        if (pc && typeof pc.price === 'number') { value += pc.price * tcgQuantityOf(c.id); known++; }
      });
      var pct = Math.round(ownedCount / cards.length * 100);
      metaEl.innerHTML = '<span class="tcg-section-progress"><span class="tcg-section-progress-fill" style="display:block;width:' + pct + '%"></span></span>' +
        '<span>' + pct + '%' + (known ? ' · ' + formatEuro(value) : '') + '</span>';
      metaEl.hidden = false;
      metaEl.title = 'Ver cartas de ' + def.label;
      metaEl.onclick = function() {
        if (!customSectionExpandedById[def.id]) {
          customSectionExpandedById[def.id] = true;
          toggle.setAttribute('aria-expanded', 'true');
          renderCustomSectionGrid(def, gridEl, statusEl);
        } else {
          gridEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      };
    });

    return wrap;
  }

  function renderAllCustomSections() {
    customSectionsContainer.innerHTML = '';
    customSections.forEach(function(def) {
      customSectionsContainer.appendChild(buildCustomSectionBlock(def));
    });
  }

  // ---------- Popup "Crear sección" ----------
  function openCustomSectionPopup() {
    customSectionLabelInput.value = '';
    customSectionNamesInput.value = '';
    customSectionSetSearchInput.value = '';
    customSectionSetListEl.innerHTML = '';
    customSectionSetStatusEl.hidden = true;
    customSectionFormStatusEl.hidden = true;
    customSectionChosenSet = null;
    customSectionArtistSearchInput.value = '';
    customSectionArtistListEl.innerHTML = '';
    customSectionArtistStatusEl.hidden = true;
    customSectionChosenArtist = null;
    setCustomSectionMode('names');
    customSectionPopup.hidden = false;
    requestAnimationFrame(function() { customSectionPopup.classList.add('is-open'); });
  }
  function closeCustomSectionPopup() {
    customSectionPopup.classList.remove('is-open');
    setTimeout(function() { customSectionPopup.hidden = true; }, 250);
  }

  customSectionCreateBtn.addEventListener('click', openCustomSectionPopup);
  customSectionCloseBtn.addEventListener('click', closeCustomSectionPopup);
  customSectionBackdrop.addEventListener('click', closeCustomSectionPopup);

  function setCustomSectionMode(mode) {
    customSectionModeNamesBtn.classList.toggle('is-active', mode === 'names');
    customSectionModeSetBtn.classList.toggle('is-active', mode === 'set');
    customSectionModeArtistBtn.classList.toggle('is-active', mode === 'artist');
    customSectionNamesStep.hidden = mode !== 'names';
    customSectionSetStep.hidden = mode !== 'set';
    customSectionArtistStep.hidden = mode !== 'artist';
  }
  customSectionModeNamesBtn.addEventListener('click', function() { setCustomSectionMode('names'); });
  customSectionModeSetBtn.addEventListener('click', function() { setCustomSectionMode('set'); });
  customSectionModeArtistBtn.addEventListener('click', function() { setCustomSectionMode('artist'); });

  // Lista de ilustradores del catálogo (solo nombres, ligera): se guarda una semana.
  var TCG_ILLUSTRATORS_KEY = 'pokecheck_illustrators_v1';
  var illustratorsCache = null;
  function fetchAllIllustrators() {
    if (illustratorsCache) return Promise.resolve(illustratorsCache);
    try {
      var raw = localStorage.getItem(TCG_ILLUSTRATORS_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && Date.now() - parsed.ts < 7 * 24 * 60 * 60 * 1000 && Array.isArray(parsed.names) && parsed.names.length > 0) {
          illustratorsCache = parsed.names;
          return Promise.resolve(illustratorsCache);
        }
      }
    } catch (e) {}
    return tcgFetchJson('https://api.tcgdex.net/v2/en/illustrators').then(function(list) {
      var names = (Array.isArray(list) ? list : []).map(function(x) {
        return typeof x === 'string' ? x : ((x && (x.name || x.id)) || '');
      }).filter(Boolean);
      if (!names.length) return [];
      illustratorsCache = names;
      try { localStorage.setItem(TCG_ILLUSTRATORS_KEY, JSON.stringify({ ts: Date.now(), names: names })); } catch (e) {}
      return names;
    }).catch(function() { return []; });
  }

  customSectionArtistSearchBtn.addEventListener('click', function() {
    var norm = function(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); };
    var query = norm(customSectionArtistSearchInput.value.trim());
    if (!query) return;
    var words = query.split(/[^a-z0-9]+/).filter(Boolean);
    if (words.length === 0) words = [query];
    customSectionChosenArtist = null;
    customSectionArtistListEl.innerHTML = '';
    customSectionArtistStatusEl.hidden = false;
    customSectionArtistStatusEl.className = 'tcg-add-status';
    customSectionArtistStatusEl.textContent = 'Buscando\u2026';
    fetchAllIllustrators().then(function(names) {
      if (!names.length) {
        customSectionArtistStatusEl.textContent = 'No se pudo cargar la lista de ilustradores. Puedes crear la sección con el nombre tal como lo has escrito.';
        return;
      }
      var matches = names.filter(function(n) {
        var hay = norm(n);
        return words.every(function(w) { return hay.indexOf(w) !== -1; });
      }).slice(0, 30);
      if (matches.length === 0) {
        customSectionArtistStatusEl.textContent = 'No se encontraron ilustradores con ese nombre.';
        return;
      }
      customSectionArtistStatusEl.hidden = true;
      matches.forEach(function(n) {
        var row = document.createElement('button');
        row.type = 'button';
        row.className = 'tcg-add-match-row';
        row.innerHTML = '<span><span class="tcg-add-match-name">' + shareEscapeHtml(n) + '</span></span>';
        row.addEventListener('click', function() {
          customSectionChosenArtist = n;
          customSectionArtistListEl.querySelectorAll('.tcg-add-match-row').forEach(function(r) { r.style.borderColor = ''; });
          row.style.borderColor = 'var(--accent)';
          customSectionArtistStatusEl.hidden = false;
          customSectionArtistStatusEl.className = 'tcg-add-status';
          customSectionArtistStatusEl.textContent = 'Ilustrador elegido: ' + n;
        });
        customSectionArtistListEl.appendChild(row);
      });
    }).catch(function() {
      customSectionArtistStatusEl.textContent = 'No se pudo buscar. Inténtalo de nuevo.';
    });
  });

  // Caché larga (no caduca) de la lista completa de sets del catálogo, para no volver a
  // pedirla en cada búsqueda: es una lista de texto (sin imágenes), ligera incluso entera.
  var TCG_ALL_SETS_CACHE_KEY = 'pokecheck_all_sets_v3';
  var TCG_ALL_SETS_TTL_MS = 24 * 60 * 60 * 1000; // la lista de sets se renueva a diario para ver lanzamientos nuevos
  var allSetsCache = null;
  function fetchAllSets() {
    if (allSetsCache) return Promise.resolve(allSetsCache);
    try {
      var raw = localStorage.getItem(TCG_ALL_SETS_CACHE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && Date.now() - parsed.ts < TCG_ALL_SETS_TTL_MS && Array.isArray(parsed.sets) && parsed.sets.length > 0) {
          allSetsCache = parsed.sets;
          return Promise.resolve(allSetsCache);
        }
      }
    } catch (e) {}
    return Promise.all([
      tcgFetchJson('https://api.tcgdex.net/v2/en/sets'),
      tcgFetchJson('https://api.tcgdex.net/v2/es/sets').catch(function() { return []; })
    ]).then(function(res) {
      var en = Array.isArray(res[0]) ? res[0] : [];
      var esById = {};
      (Array.isArray(res[1]) ? res[1] : []).forEach(function(x) { if (x && x.id) esById[x.id] = x.name; });
      allSetsCache = en.map(function(x) { x.nameEs = esById[x.id] || ''; return x; });
      if (allSetsCache.length === 0) { allSetsCache = null; return []; }
      try { localStorage.setItem(TCG_ALL_SETS_CACHE_KEY, JSON.stringify({ ts: Date.now(), sets: allSetsCache })); } catch (e) {}
      return allSetsCache;
    }).catch(function() { return []; });
  }

  customSectionSetSearchBtn.addEventListener('click', function() {
    var norm = function(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); };
    var query = norm(customSectionSetSearchInput.value.trim());
    if (!query) return;
    var STOP = { de:1, del:1, en:1, la:1, el:1, las:1, los:1, y:1, of:1, the:1, and:1, in:1 };
    var words = query.split(/[^a-z0-9]+/).filter(function(w) { return w && !STOP[w]; });
    if (words.length === 0) words = [query];
    customSectionChosenSet = null;
    customSectionSetListEl.innerHTML = '';
    customSectionSetStatusEl.hidden = false;
    customSectionSetStatusEl.className = 'tcg-add-status';
    customSectionSetStatusEl.textContent = 'Buscando\u2026';
    fetchAllSets().then(function(sets) {
      var matches = sets.filter(function(s) {
        var hay = norm(s.name) + ' ' + norm(s.nameEs);
        return words.every(function(w) { return hay.indexOf(w) !== -1; });
      }).slice(0, 20);
      if (matches.length === 0) {
        customSectionSetStatusEl.textContent = 'No se encontraron sets con ese nombre.';
        return;
      }
      customSectionSetStatusEl.hidden = true;
      matches.forEach(function(s) {
        var row = document.createElement('button');
        row.type = 'button';
        row.className = 'tcg-add-match-row';
        row.innerHTML =
          (s.logo ? '<img src="' + s.logo + '.png" alt="" referrerpolicy="no-referrer" style="object-fit:contain;background:var(--surface);padding:3px;">' : '<span class="ph"></span>') +
          '<span><span class="tcg-add-match-name">' + shareEscapeHtml(s.name) + '</span>' + (s.nameEs && s.nameEs !== s.name ? '<div class="tcg-add-match-meta">' + shareEscapeHtml(s.nameEs) + '</div>' : '') + '</span>';
        row.addEventListener('click', function() {
          customSectionChosenSet = { id: s.id, name: s.name };
          customSectionSetListEl.querySelectorAll('.tcg-add-match-row').forEach(function(r) { r.style.borderColor = ''; });
          row.style.borderColor = 'var(--accent)';
          customSectionSetStatusEl.hidden = false;
          customSectionSetStatusEl.className = 'tcg-add-status';
          customSectionSetStatusEl.textContent = 'Set elegido: ' + s.name;
        });
        customSectionSetListEl.appendChild(row);
      });
    }).catch(function() {
      customSectionSetStatusEl.textContent = 'No se pudo buscar. Inténtalo de nuevo.';
    });
  });

  customSectionSubmitBtn.addEventListener('click', function() {
    var label = customSectionLabelInput.value.trim();
    var artistName = customSectionModeArtistBtn.classList.contains('is-active') ? (customSectionChosenArtist || customSectionArtistSearchInput.value.trim()) : '';
    if (!label && artistName) label = artistName;
    if (!label) {
      customSectionFormStatusEl.hidden = false;
      customSectionFormStatusEl.className = 'tcg-add-status is-error';
      customSectionFormStatusEl.textContent = 'Ponle un nombre a la sección.';
      return;
    }
    var isSetMode = customSectionModeSetBtn.classList.contains('is-active');
    var def = { id: 'custom-' + Date.now(), label: label };
    if (isSetMode) {
      if (!customSectionChosenSet) {
        customSectionFormStatusEl.hidden = false;
        customSectionFormStatusEl.className = 'tcg-add-status is-error';
        customSectionFormStatusEl.textContent = 'Busca y elige un set primero.';
        return;
      }
      def.mode = 'set';
      def.setId = customSectionChosenSet.id;
      def.setName = customSectionChosenSet.name;
    } else if (customSectionModeArtistBtn.classList.contains('is-active')) {
      if (!artistName) {
        customSectionFormStatusEl.hidden = false;
        customSectionFormStatusEl.className = 'tcg-add-status is-error';
        customSectionFormStatusEl.textContent = 'Busca y elige un ilustrador primero.';
        return;
      }
      def.mode = 'artist';
      def.artist = artistName;
    } else {
      var names = customSectionNamesInput.value.split(',').map(function(n) { return n.trim(); }).filter(Boolean);
      if (names.length === 0) {
        customSectionFormStatusEl.hidden = false;
        customSectionFormStatusEl.className = 'tcg-add-status is-error';
        customSectionFormStatusEl.textContent = 'Escribe al menos un nombre.';
        return;
      }
      def.mode = 'names';
      def.names = names;
    }
    customSections.push(def);
    saveCustomSections();
    renderAllCustomSections();
    closeCustomSectionPopup();
  });

  function showBackupStatus(msg, isError) {
    backupStatusEl.textContent = msg;
    backupStatusEl.classList.toggle('is-error', !!isError);
    backupStatusEl.hidden = false;
  }

  function exportBackup() {
    var payload = {
      v: 1,
      exportedAt: new Date().toISOString(),
      owned: Array.from(owned),
      tcgOwned: Array.from(tcgOwned),
      tcgOwnedMeta: tcgOwnedMeta,
      tcgSaved: Array.from(tcgSaved),
      tcgSavedMeta: tcgSavedMeta,
      tcgPinned: Array.from(tcgPinned),
      tcgCustom: tcgCustom,
      tcgLang: tcgLang,
      huchaHistory: huchaHistory,
      tcgQuantities: tcgQuantities,
      tcgPricePaid: tcgPricePaid,
      tcgCopies: tcgCopies,
      tcgImageOverrides: tcgImageOverrides,
      tcgImageBlocked: tcgImageBlocked,
      tcgCardmarketUrls: tcgCardmarketUrls,
      tcgWishlist: Array.from(typeof tcgWishlist !== 'undefined' && tcgWishlist ? tcgWishlist : []),
      shopFollow: shopFollow,
      shopTargets: shopTargets,
      shopAlertSeen: shopAlertSeen,
      shopReleasesUser: shopReleasesUser,
      shopStoresCustom: shopStoresCustom
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    var date = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = 'mi-pokedex-backup-' + date + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
    showBackupStatus('Copia exportada correctamente.');
  }

  function importBackupFile(file, skipConfirm) {
    if (!skipConfirm && !window.confirm('Importar una copia reemplazará los datos guardados en este dispositivo. ¿Quieres continuar?')) return;
    var reader = new FileReader();
    reader.onload = function() {
      var data;
      try {
        data = JSON.parse(reader.result);
      } catch (e) {
        showBackupStatus('El archivo no es una copia de seguridad válida.', true);
        return;
      }
      if (!data || typeof data !== 'object') {
        showBackupStatus('El archivo no es una copia de seguridad válida.', true);
        return;
      }
      var importedOwned = Array.isArray(data.owned) ? data.owned : [];
      var importedTcgOwned = Array.isArray(data.tcgOwned) ? data.tcgOwned : [];
      var importedTcgSaved = Array.isArray(data.tcgSaved) ? data.tcgSaved : [];

      owned = new Set(importedOwned.map(Number));
      tcgOwned = new Set(importedTcgOwned);
      tcgOwnedMeta = (data.tcgOwnedMeta && typeof data.tcgOwnedMeta === 'object') ? data.tcgOwnedMeta : {};
      tcgCopies = tcgSanitizeCopies(data.tcgCopies);
      saveTcgCopies();
      tcgSaved = new Set(importedTcgSaved);
      tcgSavedMeta = (data.tcgSavedMeta && typeof data.tcgSavedMeta === 'object') ? data.tcgSavedMeta : {};
      tcgCustom = (data.tcgCustom && typeof data.tcgCustom === 'object') ? data.tcgCustom : {};
      tcgPinned = new Set(Array.isArray(data.tcgPinned) ? data.tcgPinned : []);
      saveTcgPinned();
      if (Array.isArray(data.huchaHistory)) { huchaHistory = data.huchaHistory; saveHuchaHistory(); }
      if (data.tcgQuantities && typeof data.tcgQuantities === 'object') { tcgQuantities = data.tcgQuantities; saveTcgQuantities(); }
      if (data.tcgPricePaid && typeof data.tcgPricePaid === 'object') { tcgPricePaid = data.tcgPricePaid; saveTcgPricePaid(); }
      if (data.tcgImageOverrides && typeof data.tcgImageOverrides === 'object') { tcgImageOverrides = data.tcgImageOverrides; saveTcgImageOverrides(); }
      if (data.tcgImageBlocked && typeof data.tcgImageBlocked === 'object') { tcgImageBlocked = data.tcgImageBlocked; saveTcgImageBlocked(); }
      if (data.tcgCardmarketUrls && typeof data.tcgCardmarketUrls === 'object') { tcgCardmarketUrls = data.tcgCardmarketUrls; saveTcgCardmarketUrls(); }
      if (Array.isArray(data.tcgWishlist)) { tcgWishlist = new Set(data.tcgWishlist); try { localStorage.setItem('pokecheck_tcg_wishlist_v1', JSON.stringify(data.tcgWishlist)); } catch (e) {} }
      if (data.shopFollow && typeof data.shopFollow === 'object') { shopFollow = data.shopFollow; shopSave(); }
      if (data.shopTargets && typeof data.shopTargets === 'object') { shopTargets = data.shopTargets; shopAlerted = {}; if (data.shopAlertSeen && typeof data.shopAlertSeen === 'object') shopAlertSeen = data.shopAlertSeen; shopSave(); }
      if (Array.isArray(data.shopReleasesUser)) { shopReleasesUser = data.shopReleasesUser; saveShopReleasesUser(); renderShopReleases(); }
      if (Array.isArray(data.shopStoresCustom)) { shopStoresCustom = data.shopStoresCustom.filter(shopStoreValid); saveShopStoresCustom(); renderReleaseCustom(); }
      saveOwned();
      saveTcgOwned();
      saveTcgOwnedMeta();
      saveTcgSaved();
      saveTcgSavedMeta();
      saveTcgCustom();
      if (data.tcgLang && tcgLangEntry(data.tcgLang)) {
        tcgLang = data.tcgLang;
        saveTcgLang();
        updateTcgLangButton();
      }

      // Refresca lo que est\u00e9 visible ahora mismo
      gensContainer.querySelectorAll('.gen-section').forEach(function(section) {
        section.querySelectorAll('.poke-card').forEach(function(card) {
          setCardOwned(card, owned.has(Number(card.dataset.id)));
        });
        updateSectionCount(section);
      });
      updateOverallCount();
      if (missingOnly) applyFilters();
      if (tcgLastResults) renderTcgResults(tcgLastResults.cards, tcgRequestId, tcgLastResults.name, tcgLastResults.totalMatched, tcgLastResults.englishName);

      showBackupStatus('Copia importada: ' + owned.size + ' Pokémon y ' + tcgOwned.size + ' cartas.');
    };
    reader.onerror = function() {
      showBackupStatus('No se pudo leer el archivo.', true);
    };
    reader.readAsText(file);
  }

  // ---------- Sincronización cifrada entre dispositivos ----------
  var COLLECTION_SYNC_URL = 'https://pokedex-avisos.danicrevi95.workers.dev/collection';
  var COLLECTION_TOKEN_KEY = 'pokecheck_collection_sync_token_v1';
  var COLLECTION_VERSION_KEY = 'pokecheck_collection_sync_version_v1';
  function collectionSyncStatus(text, isError) {
    if (!collectionSyncStatusEl) return;
    collectionSyncStatusEl.textContent = text || '';
    collectionSyncStatusEl.classList.toggle('is-error', !!isError);
    collectionSyncStatusEl.hidden = !text;
  }
  function collectionTokenBytes(token) {
    var raw = atob(token.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - token.length % 4) % 4));
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  function collectionRandomToken() {
    var bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    var raw = '';
    bytes.forEach(function(b) { raw += String.fromCharCode(b); });
    return btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }
  async function collectionEncrypt(value, token) {
    var key = await crypto.subtle.importKey('raw', collectionTokenBytes(token), { name: 'AES-GCM' }, false, ['encrypt']);
    var iv = crypto.getRandomValues(new Uint8Array(12));
    var data = new TextEncoder().encode(JSON.stringify(value));
    var encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, data));
    var all = new Uint8Array(iv.length + encrypted.length); all.set(iv); all.set(encrypted, iv.length);
    var raw = ''; all.forEach(function(b) { raw += String.fromCharCode(b); });
    return btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }
  async function collectionDecrypt(value, token) {
    var raw = atob(value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4));
    var all = new Uint8Array(raw.length); for (var i = 0; i < raw.length; i++) all[i] = raw.charCodeAt(i);
    var key = await crypto.subtle.importKey('raw', collectionTokenBytes(token), { name: 'AES-GCM' }, false, ['decrypt']);
    var plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, key, all.slice(12));
    return JSON.parse(new TextDecoder().decode(plain));
  }
  function collectionPayload() {
    return { v: 1, exportedAt: new Date().toISOString(), owned: Array.from(owned), tcgOwned: Array.from(tcgOwned), tcgOwnedMeta: tcgOwnedMeta, tcgSaved: Array.from(tcgSaved), tcgSavedMeta: tcgSavedMeta, tcgPinned: Array.from(tcgPinned), tcgCustom: tcgCustom, tcgLang: tcgLang, huchaHistory: huchaHistory, tcgQuantities: tcgQuantities, tcgPricePaid: tcgPricePaid, tcgCopies: tcgCopies, tcgImageOverrides: tcgImageOverrides, tcgImageBlocked: tcgImageBlocked, tcgCardmarketUrls: tcgCardmarketUrls, tcgWishlist: Array.from(typeof tcgWishlist !== 'undefined' && tcgWishlist ? tcgWishlist : []), shopFollow: shopFollow, shopTargets: shopTargets, shopAlertSeen: shopAlertSeen, shopReleasesUser: shopReleasesUser, shopStoresCustom: shopStoresCustom };
  }
  function collectionToken() { return String(collectionSyncTokenEl && collectionSyncTokenEl.value || '').trim(); }
  function collectionHeaders(token) { return { 'content-type': 'application/json', 'x-collection-token': token }; }
  function collectionRequest(method, token, body) {
    return fetch(COLLECTION_SYNC_URL, { method: method, headers: collectionHeaders(token), body: body == null ? undefined : JSON.stringify(body), cache: 'no-store' }).then(function(res) { return res.json().catch(function() { return {}; }).then(function(data) { if (!res.ok) { var e = new Error(data.error || 'Error de sincronización'); e.data = data; e.status = res.status; throw e; } return data; }); });
  }
  function collectionSaveToken(token) { try { localStorage.setItem(COLLECTION_TOKEN_KEY, token); } catch (e) {} }
  function collectionSaveVersion(version) { try { localStorage.setItem(COLLECTION_VERSION_KEY, String(version || 0)); } catch (e) {} }
  function collectionLocalVersion() { try { return Number(localStorage.getItem(COLLECTION_VERSION_KEY) || 0); } catch (e) { return 0; } }
  var collectionLastHash = '';
  async function collectionHash() {
    var stable = collectionPayload(); delete stable.exportedAt;
    var bytes = new TextEncoder().encode(JSON.stringify(stable));
    var digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest)).map(function(b) { return b.toString(16).padStart(2, '0'); }).join('');
  }
  async function collectionDownload() {
    var token = collectionToken();
    if (!/^[A-Za-z0-9_-]{40,80}$/.test(token)) { collectionSyncStatus('Genera o pega un código válido primero.', true); return; }
    collectionSyncStatus('Descargando colección…', false);
    try {
      var remote = await collectionRequest('GET', token);
      if (!remote.payload) { collectionSyncStatus('No hay ninguna colección guardada con ese código.', true); return; }
      var data = await collectionDecrypt(remote.payload, token);
      if (!window.confirm('La colección remota reemplazará los datos de este dispositivo. ¿Continuar?')) { collectionSyncStatus('Descarga cancelada.', false); return; }
      importBackupFile(new Blob([JSON.stringify(data)], { type: 'application/json' }), true);
      collectionSaveVersion(remote.version);
      collectionLastHash = await collectionHash();
      collectionSyncStatus('Colección descargada correctamente.', false);
    } catch (e) { collectionSyncStatus(e.status === 401 ? 'Código incorrecto o caducado.' : (e.message || 'No se pudo descargar la colección.'), true); }
  }
  async function collectionUpload(isAutomatic) {
    var token = collectionToken();
    if (!/^[A-Za-z0-9_-]{40,80}$/.test(token)) { collectionSyncStatus('Genera o pega un código válido primero.', true); return; }
    if (!isAutomatic) collectionSyncStatus('Cifrando y subiendo colección…', false);
    try {
      var remote = await collectionRequest('GET', token);
      var baseVersion = collectionLocalVersion();
      if (remote.version && remote.version !== baseVersion) { collectionSyncStatus('Hay cambios más recientes en la nube. Descarga primero para evitar sobrescribirlos.', true); return; }
      var version = Date.now();
      var encrypted = await collectionEncrypt(collectionPayload(), token);
      await collectionRequest('PUT', token, { version: version, baseVersion: remote.version || 0, payload: encrypted });
      collectionSaveVersion(version);
      collectionLastHash = await collectionHash();
      collectionSyncStatus(isAutomatic ? 'Sincronización automática completada.' : 'Colección subida y cifrada correctamente.', false);
    } catch (e) { collectionSyncStatus(e.status === 409 ? 'Conflicto detectado: descarga primero la versión más reciente.' : (e.message || 'No se pudo subir la colección.'), true); }
  }
  async function collectionDeleteRemote() {
    var token = collectionToken();
    if (!/^[A-Za-z0-9_-]{40,80}$/.test(token)) { collectionSyncStatus('Genera o pega un código válido primero.', true); return; }
    if (!window.confirm('Se borrará la copia cifrada de Cloudflare y no podrá recuperarse. ¿Continuar?')) return;
    try { await collectionRequest('DELETE', token); collectionSaveVersion(0); collectionLastHash = ''; collectionSyncStatus('Copia remota borrada.', false); }
    catch (e) { collectionSyncStatus(e.message || 'No se pudo borrar la copia remota.', true); }
  }
  var collectionAutoTimer = null;
  function startCollectionAutoSync() {
    clearInterval(collectionAutoTimer);
    if (!collectionToken()) return;
    collectionAutoTimer = setInterval(function() {
      collectionHash().then(function(hash) {
        if (collectionLastHash && hash !== collectionLastHash) return collectionUpload(true);
        if (!collectionLastHash) collectionLastHash = hash;
      }).catch(function() {});
    }, 60000);
  }
  (function initCollectionSync() {
    var saved = ''; try { saved = localStorage.getItem(COLLECTION_TOKEN_KEY) || ''; } catch (e) {}
    if (collectionSyncTokenEl) collectionSyncTokenEl.value = saved;
    if (collectionSyncCreateBtn) collectionSyncCreateBtn.addEventListener('click', function() { var token = collectionRandomToken(); collectionSyncTokenEl.value = token; collectionSaveToken(token); collectionSaveVersion(0); collectionLastHash = ''; startCollectionAutoSync(); collectionSyncStatus('Código generado. Guárdalo en un lugar seguro y úsalo en el otro dispositivo.', false); });
    if (collectionSyncTokenEl) collectionSyncTokenEl.addEventListener('change', function() { collectionSaveToken(collectionToken()); collectionSaveVersion(0); collectionLastHash = ''; startCollectionAutoSync(); collectionSyncStatus('Código guardado en este dispositivo.', false); });
    if (collectionSyncCopyBtn) collectionSyncCopyBtn.addEventListener('click', function() { var token = collectionToken(); if (!token) { collectionSyncStatus('Genera o pega un código primero.', true); return; } (navigator.clipboard ? navigator.clipboard.writeText(token) : Promise.reject()).then(function() { collectionSyncStatus('Código copiado.', false); }).catch(function() { collectionSyncStatus('No se pudo copiar automáticamente; selecciónalo y cópialo.', true); }); });
    if (collectionSyncDownloadBtn) collectionSyncDownloadBtn.addEventListener('click', collectionDownload);
    if (collectionSyncUploadBtn) collectionSyncUploadBtn.addEventListener('click', function() { collectionUpload(false); });
    if (collectionSyncDeleteBtn) collectionSyncDeleteBtn.addEventListener('click', collectionDeleteRemote);
    startCollectionAutoSync();
  })();

  backupBtn.addEventListener('click', function() {
    closeSettingsPopup();
    setTimeout(openBackupPopup, 260);
  });
  backupBackdrop.addEventListener('click', closeBackupPopup);
  backupClose.addEventListener('click', closeBackupPopup);
  document.addEventListener('keydown', function(e) {
    if (e.key !== 'Escape') return;
    if (aiPopupOpen()) return closeAiPopup();
    if (summaryPopup && !summaryPopup.hidden) return closeDailySummary();
    if (backupPopup && !backupPopup.hidden) return closeBackupPopup();
    if (settingsPopup && !settingsPopup.hidden) return closeSettingsPopup();
  });
  if (statsBtn) statsBtn.addEventListener('click', openStatsPopup);
  statsBackdrop.addEventListener('click', closeStatsPopup);
  statsClose.addEventListener('click', closeStatsPopup);
  huchaRefreshBtn.addEventListener('click', function() { refreshHuchaPrices(true); });
  if (cardmarketBtn) cardmarketBtn.addEventListener('click', openCardmarketPopup);
  cardmarketBackdrop.addEventListener('click', closeCardmarketPopup);
  cardmarketClose.addEventListener('click', closeCardmarketPopup);
  settingsBtn.addEventListener('click', openSettingsPopup);
  settingsBackdrop.addEventListener('click', closeSettingsPopup);
  settingsClose.addEventListener('click', closeSettingsPopup);
  var tradeRecoveryCode = document.getElementById('trade-recovery-code');
  var tradeRecoveryBtn = document.getElementById('trade-recovery-btn');
  var tradeRecoveryStatus = document.getElementById('trade-recovery-status');
  if (tradeRecoveryBtn) tradeRecoveryBtn.addEventListener('click', function() {
    recoverLegacyTradeProfile(tradeRecoveryCode && tradeRecoveryCode.value, tradeRecoveryStatus);
  });
  if (tradeRecoveryCode) tradeRecoveryCode.addEventListener('keydown', function(e) {
    if (e.key === 'Enter') recoverLegacyTradeProfile(tradeRecoveryCode.value, tradeRecoveryStatus);
  });
  settingsApiKeyInput.addEventListener('change', function() {
    aiWorkerEnabled = settingsApiKeyInput.value.trim();
    try { localStorage.setItem(AI_WORKER_ENABLED_KEY, aiWorkerEnabled); } catch (e) {}
    settingsApiKeyStatus.hidden = false;
    settingsApiKeyStatus.textContent = aiWorkerEnabled ? 'Servicio de IA configurado en este dispositivo.' : 'Servicio de IA desactivado.';
    setTimeout(function() { settingsApiKeyStatus.hidden = true; }, 2500);
  });

  function renderDailySummary() {
    if (!summaryBody) return;
    var rows = [], cutoff = Date.now() - 24 * 60 * 60 * 1000;
    var personal = [];
    var collectionStats = typeof computeHuchaTotal === 'function' ? computeHuchaTotal() : null;
    if (collectionStats && collectionStats.ownedCount) {
      if (collectionStats.known) personal.push('Tu colección ronda los ' + formatEuro(collectionStats.total) + ', con precio conocido para ' + collectionStats.known + ' de tus ' + collectionStats.ownedCount + ' cartas.');
      else personal.push('Tienes ' + collectionStats.ownedCount + ' cartas en tu colección; todavía faltan precios para poder valorar el conjunto.');
      if (Array.isArray(huchaHistory) && huchaHistory.length > 1) {
        var latest = huchaHistory[huchaHistory.length - 1], previous = huchaHistory[huchaHistory.length - 2];
        var valueDiff = Number(latest.total) - Number(previous.total);
        if (isFinite(valueDiff) && Math.abs(valueDiff) >= 0.01) personal.push('Desde el último registro, tu colección ' + (valueDiff > 0 ? 'ha ganado ' : 'ha bajado ') + formatEuro(Math.abs(valueDiff)) + '.');
      }
    }
    var followedChanges = [];
    if (typeof shopTrackedItems === 'function' && typeof shopInfo === 'function') {
      shopTrackedItems().forEach(function(it) {
        var info = shopInfo(it.id);
        if (info && typeof info.pct === 'number' && typeof info.price === 'number') followedChanges.push({ name: it.name, price: info.price, pct: info.pct });
      });
      followedChanges.sort(function(a,b) { return Math.abs(b.pct) - Math.abs(a.pct); });
      if (followedChanges.length) {
        var biggest = followedChanges[0];
        personal.push('De lo que sigues, lo que más se ha movido es ' + biggest.name + ': ' + (biggest.pct < 0 ? 'ha bajado' : 'ha subido') + ' un ' + Math.abs(Math.round(biggest.pct * 100)) + '%, hasta ' + formatEuro(biggest.price) + '.');
      } else if (typeof shopTrackedItems === 'function' && shopTrackedItems().length) personal.push('Estás siguiendo ' + shopTrackedItems().length + ' cartas o productos; todavía no hay una variación reciente que destacar.');
    }
    if (summaryIntro) summaryIntro.textContent = personal.length ? personal.join(' ') : 'Aún no hay suficientes datos personales para comparar valores; aquí tienes las novedades disponibles.';
    Object.keys(huchaPriceCache || {}).forEach(function(id) {
      var c = huchaPriceCache[id], meta = tcgOwnedMeta[id] || tcgSavedMeta[id];
      if (!c || !c.at || c.at < cutoff || typeof c.price !== 'number' || typeof c.prevPrice !== 'number' || c.prevPrice === c.price) return;
      var pct = (c.price - c.prevPrice) / c.prevPrice;
      rows.push({ name: meta ? formatName(tcgMetaSlug(meta) || '') : id, from: c.prevPrice, to: c.price, pct: pct });
    });
    rows.sort(function(a,b){ return Math.abs(b.pct) - Math.abs(a.pct); });
    followedChanges.slice(0, 4).forEach(function(r) { rows.push({ name: r.name, from: null, to: r.price, pct: r.pct, followed: true }); });
    var releases = typeof shopReleasesAll === 'function' ? shopReleasesAll().filter(function(r) {
      var t = new Date(String(r.d) + 'T00:00:00').getTime();
      return t >= Date.now() - 24 * 60 * 60 * 1000 && t <= Date.now() + 24 * 60 * 60 * 1000;
    }) : [];
    var html = rows.slice(0, 8).map(function(r) {
      var movement = r.followed ? ((r.pct < 0 ? 'Ha bajado' : 'Ha subido') + ' un ' + Math.abs(Math.round(r.pct * 100)) + '% · ahora ' + formatEuro(r.to)) : (formatEuro(r.from) + ' → ' + formatEuro(r.to) + ' (' + Math.round(r.pct * 100) + '%)');
      return '<div class="daily-summary-row ' + (r.pct < 0 ? 'daily-summary-down' : 'daily-summary-up') + '"><strong>' + shareEscapeHtml(r.name) + '</strong><span>' + movement + '</span></div>';
    });
    releases.forEach(function(r){ html.push('<div class="daily-summary-row"><strong>' + shareEscapeHtml(r.n) + '</strong><span>Sale ' + shareEscapeHtml(r.d) + '</span></div>'); });
    summaryBody.innerHTML = html.length ? html.join('') : '<p class="stats-empty">No hay cambios relevantes ni lanzamientos en este periodo.</p>';
  }
  function openDailySummary() {
    if (!summaryPopup) return;
    renderDailySummary();
    summaryPopup.hidden = false;
    if (typeof pushConfigured === 'function' && pushConfigured() && typeof pushRequest === 'function') {
      pushRequest('/summary', 'GET').then(function(data) {
        var remote = data && Array.isArray(data.changes) ? data.changes.slice(0, 8) : [];
        if (!remote.length) return;
        summaryBody.insertAdjacentHTML('afterbegin', remote.map(function(r) {
          var pct = r.from ? (r.to-r.from)/r.from : 0;
          return '<div class="daily-summary-row ' + (pct < 0 ? 'daily-summary-down' : 'daily-summary-up') + '"><strong>' + shareEscapeHtml(r.name || r.id) + '</strong><span>' + formatEuro(r.from) + ' → ' + formatEuro(r.to) + ' (' + Math.round(pct * 100) + '%)</span></div>';
        }).join(''));
      }).catch(function(){});
    }
  }
  function closeDailySummary() { if (summaryPopup) summaryPopup.hidden = true; }
  if (summaryBtn) summaryBtn.addEventListener('click', openDailySummary);
  if (summaryClose) summaryClose.addEventListener('click', closeDailySummary);
  if (summaryRefresh) summaryRefresh.addEventListener('click', renderDailySummary);
  if (summaryPopup) summaryPopup.addEventListener('click', function(e) { if (e.target === summaryPopup) closeDailySummary(); });
  try {
    if (localStorage.getItem('pokecheck_daily_summary_seen_v1') !== '1') {
      setTimeout(function(){ openDailySummary(); try { localStorage.setItem('pokecheck_daily_summary_seen_v1', '1'); } catch(e){} }, 1400);
    }
  } catch(e) {}

  function updatePriceAlertsBtn() {
    priceAlertsLabelEl.textContent = 'Avisos de bajada de precio: ' + (priceAlertsEnabled ? 'activados' : 'desactivados');
  }
  updatePriceAlertsBtn();

  priceAlertsBtn.addEventListener('click', function() {
    if (priceAlertsEnabled) {
      priceAlertsEnabled = false;
      try { localStorage.setItem(PRICE_ALERTS_KEY, 'off'); } catch (e) {}
      updatePriceAlertsBtn();
      return;
    }
    if (!('Notification' in window)) {
      showBackupStatus('Este navegador no admite notificaciones.', true);
      return;
    }
    Notification.requestPermission().then(function(perm) {
      if (perm !== 'granted') {
        showBackupStatus('No se concedió permiso de notificaciones.', true);
        return;
      }
      priceAlertsEnabled = true;
      try { localStorage.setItem(PRICE_ALERTS_KEY, 'on'); } catch (e) {}
      updatePriceAlertsBtn();
      showBackupStatus('Avisos activados. Se comprobarán al abrir la app o las Estadísticas.');
    });
  });

  backupExportBtn.addEventListener('click', exportBackup);
  backupImportBtn.addEventListener('click', function() { backupFileInput.click(); });
  backupFileInput.addEventListener('change', function() {
    var file = backupFileInput.files && backupFileInput.files[0];
    if (file) importBackupFile(file);
    backupFileInput.value = '';
  });

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    var isLight = theme === 'light';
    themeIconMoon.hidden = isLight;
    themeIconSun.hidden = !isLight;
    themeBtn.setAttribute('aria-label', isLight ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro');
  }

  var currentTheme = 'light';
  try {
    var storedTheme = localStorage.getItem(THEME_KEY);
    if (storedTheme === 'light' || storedTheme === 'dark') {
      currentTheme = storedTheme;
    }
    // Sin preferencia guardada: modo día por defecto
  } catch (e) {}
  applyTheme(currentTheme);

  themeBtn.addEventListener('click', function() {
    currentTheme = currentTheme === 'light' ? 'dark' : 'light';
    applyTheme(currentTheme);
    try { localStorage.setItem(THEME_KEY, currentTheme); } catch (e) {}
  });

  function goHomeScreen() {
    try {
      if (typeof closeTcgLightbox === 'function' && tcgLightboxEl && !tcgLightboxEl.hidden) closeTcgLightbox();
    } catch (e) {}
    try {
      if (typeof exitToShelf === 'function' && shelfViewEl && shelfViewEl.hidden && dexViewEl && !dexViewEl.hidden) exitToShelf();
    } catch (e) {}
    try {
      if (typeof closeSettingsPopup === 'function') closeSettingsPopup();
    } catch (e) {}
    try {
      if (typeof closeStatsPopup === 'function') closeStatsPopup();
    } catch (e) {}
    if (tcgSearchInput) {
      tcgSearchInput.value = '';
      tcgViewingOwnedOnly = false;
    }
    if (homeViewEl.hidden) {
      switchMode('home', 'right');
    } else {
      renderHome();
      window.scrollTo(0, 0);
    }
  }

  function switchMode(mode, dir) {
    var views = { home: homeViewEl, dex: dexViewEl, tcg: tcgViewEl, shop: shopViewEl, vgc: vgcViewEl, trade: tradeViewEl };
    if (!views[mode]) return;
    if (!views[mode].hidden && mode !== 'home') return;
    tabHomeBtn.classList.toggle('is-active', mode === 'home');
    tabDexBtn.classList.toggle('is-active', mode === 'dex');
    tabTcgBtn.classList.toggle('is-active', mode === 'tcg');
    tabShopBtn.classList.toggle('is-active', mode === 'shop');
    tabVgcBtn.classList.toggle('is-active', mode === 'vgc');
    if (tabTradeBtn) tabTradeBtn.classList.toggle('is-active', mode === 'trade');
    dexControlsEl.hidden = mode !== 'dex';
    tcgControlsEl.hidden = mode !== 'tcg';
    Object.keys(views).forEach(function(k) { views[k].hidden = k !== mode; });
    window.scrollTo(0, 0);
    updateShelfFit();
    if (mode === 'shop') { renderShop(); shopRefresh(false); }
    if (mode === 'home') renderHome();
    if (mode === 'vgc') vgcOnEnter();
    if (mode !== 'trade') tradeLeave();
    if (mode === 'trade') tradeOnEnter();
    var enteringEl = views[mode];
    var slideClass = dir === 'right' ? 'mode-slide-from-left' : 'mode-slide-from-right';
    enteringEl.classList.remove('mode-slide-from-left', 'mode-slide-from-right');
    void enteringEl.offsetWidth;
    enteringEl.classList.add(slideClass);
    setTimeout(function() { maybeShowTabTip(mode); }, 350);
  }

  // ---------- Swipe lateral entre pestañas ----------
  var MODE_SWIPE_MIN_DIST = 40;
  var MODE_SWIPE_LOCK_DIST = 10; // px de movimiento para decidir el eje del gesto
  var MODE_SWIPE_VELOCITY_DIST = 18; // flick rápido: distancia mínima si hay velocidad alta
  var MODE_SWIPE_VELOCITY_MS = 220;
  var modeSwipeState = { active: false, axisLocked: false, isHorizontal: false, startX: 0, startY: 0, startT: 0 };
  var mainEl = document.querySelector('main');

  // ¿El dedo empezó dentro de algo que ya hace scroll horizontal (carruseles, chips, tablas)?
  function hScrollerAt(target) {
    var el = target, guard = 0;
    while (el && el !== mainEl && el.nodeType === 1 && guard++ < 25) {
      if (el.scrollWidth > el.clientWidth + 4) {
        var ox = window.getComputedStyle(el).overflowX;
        if (ox === 'auto' || ox === 'scroll') return true;
      }
      el = el.parentElement;
    }
    return false;
  }

  function modeSwipeBlocked(target) {
    // No interferir con popups/modales, lightbox, inputs de texto ni scrollers horizontales.
    // (El pintado por mantener pulsado en las generaciones se controla en touchmove.)
    return hScrollerAt(target) || !!(target.closest && (
      target.closest('.tcg-lang-popup') ||
      target.closest('#tcg-lightbox') ||
      target.closest('input') ||
      target.closest('.shop-chips') ||
      target.closest('#trade-map') ||
      target.closest('.trade-chat') ||
      target.closest('.vgc-chips') ||
      target.closest('.backup-popup, .stats-popup, .cardmarket-popup, .settings-popup')
    ));
  }

  mainEl.addEventListener('touchstart', function(e) {
    if (e.touches.length > 1) { modeSwipeState.active = false; return; }
    if (modeSwipeBlocked(e.target)) { modeSwipeState.active = false; return; }
    modeSwipeState.active = true;
    modeSwipeState.axisLocked = false;
    modeSwipeState.isHorizontal = false;
    modeSwipeState.startX = e.touches[0].clientX;
    modeSwipeState.startY = e.touches[0].clientY;
    modeSwipeState.startT = e.timeStamp;
  }, { passive: true });

  mainEl.addEventListener('touchmove', function(e) {
    if (!modeSwipeState.active || e.touches.length > 1) return;
    if (touchState && touchState.painting) { modeSwipeState.active = false; return; }
    var dx = e.touches[0].clientX - modeSwipeState.startX;
    var dy = e.touches[0].clientY - modeSwipeState.startY;
    if (!modeSwipeState.axisLocked) {
      if (Math.abs(dx) < MODE_SWIPE_LOCK_DIST && Math.abs(dy) < MODE_SWIPE_LOCK_DIST) return;
      modeSwipeState.axisLocked = true;
      modeSwipeState.isHorizontal = Math.abs(dx) > Math.abs(dy) * 1.15;
      if (!modeSwipeState.isHorizontal) { modeSwipeState.active = false; return; }
    }
    if (modeSwipeState.isHorizontal) {
      // Evita que el navegador interprete esto como scroll vertical o como el gesto
      // nativo de "volver atrás" al deslizar hacia la derecha desde el borde izquierdo.
      e.preventDefault();
    }
  }, { passive: false });

  mainEl.addEventListener('touchend', function(e) {
    if (!modeSwipeState.active || !modeSwipeState.isHorizontal) { modeSwipeState.active = false; return; }
    modeSwipeState.active = false;
    var touch = e.changedTouches[0];
    var dx = touch.clientX - modeSwipeState.startX;
    var dt = Math.max(1, e.timeStamp - modeSwipeState.startT);
    var isFastFlick = dt < MODE_SWIPE_VELOCITY_MS && Math.abs(dx) >= MODE_SWIPE_VELOCITY_DIST;
    if (Math.abs(dx) < MODE_SWIPE_MIN_DIST && !isFastFlick) return;
    // Orden de pestañas: Colección -> Pokédex -> VGC -> TCG -> Cambios -> Tienda
    var MODE_ORDER = ['home', 'dex', 'vgc', 'tcg', 'trade', 'shop'];
    var modeViews = { home: homeViewEl, dex: dexViewEl, vgc: vgcViewEl, tcg: tcgViewEl, trade: tradeViewEl, shop: shopViewEl };
    var idx = -1;
    for (var mi = 0; mi < MODE_ORDER.length; mi++) { if (!modeViews[MODE_ORDER[mi]].hidden) { idx = mi; break; } }
    if (idx < 0) return;
    var goTo = function(mode, direction) {
      switchMode(mode, direction);
      if (mode === 'tcg' && tcgSearchInput.value.trim() === '' && tcgCollectionBackEl.hidden) showTcgEmptyState();
    };
    // Dentro de una generación (o de la vista global) de la Pokédex, deslizar a la derecha
    // vuelve a la estantería en vez de saltar de pestaña; hacia la izquierda no hace nada.
    var inDexInner = MODE_ORDER[idx] === 'dex' && shelfViewEl.hidden;
    if (dx < 0) {
      if (inDexInner) return;
      if (idx < MODE_ORDER.length - 1) goTo(MODE_ORDER[idx + 1], 'left');
    } else {
      if (inDexInner) { exitToShelf(); return; }
      // Deslizar hacia la derecha -> "atrás". Si estamos en un Pokémon concreto
      // dentro de la pestaña TCG (resultados o colección), primero vuelve a la
      // pantalla principal de TCG en vez de saltar a la pestaña anterior.
      if (MODE_ORDER[idx] === 'tcg' && (tcgSearchInput.value.trim() !== '' || !tcgCollectionBackEl.hidden)) {
        tcgSearchInput.value = '';
        clearTimeout(tcgSearchTimer);
        showTcgEmptyState();
      } else if (idx > 0) {
        goTo(MODE_ORDER[idx - 1], 'right');
      }
    }
  }, { passive: true });

  // ---------- Popups: botón/gesto "atrás" del móvil y gestos para cerrar ----------
  var popupStack = [];
  var popupSkipPop = 0;
  function closePopupEl(el) {
    if (!el) return;
    if (el.id === 'ai-popup') { closeAiPopup(); return; }
    if (el.id === 'tcg-lightbox') {
      var lc = document.getElementById('tcg-lightbox-close');
      if (lc) lc.click(); else el.hidden = true;
      return;
    }
    var btn = el.querySelector('.tcg-lang-sheet-close');
    var bd = el.querySelector('.tcg-lang-backdrop');
    if (btn) btn.click(); else if (bd) bd.click(); else el.hidden = true;
  }
  // Devuelve true si el "atrás" se ha usado para cerrar un popup.
  function handlePopupPopstate() {
    if (popupSkipPop > 0) { popupSkipPop--; return true; }
    if (popupStack.length) { closePopupEl(popupStack.pop()); return true; }
    return false;
  }
  (function() {
    var els = Array.prototype.slice.call(document.querySelectorAll('.tcg-lang-popup, #tcg-lightbox, #ai-popup'));
    var obs = new MutationObserver(function(muts) {
      muts.forEach(function(m) {
        var el = m.target, i = popupStack.indexOf(el);
        if (!el.hidden && i === -1) {
          popupStack.push(el);
          try { history.pushState({ popup: true }, ''); } catch (e) {}
        } else if (el.hidden && i !== -1) {
          popupStack.splice(i, 1);
          if (history.state && history.state.popup) { popupSkipPop++; history.back(); }
        }
      });
    });
    els.forEach(function(el) { obs.observe(el, { attributes: true, attributeFilter: ['hidden'] }); });
  })();

  // Deslizar hacia abajo sobre una hoja la cierra siguiendo el dedo; en la ficha de Pokémon
  // también cierra deslizar hacia la derecha (volver a la Pokédex de la generación).
  (function() {
    var st = null;
    function inScrollableNotAtTop(target, sheet) {
      var el = target, guard = 0;
      while (el && el !== sheet && el.nodeType === 1 && guard++ < 25) {
        if (el.scrollHeight > el.clientHeight + 2) {
          var oy = window.getComputedStyle(el).overflowY;
          if ((oy === 'auto' || oy === 'scroll') && el.scrollTop > 0) return true;
        }
        el = el.parentElement;
      }
      return false;
    }
    function reset(delay) {
      if (!st) return;
      var sheet = st.sheet, bd = st.bd;
      setTimeout(function() {
        sheet.style.transition = ''; sheet.style.transform = '';
        if (bd) { bd.style.transition = ''; bd.style.opacity = ''; }
      }, delay);
    }
    document.addEventListener('touchstart', function(e) {
      st = null;
      if (e.touches.length !== 1) return;
      var sheet = e.target.closest && e.target.closest('.tcg-lang-sheet');
      if (!sheet) return;
      var pop = sheet.closest('.tcg-lang-popup');
      if (!pop || pop.hidden) return;
      if (e.target.closest('input, textarea, select')) return;
      st = { sheet: sheet, pop: pop, bd: pop.querySelector('.tcg-lang-backdrop'), x: e.touches[0].clientX, y: e.touches[0].clientY,
             t: e.timeStamp, mode: '', canDown: !inScrollableNotAtTop(e.target, sheet), hScroll: hScrollerAt(e.target),
             allowRight: pop.id === 'dex-detail-popup' };
    }, { passive: true });
    document.addEventListener('touchmove', function(e) {
      if (!st || e.touches.length > 1) return;
      var dx = e.touches[0].clientX - st.x, dy = e.touches[0].clientY - st.y;
      if (!st.mode) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (dy > 0 && Math.abs(dy) > Math.abs(dx) * 1.2 && st.canDown) st.mode = 'down';
        else if (st.allowRight && !st.hScroll && dx > 0 && Math.abs(dx) > Math.abs(dy) * 1.5) st.mode = 'right';
        else { st = null; return; }
        if (st.mode === 'down') { st.sheet.style.transition = 'none'; if (st.bd) st.bd.style.transition = 'none'; }
      }
      e.preventDefault();
      if (st.mode === 'down') {
        var d = Math.max(0, dy);
        st.sheet.style.transform = 'translateY(' + d + 'px)';
        if (st.bd) st.bd.style.opacity = String(Math.max(0, 1 - d / Math.max(200, st.sheet.offsetHeight)));
      }
    }, { passive: false });
    function finish(e, cancelled) {
      if (!st) return;
      var cur = st; var t = e.changedTouches && e.changedTouches[0];
      var dx = t ? t.clientX - cur.x : 0, dy = t ? t.clientY - cur.y : 0;
      var v = Math.max(1, e.timeStamp - cur.t);
      var close = false;
      if (!cancelled && cur.mode === 'down') close = dy > 90 || (dy > 35 && dy / v > 0.5);
      if (!cancelled && cur.mode === 'right') close = dx > 70 || (dx > 30 && dx / v > 0.5);
      if (cur.mode === 'down') {
        cur.sheet.style.transition = 'transform .2s ease';
        if (cur.bd) cur.bd.style.transition = 'opacity .2s ease';
        cur.sheet.style.transform = close ? 'translateY(100%)' : 'translateY(0)';
        if (cur.bd) cur.bd.style.opacity = close ? '0' : '1';
      }
      if (close) closePopupEl(cur.pop);
      if (cur.mode) reset(close ? 450 : 230);
      st = null;
    }
    document.addEventListener('touchend', function(e) { finish(e, false); }, { passive: true });
    document.addEventListener('touchcancel', function(e) { finish(e, true); }, { passive: true });
  })();

  function tcgLangEntry(code) {
    for (var i = 0; i < TCG_LANGS.length; i++) {
      if (TCG_LANGS[i][0] === code) return TCG_LANGS[i];
    }
    return TCG_LANGS[0];
  }

  function updateTcgLangButton() {
    var entry = tcgLangEntry(tcgLang);
    tcgLangFlagEl.innerHTML = flagSvg(entry[0], 21);
    tcgLangNameEl.textContent = entry[1];
  }

  function populateTcgLangSelect() {
    tcgLangList.innerHTML = '';
    TCG_LANGS.forEach(function(entry) {
      var li = document.createElement('li');
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tcg-lang-option' + (entry[0] === tcgLang ? ' is-selected' : '');
      btn.dataset.lang = entry[0];

      var flag = document.createElement('span');
      flag.className = 'tcg-lang-option-flag';
      flag.innerHTML = flagSvg(entry[0], 26);

      var nameEl = document.createElement('span');
      nameEl.className = 'tcg-lang-option-name';
      nameEl.textContent = entry[1];

      var check = document.createElement('span');
      check.className = 'tcg-lang-option-check';
      check.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';

      btn.appendChild(flag);
      btn.appendChild(nameEl);
      btn.appendChild(check);
      btn.addEventListener('click', function() {
        tcgLang = entry[0];
        saveTcgLang();
        updateTcgLangButton();
        closeTcgLangPopup();
        Array.prototype.forEach.call(tcgLangList.querySelectorAll('.tcg-lang-option'), function(opt) {
          opt.classList.toggle('is-selected', opt.dataset.lang === tcgLang);
        });
        if (tcgSearchInput.value.trim() !== '') runTcgSearch();
      });

      li.appendChild(btn);
      tcgLangList.appendChild(li);
    });
    updateTcgLangButton();
  }

  function openTcgLangPopup() {
    tcgLangPopup.hidden = false;
    requestAnimationFrame(function() { tcgLangPopup.classList.add('is-open'); });
    tcgLangBtn.setAttribute('aria-expanded', 'true');
  }

  function closeTcgLangPopup() {
    tcgLangPopup.classList.remove('is-open');
    tcgLangBtn.setAttribute('aria-expanded', 'false');
    setTimeout(function() { tcgLangPopup.hidden = true; }, 250);
  }

  function activeTcgFilterCount() {
    var n = 0;
    if (tcgSort !== 'default') n++;
    if (tcgImageFilter !== 'all') n++;
    if (tcgMissingOnly) n++;
    if (tcgNoPriceOnly) n++;
    return n;
  }

  function updateTcgFiltersBadge() {
    var n = activeTcgFilterCount();
    tcgFiltersBadge.hidden = n === 0;
    tcgFiltersBadge.textContent = String(n);
    tcgFiltersBtn.classList.toggle('has-active', n > 0);
  }

  function syncTcgFiltersUI() {
    Array.prototype.forEach.call(tcgSortGroup.querySelectorAll('.tcg-segment'), function(btn) {
      btn.classList.toggle('is-selected', btn.dataset.value === tcgSort);
    });
    Array.prototype.forEach.call(tcgImageGroup.querySelectorAll('.tcg-segment'), function(btn) {
      btn.classList.toggle('is-selected', btn.dataset.value === tcgImageFilter);
    });
    tcgMissingToggle.checked = tcgMissingOnly;
    tcgNoPriceToggle.checked = tcgNoPriceOnly;
    updateTcgFiltersBadge();
  }

  function openTcgFiltersPopup() {
    syncTcgFiltersUI();
    tcgFiltersPopup.hidden = false;
    requestAnimationFrame(function() { tcgFiltersPopup.classList.add('is-open'); });
    tcgFiltersBtn.setAttribute('aria-expanded', 'true');
  }

  function closeTcgFiltersPopup() {
    tcgFiltersPopup.classList.remove('is-open');
    tcgFiltersBtn.setAttribute('aria-expanded', 'false');
    setTimeout(function() { tcgFiltersPopup.hidden = true; }, 250);
  }

  // Reordena/filtra y vuelve a pintar los últimos resultados sin llamar a la API otra vez
  function reapplyTcgResults() {
    updateTcgFiltersBadge();
    saveTcgFilters();
    if (!tcgLastResults) return;
    renderTcgResults(tcgLastResults.cards, tcgRequestId, tcgLastResults.name, tcgLastResults.totalMatched, tcgLastResults.englishName);
  }

  tcgSortGroup.addEventListener('click', function(e) {
    var btn = e.target.closest('.tcg-segment');
    if (!btn) return;
    tcgSort = btn.dataset.value;
    reapplyTcgResults();
    syncTcgFiltersUI();
  });
  tcgImageGroup.addEventListener('click', function(e) {
    var btn = e.target.closest('.tcg-segment');
    if (!btn) return;
    tcgImageFilter = btn.dataset.value;
    reapplyTcgResults();
    syncTcgFiltersUI();
  });
  tcgMissingToggle.addEventListener('change', function() {
    tcgMissingOnly = tcgMissingToggle.checked;
    reapplyTcgResults();
  });
  tcgNoPriceToggle.addEventListener('change', function() {
    tcgNoPriceOnly = tcgNoPriceToggle.checked;
    reapplyTcgResults();
  });
  tcgFiltersReset.addEventListener('click', function() {
    tcgSort = 'default';
    tcgImageFilter = 'all';
    tcgMissingOnly = false;
    tcgNoPriceOnly = false;
    syncTcgFiltersUI();
    reapplyTcgResults();
  });
  tcgFiltersBtn.addEventListener('click', function() {
    if (tcgFiltersPopup.classList.contains('is-open')) { closeTcgFiltersPopup(); } else { openTcgFiltersPopup(); }
  });
  tcgFiltersBackdrop.addEventListener('click', closeTcgFiltersPopup);
  tcgFiltersClose.addEventListener('click', closeTcgFiltersPopup);
  updateTcgFiltersBadge();

  tcgAddBtn.addEventListener('click', openTcgAddPopup);
  tcgAddBackdrop.addEventListener('click', closeTcgAddPopup);
  tcgAddClose.addEventListener('click', closeTcgAddPopup);
  tcgAddNameInput.addEventListener('input', function() {
    renderSuggestions(tcgAddNameSuggestionsEl, tcgAddNameInput.value, function(p) {
      tcgAddNameInput.value = p.display;
      tcgAddNameSuggestionsEl.hidden = true;
    });
  });
  tcgAddNameInput.addEventListener('blur', function() { hideSuggestionsSoon(tcgAddNameSuggestionsEl); });

  var TCG_SHARED_IMAGE_WORKER = 'https://pokedex-avisos.danicrevi95.workers.dev';
  function tcgCardImageUrl(image, quality) {
    if (!image) return '';
    if (/^https?:\/\//i.test(image) && image.indexOf('assets.tcgdex.net') === -1) return image;
    if (/\.(webp|png|jpe?g)(\?|$)/i.test(image)) return image;
    return String(image).replace(/\/+$/, '') + '/' + quality + '.webp';
  }
  function tcgSharedImageRequest(path, method, body) {
    var headers = { 'content-type': 'application/json' };
    if (typeof pushCfg !== 'undefined' && pushCfg && pushCfg.key) headers['x-sync-key'] = pushCfg.key;
    return fetch(TCG_SHARED_IMAGE_WORKER + path, { method: method || 'GET', headers: headers, body: body === undefined ? undefined : JSON.stringify(body) });
  }
  function publishTcgSharedImage(cardId, image, onStored) {
    if (!cardId || !/^https:\/\//i.test(image)) return;
    tcgSharedImageRequest('/card-image', 'POST', { id: cardId, url: image })
      .then(function(res) { return res.ok ? res.json() : null; })
      .then(function(data) {
        if (data && data.url) {
          tcgImageOverrides[cardId] = data.url;
          saveTcgImageOverrides();
          if (typeof onStored === 'function') onStored(data.url);
        }
      }).catch(function() {});
  }
  function loadSharedTcgImageOverrides(cards, requestId) {
    var ids = cards.map(function(c) { return c.id; }).filter(function(id) { return !tcgImageOverrides[id] && !tcgImageBlocked[id]; });
    if (!ids.length) return;
    tcgSharedImageRequest('/card-images?ids=' + encodeURIComponent(ids.slice(0, 100).join(',')), 'GET')
      .then(function(res) { return res.ok ? res.json() : null; })
      .then(function(data) {
        if (!data || requestId !== tcgRequestId || !data.images) return;
        var changed = false;
        Object.keys(data.images).forEach(function(id) { if (!tcgImageOverrides[id]) { tcgImageOverrides[id] = data.images[id]; changed = true; } });
        if (changed) { saveTcgImageOverrides(); refreshTcgGridOrderOnly(); }
      }).catch(function() {});
  }

  // Primero CDN/externo (rápido y fiable en JP). Luego ficha TCGdex del mismo idioma.
  function tryAlternateTcgImage(card, img, done) {
    if (img.dataset.triedImgLangFallback === 'done' || (card && tcgImageBlocked[card.id] && !tcgImageOverrides[card.id])) { done(); return; }
    img.dataset.triedImgLangFallback = 'done';
    var cardLang = card._matchLang || (typeof tcgLang === 'string' && tcgLang !== 'all' ? tcgLang : '') || 'ja';
    // CDN primero
    tryExternalTcgImage(card, img, function() {
      if (img.src && img.naturalWidth) return; // ya cargó
      // Ficha del idioma de la carta (sin exigir match EN↔JP de nombres)
      fetchTcgCardDetail(card.id, cardLang).then(function(other) {
        if (other && other.image) {
          var resolved = tcgCardImageUrl(other.image, 'low');
          if (resolved) {
            tcgImageOverrides[card.id] = resolved;
            try { saveTcgImageOverrides(); } catch (e) {}
            img.src = resolved;
            return;
          }
        }
        done();
      }).catch(done);
    });
  }

  function tcgCardShouldBeHidden(wrap) {
    if (tcgMissingOnly && wrap.classList.contains('owned')) return true;
    if (tcgNoPriceOnly) {
      var id = wrap.dataset.cardId || '';
      var isCustomNoPrice = id.indexOf('custom-') === 0 && !(tcgCustom[id] && tcgCustom[id].cardmarketUrl);
      if (!wrap.classList.contains('owned') || !isCustomNoPrice) return true;
    }
    var hasImage = wrap.dataset.hasImage;
    if (tcgImageFilter === 'has' && hasImage === 'false') return true;
    if (tcgImageFilter === 'missing' && hasImage !== 'false') return true;
    return false;
  }
  function refreshTcgCardVisibility(wrap) {
    wrap.classList.toggle('tcg-card-hidden', tcgCardShouldBeHidden(wrap));
  }

  // tcgOwnedMeta guardaba solo el slug (string). Ahora guarda { slug, setName } para poder
  // calcular estadísticas por set, pero sigue leyendo el formato antiguo sin romper datos existentes.
  function tcgMetaSlug(meta) {
    if (!meta) return '';
    return typeof meta === 'string' ? meta : (meta.slug || '');
  }
  function tcgMetaSetName(meta) {
    if (!meta || typeof meta === 'string') return '';
    return meta.setName || '';
  }

  // Número de colección de la carta (ej. "004" -> "4"), tal y como lo espera la búsqueda de
  // Cardmarket: sin ceros a la izquierda.
  function tcgCardLocalNumber(card) {
    var raw = card.localId || (card.id && card.id.indexOf('-') !== -1 ? card.id.split('-').slice(1).join('-') : '');
    var digits = String(raw || '').replace(/\D/g, '');
    return digits ? String(parseInt(digits, 10)) : String(raw || '');
  }

  // Enlace de Cardmarket para una carta concreta. No existe una forma pública y gratuita de
  // mapear el id de carta de TCGdex al id de producto interno de Cardmarket (eso requiere su
  // API de pago), así que no podemos enlazar directamente a la ficha exacta del producto. En su
  // lugar usamos su propio buscador (search v2) combinando el nombre en inglés, el código oficial
  // de la expansión (el mismo que aparece impreso en la carta, ej. "PFL") y el número de colección
  // (ej. "Charizard PFL 4") — es justo el método que Cardmarket recomienda en su ayuda oficial
  // para localizar una carta concreta ("Charizard bs4"), y con la ordenación por precio ascendente
  // la edición exacta suele aparecer la primera o entre las primeras.
  function cardmarketCardSearchUrl(englishName, localNumber, setCode) {
    var parts = [(englishName || '').trim()];
    if (setCode) parts.push(setCode.trim());
    if (localNumber) parts.push(localNumber);
    return 'https://www.cardmarket.com/en/Pokemon/Products/Search?searchMode=v2&searchString=' + encodeURIComponent(parts.join(' '));
  }

  // Caché de la ficha completa del set por id de TCGdex (ej. "swsh3" -> {name, tcgOnline}). El
  // código impreso en la carta (tcgOnline, ej. "PFL") solo viene en la ficha completa del set,
  // no en el objeto "set" resumido que trae cada carta, así que hace falta esta petición extra
  // sea cual sea el idioma de búsqueda.
  var tcgSetInfoCache = {};
  function ensureSetInfo(setId) {
    if (!setId) return Promise.resolve(null);
    if (tcgSetInfoCache[setId] !== undefined) return Promise.resolve(tcgSetInfoCache[setId]);
    return tcgFetchJson('https://api.tcgdex.net/v2/en/sets/' + encodeURIComponent(setId))
      .then(function(set) {
        var info = set ? { name: set.name || null, tcgOnline: set.tcgOnline || null, releaseDate: set.releaseDate || null } : null;
        tcgSetInfoCache[setId] = info;
        return info;
      })
      .catch(function() {
        tcgSetInfoCache[setId] = null;
        return null;
      });
  }

  // Id del set al que pertenece la carta. Si viene el objeto "set" completo lo usamos directamente,
  // pero cuando la carta llega como CardBrief (ej. cartas encontradas por nombre en japonés que
  // todavía no tienen imagen) ese objeto no existe — en ese caso lo sacamos del propio card.id, que
  // siempre sigue el formato "{idDelSet}-{numero}" (ej. "pmcg5-32" -> "pmcg5").
  function tcgCardSetId(card) {
    if (card.set && card.set.id) return card.set.id;
    if (card.id && card.id.lastIndexOf('-') !== -1) return card.id.slice(0, card.id.lastIndexOf('-'));
    return null;
  }

  function attachTcgCardmarketLink(btn, card, englishName) {
    var name = englishName || card.name;
    var num = tcgCardLocalNumber(card);
    var resolvedUrl = cardmarketCardSearchUrl(name, num, null);
    btn.addEventListener('click', function(e) {
      e.stopPropagation();
      window.open(resolvedUrl, '_blank', 'noopener');
    });
    var setId = tcgCardSetId(card);
    if (setId) {
      ensureSetInfo(setId).then(function(info) {
        if (!info || !info.tcgOnline) return;
        resolvedUrl = cardmarketCardSearchUrl(name, num, info.tcgOnline);
      });
    }
  }

  // Pokédex y Cartas TCG son independientes: marcar o desmarcar una carta TCG ya no
  // toca lo capturado en la Pokédex. Se conservan las funciones (vacías) porque otras
  // partes del código las siguen llamando.
  function markPokedexOwnedBySlug(slug) { /* independiente */ }
  function unmarkPokedexOwnedBySlugIfNoCards(slug) { /* independiente */ }

  function buildTcgCard(card, setLabel, englishName) {
    var wrap = document.createElement('button');
    wrap.type = 'button';
    wrap.className = 'tcg-card';
    wrap.dataset.cardId = card.id;
    card._searchName = englishName || card.name || '';
    if (tcgOwned.has(card.id)) {
      wrap.classList.add('owned');
      if (!tcgMetaSlug(tcgOwnedMeta[card.id])) {
        tcgOwnedMeta[card.id] = { slug: speciesSlug(englishName || card.name || ''), setName: setLabel || card.id, number: tcgCardLocalNumber(card), lang: card._matchLang || '' };
        saveTcgOwnedMeta();
      }
    }
    wrap.setAttribute('aria-label', card.name + (setLabel ? ', ' + setLabel : ''));

    var imgWrap = document.createElement('span');
    imgWrap.className = 'tcg-card-img-wrap';

    var img = document.createElement('img');
    img.loading = 'lazy';
    img.alt = card.name;
    img.draggable = false;
    var imgBlocked = !!tcgImageBlocked[card.id] && !tcgImageOverrides[card.id];
    if (!imgBlocked) img.src = tcgImageOverrides[card.id] || tcgCardImageUrl(card.image, 'low');
    img.addEventListener('load', function() {
      if (!img.naturalWidth) return;
      wrap.dataset.hasImage = 'true';
      refreshTcgCardVisibility(wrap);
    });
    function showNoImagePlaceholder() {
      // No ocultamos la carta: TCGdex a veces tiene el texto/nombre traducido
      // pero todav\u00eda no ha subido el escaneo de la carta en ese idioma.
      // Mostramos el nombre y el n\u00famero de la carta para que se sepa cu\u00e1l es.
      wrap.classList.add('tcg-card-no-image');
      wrap.dataset.hasImage = 'false';
      img.remove();
      var placeholder = document.createElement('span');
      placeholder.className = 'tcg-card-no-image-label';

      var nameLine = document.createElement('strong');
      nameLine.textContent = englishName || card.name || '?';

      var setLine = document.createElement('span');
      setLine.className = 'tcg-card-no-image-set';
      setLine.textContent = setLabel || '';

      var numberLine = document.createElement('span');
      numberLine.className = 'tcg-card-no-image-num';
      var localNum = card.localId || (card.id && card.id.indexOf('-') !== -1 ? card.id.split('-').slice(1).join('-') : '');
      numberLine.textContent = localNum ? '#' + localNum : card.id;

      var noteLine = document.createElement('em');
      noteLine.textContent = 'Sin imagen a\u00fan';

      var searchImageBtn = document.createElement('span');
      searchImageBtn.className = 'tcg-card-add-image-btn';
      searchImageBtn.setAttribute('role', 'button');
      searchImageBtn.setAttribute('tabindex', '0');
      searchImageBtn.textContent = 'Buscar imagen';
      searchImageBtn.addEventListener('click', function(e) {
        e.stopPropagation();
        // Se busca siempre con el nombre en inglés (el mismo dato que ya usamos para el
        // enlace de Cardmarket), no con el nombre traducido: para promos exclusivas de
        // Japón buscar con el nombre japonés da muchos menos resultados útiles.
        var q = [nameLine.textContent, setLine.textContent, numberLine.textContent, 'pokemon card'].filter(Boolean).join(' ');
        window.open('https://www.google.com/search?tbm=isch&q=' + encodeURIComponent(q), '_blank', 'noopener');
      });

      var addImageBtn = document.createElement('span');
      addImageBtn.className = 'tcg-card-add-image-btn';
      addImageBtn.setAttribute('role', 'button');
      addImageBtn.setAttribute('tabindex', '0');
      addImageBtn.textContent = 'Añadir imagen';
      addImageBtn.addEventListener('click', function(e) {
        e.stopPropagation();
        var url = window.prompt('URL de imagen para esta carta:', tcgImageOverrides[card.id] || '');
        if (url === null) return;
        url = url.trim();
        if (!url) {
          if (tcgImageOverrides[card.id]) { delete tcgImageOverrides[card.id]; saveTcgImageOverrides(); }
          return;
        }
        tcgImageOverrides[card.id] = url;
        saveTcgImageOverrides();
        publishTcgSharedImage(card.id, url);
        placeholder.remove();
        wrap.classList.remove('tcg-card-no-image');
        img.dataset.triedImgLangFallback = '';
        img.src = url;
        imgWrap.insertBefore(img, imgWrap.firstChild);
      });

      placeholder.appendChild(nameLine);
      placeholder.appendChild(setLine);
      placeholder.appendChild(numberLine);
      placeholder.appendChild(noteLine);
      placeholder.appendChild(searchImageBtn);
      placeholder.appendChild(addImageBtn);
      imgWrap.insertBefore(placeholder, imgWrap.firstChild);
      refreshTcgCardVisibility(wrap);

      // El nombre del set que tenemos de entrada puede ser solo el id crudo (ej. "pmcg5") si la
      // carta llegó sin el objeto "set". En cuanto tengamos su nombre real en inglés (mismo dato
      // que usamos para el enlace de Cardmarket), lo actualizamos aquí también.
      var setIdForLabel = tcgCardSetId(card);
      if (setIdForLabel) {
        ensureSetInfo(setIdForLabel).then(function(info) {
          if (!info || !info.name) return;
          setLine.textContent = info.name;
        });
      }
    }
    img.addEventListener('error', function() {
      tryAlternateTcgImage(card, img, showNoImagePlaceholder);
    });
    // Corregir imagen desde el visor ampliado: cambia la imagen de esta carta en la cuadrícula al momento.
    wrap._setImage = function(url) {
      if (url) {
        var ph = imgWrap.querySelector('.tcg-card-no-image-label');
        if (ph) ph.remove();
        wrap.classList.remove('tcg-card-no-image');
        img.dataset.triedImgLangFallback = 'done';
        img.src = url;
        if (!img.parentNode) imgWrap.insertBefore(img, imgWrap.firstChild);
        wrap.dataset.hasImage = 'true';
        refreshTcgCardVisibility(wrap);
      } else if (!imgWrap.querySelector('.tcg-card-no-image-label')) {
        showNoImagePlaceholder();
      }
    };
    // JP/KR/ZH: el listado a menudo trae image rota o vacía → resolver CDN al pintar
    var needResolve = !tcgImageOverrides[card.id] && !tcgImageBlocked[card.id] && (
      !card.image ||
      card._matchLang === 'ja' || card._matchLang === 'ko' ||
      card._matchLang === 'zh-tw' || card._matchLang === 'zh-cn' ||
      (typeof tcgLang === 'string' && (tcgLang === 'ja' || tcgLang === 'ko'))
    );
    if (needResolve) {
      tryAlternateTcgImage(card, img, function() {
        if (!img.src || !img.naturalWidth) showNoImagePlaceholder();
      });
    }

    var check = document.createElement('span');
    check.className = 'tcg-check';
    check.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';

    var zoomBtn = document.createElement('span');
    zoomBtn.className = 'tcg-zoom-btn';
    zoomBtn.setAttribute('role', 'button');
    zoomBtn.setAttribute('aria-label', 'Ver en grande');
    zoomBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/><path d="M11 8v6M8 11h6"/></svg>';
    wrap._openLightbox = function() {
      openTcgLightbox(tcgImageOverrides[card.id] || tcgCardImageUrl(card.image, 'high'), card.name, card, englishName, setLabel);
    };
    zoomBtn.addEventListener('click', function(e) {
      e.stopPropagation();
      tcgOpenLightboxFromCard(wrap);
    });

    var cardmarketLinkBtn = document.createElement('span');
    cardmarketLinkBtn.className = 'tcg-card-cardmarket-btn';
    cardmarketLinkBtn.setAttribute('role', 'button');
    cardmarketLinkBtn.setAttribute('aria-label', 'Buscar esta carta en Cardmarket');
    cardmarketLinkBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>';
    attachTcgCardmarketLink(cardmarketLinkBtn, card, englishName);

    var bookmarkBtn = document.createElement('span');
    bookmarkBtn.className = 'tcg-bookmark-btn';
    bookmarkBtn.setAttribute('role', 'button');
    bookmarkBtn.setAttribute('aria-label', 'Seguir precio en Tienda');
    bookmarkBtn.title = 'Seguir precio en Tienda';
    bookmarkBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>';
    if (tcgSaved.has(card.id)) bookmarkBtn.classList.add('is-saved');
    bookmarkBtn.addEventListener('click', function(e) {
      e.stopPropagation();
      var willSave = !tcgSaved.has(card.id);
      bookmarkBtn.classList.toggle('is-saved', willSave);
      if (willSave) {
        tcgSaved.add(card.id);
        tcgSavedMeta[card.id] = { name: card.name, image: card.image, localId: card.localId, set: card.set || null, englishName: englishName || card.name, lang: card._matchLang || (typeof tcgLang === 'string' && tcgLang !== 'all' ? tcgLang : 'en') };
      } else {
        tcgSaved.delete(card.id);
        delete tcgSavedMeta[card.id];
      }
      saveTcgSaved();
      saveTcgSavedMeta();
      renderTcgSavedSection();
    });

    imgWrap.appendChild(img);
    if (imgBlocked) showNoImagePlaceholder();
    if (card._matchLang) {
      var langBadge = document.createElement('span');
      langBadge.className = 'tcg-card-lang-badge';
      langBadge.innerHTML = flagSvg(card._matchLang, 13);
      langBadge.title = tcgLangEntry(card._matchLang)[1];
      imgWrap.appendChild(langBadge);
    }
    imgWrap.appendChild(check);
    imgWrap.appendChild(zoomBtn);
    imgWrap.appendChild(cardmarketLinkBtn);
    imgWrap.appendChild(bookmarkBtn);

    var setEl = document.createElement('span');
    setEl.className = 'tcg-card-set';
    setEl.textContent = setLabel || card.id;

    wrap.appendChild(imgWrap);
    wrap.appendChild(setEl);
    refreshTcgCardVisibility(wrap);
    updateTcgCheckBadge(wrap, card.id);

    wrap.addEventListener('click', function() {
      var willOwn = !wrap.classList.contains('owned');
      wrap.classList.toggle('owned', willOwn);
      var slug = speciesSlug(englishName || card.name || '');
      if (willOwn) {
        tcgOwned.add(card.id);
        tcgOwnedMeta[card.id] = { slug: slug, setName: setLabel || card.id, number: tcgCardLocalNumber(card), lang: card._matchLang || '' };
        markPokedexOwnedBySlug(slug);
      } else {
        var prevQty = tcgQuantities[card.id];
        var prevPaid = tcgPricePaid[card.id];
        var prevCopies = tcgCopiesSnapshot(card.id);
        tcgOwned.delete(card.id);
        delete tcgOwnedMeta[card.id];
        delete tcgQuantities[card.id];
        delete tcgPricePaid[card.id];
        saveTcgQuantities();
        saveTcgPricePaid();
        unmarkPokedexOwnedBySlugIfNoCards(slug);
        showUndoToast('Quitada de tu colección.', function() {
          wrap.classList.add('owned');
          tcgOwned.add(card.id);
          tcgOwnedMeta[card.id] = { slug: slug, setName: setLabel || card.id, number: tcgCardLocalNumber(card), lang: card._matchLang || '' };
          if (prevQty !== undefined) tcgQuantities[card.id] = prevQty;
          if (prevPaid !== undefined) tcgPricePaid[card.id] = prevPaid;
          tcgCopiesRestore(card.id, prevCopies);
          saveTcgOwned();
          saveTcgOwnedMeta();
          saveTcgQuantities();
          saveTcgPricePaid();
          markPokedexOwnedBySlug(slug);
          refreshTcgCardVisibility(wrap);
          updateTcgCheckBadge(wrap, card.id);
        });
      }
      saveTcgOwned();
      saveTcgOwnedMeta();
      refreshTcgCardVisibility(wrap);
      // En la vista filtrada de "Tus colecciones" solo deben verse las cartas
      // que tienes: si se desmarca una, desaparece de la lista al momento
      // (y del caché de resultados, para que no reaparezca al reordenar/filtrar).
      if (!willOwn && tcgViewingOwnedOnly) {
        wrap.remove();
        if (tcgLastResults) tcgLastResults.cards = tcgLastResults.cards.filter(function(c) { return c.id !== card.id; });
      }
    });

    return wrap;
  }

  // ---------- Cartas añadidas a mano desde Cardmarket ----------

  // Todas las cartas manuales que corresponden a un Pokémon dado (por slug).
  function customCardsForSlug(slug) {
    if (!slug) return [];
    var list = [];
    Object.keys(tcgCustom).forEach(function(id) {
      var c = tcgCustom[id];
      if (c && c.slug === slug) list.push(c);
    });
    return list;
  }

  function buildCustomTcgCard(entry) {
    var wrap = document.createElement('button');
    wrap.type = 'button';
    wrap.className = 'tcg-card tcg-card-custom';
    wrap.dataset.cardId = entry.id;
    if (tcgOwned.has(entry.id)) wrap.classList.add('owned');
    wrap.setAttribute('aria-label', entry.displayName + (entry.setName ? ', ' + entry.setName : ''));

    var imgWrap = document.createElement('span');
    imgWrap.className = 'tcg-card-img-wrap';
    imgWrap.style.position = 'relative';

    if (entry.image) {
      var img = document.createElement('img');
      img.loading = 'lazy';
      img.alt = entry.displayName;
      img.draggable = false;
      // Muchas tiendas (Cardmarket incluida) bloquean el "hotlinking" de sus imágenes
      // comprobando la cabecera Referer. No enviarla (no-referrer) suele bastar para que
      // la sirvan igualmente; si aun así falla, la pedimos vía proxy (ahí la petición no
      // la hace el navegador del usuario y no lleva ese Referer), probando cada proxy de
      // la lista por turnos hasta que uno la sirva.
      img.referrerPolicy = 'no-referrer';
      img.src = entry.image;
      img.addEventListener('load', function() { wrap.dataset.hasImage = 'true'; refreshTcgCardVisibility(wrap); });
      img.addEventListener('error', function() {
        var tried = img.dataset.proxyIndex ? parseInt(img.dataset.proxyIndex, 10) : -1;
        tried++;
        if (tried < TCG_CORS_PROXIES.length) {
          img.dataset.proxyIndex = String(tried);
          img.src = TCG_CORS_PROXIES[tried](entry.image);
          return;
        }
        img.remove();
        wrap.classList.add('tcg-card-no-image');
        wrap.dataset.hasImage = 'false';
        appendCustomPlaceholder(imgWrap, entry);
        refreshTcgCardVisibility(wrap);
      });
      imgWrap.appendChild(img);
    } else {
      wrap.classList.add('tcg-card-no-image');
      wrap.dataset.hasImage = 'false';
      appendCustomPlaceholder(imgWrap, entry);
    }

    var customBadge = document.createElement('span');
    customBadge.className = 'tcg-card-custom-badge';
    customBadge.textContent = 'Manual';

    var check = document.createElement('span');
    check.className = 'tcg-check';
    check.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';

    var zoomBtn = document.createElement('span');
    zoomBtn.className = 'tcg-zoom-btn';
    zoomBtn.setAttribute('role', 'button');
    zoomBtn.setAttribute('aria-label', 'Ver en grande');
    zoomBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/><path d="M11 8v6M8 11h6"/></svg>';
    wrap._openLightbox = function() {
      openManualTcgLightbox(entry);
    };
    zoomBtn.addEventListener('click', function(e) {
      e.stopPropagation();
      tcgOpenLightboxFromCard(wrap);
    });

    var editBtn = document.createElement('span');
    editBtn.className = 'tcg-card-edit-btn';
    editBtn.setAttribute('role', 'button');
    editBtn.setAttribute('aria-label', 'Editar carta añadida a mano');
    editBtn.innerHTML = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
    editBtn.addEventListener('click', function(e) {
      e.stopPropagation();
      openTcgEditPopup(entry);
    });

    var deleteBtn = document.createElement('span');
    deleteBtn.className = 'tcg-card-delete-btn';
    deleteBtn.setAttribute('role', 'button');
    deleteBtn.setAttribute('aria-label', 'Eliminar carta añadida a mano');
    deleteBtn.innerHTML = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>';
    deleteBtn.addEventListener('click', function(e) {
      e.stopPropagation();
      if (!window.confirm('¿Eliminar esta carta añadida a mano?')) return;
      delete tcgCustom[entry.id];
      saveTcgCustom();
      if (tcgOwned.has(entry.id)) {
        tcgOwned.delete(entry.id);
        delete tcgOwnedMeta[entry.id];
        delete tcgQuantities[entry.id];
        delete tcgPricePaid[entry.id];
        saveTcgOwned();
        saveTcgOwnedMeta();
        saveTcgQuantities();
        saveTcgPricePaid();
        unmarkPokedexOwnedBySlugIfNoCards(entry.slug);
      }
      wrap.remove();
    });

    if (entry.cardmarketUrl) {
      var cardmarketLinkBtn = document.createElement('span');
      cardmarketLinkBtn.className = 'tcg-card-cardmarket-btn';
      cardmarketLinkBtn.setAttribute('role', 'button');
      cardmarketLinkBtn.setAttribute('aria-label', 'Ver esta carta en Cardmarket');
      cardmarketLinkBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>';
      cardmarketLinkBtn.addEventListener('click', function(e) {
        e.stopPropagation();
        window.open(entry.cardmarketUrl, '_blank', 'noopener');
      });
      imgWrap.appendChild(cardmarketLinkBtn);
    }

    imgWrap.appendChild(customBadge);
    imgWrap.appendChild(check);
    imgWrap.appendChild(zoomBtn);
    imgWrap.appendChild(editBtn);
    imgWrap.appendChild(deleteBtn);

    var setEl = document.createElement('span');
    setEl.className = 'tcg-card-set';
    setEl.textContent = entry.setName || 'Añadida a mano';

    wrap.appendChild(imgWrap);
    wrap.appendChild(setEl);
    refreshTcgCardVisibility(wrap);
    updateTcgCheckBadge(wrap, entry.id);

    wrap.addEventListener('click', function() {
      var willOwn = !wrap.classList.contains('owned');
      wrap.classList.toggle('owned', willOwn);
      if (willOwn) {
        tcgOwned.add(entry.id);
        tcgOwnedMeta[entry.id] = { slug: entry.slug, setName: entry.setName || 'Añadida a mano' };
        markPokedexOwnedBySlug(entry.slug);
      } else {
        var prevQty = tcgQuantities[entry.id];
        var prevPaid = tcgPricePaid[entry.id];
        var prevCopies = tcgCopiesSnapshot(entry.id);
        tcgOwned.delete(entry.id);
        delete tcgOwnedMeta[entry.id];
        delete tcgQuantities[entry.id];
        delete tcgPricePaid[entry.id];
        saveTcgQuantities();
        saveTcgPricePaid();
        unmarkPokedexOwnedBySlugIfNoCards(entry.slug);
        showUndoToast('Quitada de tu colección.', function() {
          wrap.classList.add('owned');
          tcgOwned.add(entry.id);
          tcgOwnedMeta[entry.id] = { slug: entry.slug, setName: entry.setName || 'Añadida a mano' };
          if (prevQty !== undefined) tcgQuantities[entry.id] = prevQty;
          if (prevPaid !== undefined) tcgPricePaid[entry.id] = prevPaid;
          tcgCopiesRestore(entry.id, prevCopies);
          saveTcgOwned();
          saveTcgOwnedMeta();
          saveTcgQuantities();
          saveTcgPricePaid();
          markPokedexOwnedBySlug(entry.slug);
          refreshTcgCardVisibility(wrap);
          updateTcgCheckBadge(wrap, entry.id);
        });
      }
      saveTcgOwned();
      saveTcgOwnedMeta();
      refreshTcgCardVisibility(wrap);
      if (!willOwn && tcgViewingOwnedOnly) wrap.remove();
    });

    return wrap;
  }

  function appendCustomPlaceholder(imgWrap, entry) {
    var placeholder = document.createElement('span');
    placeholder.className = 'tcg-card-no-image-label';
    var nameLine = document.createElement('strong');
    nameLine.textContent = entry.displayName || '?';
    var setLine = document.createElement('span');
    setLine.className = 'tcg-card-no-image-set';
    setLine.textContent = entry.setName || '';
    var numberLine = document.createElement('span');
    numberLine.className = 'tcg-card-no-image-num';
    numberLine.textContent = entry.number ? '#' + entry.number : '';
    var noteLine = document.createElement('em');
    noteLine.textContent = 'Añadida a mano';
    placeholder.appendChild(nameLine);
    placeholder.appendChild(setLine);
    placeholder.appendChild(numberLine);
    placeholder.appendChild(noteLine);
    imgWrap.insertBefore(placeholder, imgWrap.firstChild);
  }

  // Añade al grid las cartas manuales que coincidan con el Pokémon buscado, evitando
  // volver a añadirlas si ya están (ej. al reordenar/filtrar resultados existentes).
  function appendCustomCardsToGridBySlug(slug) {
    var matches = customCardsForSlug(slug);
    matches.forEach(function(entry) {
      if (tcgGridEl.querySelector('[data-card-id="' + entry.id + '"]')) return;
      if (tcgViewingOwnedOnly && !tcgOwned.has(entry.id)) return;
      tcgGridEl.appendChild(buildCustomTcgCard(entry));
    });
  }

  function appendCustomCardsToGrid(englishName) {
    appendCustomCardsToGridBySlug(speciesSlug(englishName || ''));
  }

  // ---------- Popup: añadir carta desde un enlace de Cardmarket ----------

  function tcgAddTitleCase(slug) {
    return slug.split(/[-_]+/).filter(Boolean).map(function(w) {
      return w.charAt(0).toUpperCase() + w.slice(1);
    }).join(' ');
  }

  // Lista de proxies CORS, probados en orden hasta que uno responda. El primero es un
  // Cloudflare Worker propio (sin los límites ni caídas de los servicios públicos
  // compartidos); los siguientes son de respaldo por si el Worker tuviera algún problema.
  var TCG_CORS_PROXIES = [
    function(u) { return 'https://aged-breeze-a431.danicrevi95.workers.dev/?url=' + encodeURIComponent(u); },
    function(u) { return 'https://api.allorigins.win/raw?url=' + encodeURIComponent(u); },
    function(u) { return 'https://corsproxy.io/?url=' + encodeURIComponent(u); },
    function(u) { return 'https://api.codetabs.com/v1/proxy?quest=' + encodeURIComponent(u); }
  ];

  // Prueba los proxies de la lista en orden; devuelve la respuesta del primero que funcione.
  function fetchViaProxies(targetUrl, index) {
    index = index || 0;
    if (index >= TCG_CORS_PROXIES.length) return Promise.reject(new Error('all proxies failed'));
    var proxied = TCG_CORS_PROXIES[index](targetUrl);
    return fetch(proxied, { signal: AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined })
      .then(function(res) { if (!res.ok) throw new Error('proxy failed'); return res; })
      .catch(function() { return fetchViaProxies(targetUrl, index + 1); });
  }

  // Cardmarket usa URLs con el formato /en/Pokemon/Products/Singles/{Expansion}/{Carta},
  // así que el nombre de la carta y de la expansión se pueden sacar directamente de la
  // URL sin tener que descargar la página (esto siempre funciona, a diferencia del
  // scraping de abajo, que depende de un proxy externo y puede fallar).
  function parseCardmarketUrlParts(url) {
    var m = String(url || '').match(/\/Products\/Singles\/([^\/?#]+)\/([^\/?#]+)/i);
    if (!m) return null;
    var setName = tcgAddTitleCase(decodeURIComponent(m[1]).replace(/\+/g, ' '));
    var cardName = tcgAddTitleCase(decodeURIComponent(m[2]).replace(/\+/g, ' '));
    return { setName: setName, cardName: cardName };
  }

  // Intenta además descargar la página (vía proxy CORS, ya que Cardmarket no permite
  // peticiones directas desde el navegador) para sacar el número de colección y la imagen
  // del producto. Es un "mejor esfuerzo": si todos los proxies fallan, tardan demasiado, o
  // Cardmarket cambia su HTML, simplemente no rellenamos esos dos campos y el usuario los
  // completa a mano en el formulario (que se muestra siempre, con o sin estos datos extra).
  function fetchCardmarketExtras(url) {
    return fetchViaProxies(url)
      .then(function(res) { return res.text(); })
      .then(function(html) {
        var extras = {};
        var numberMatch = html.match(/Number<\/(?:dt|span|th)>\s*<[^>]+>\s*([^<]+?)\s*</i) ||
                           html.match(/"collectorNumber"\s*:\s*"([^"]+)"/i);
        if (numberMatch) extras.number = numberMatch[1].trim();
        var imgMatch = html.match(/<meta property="og:image" content="([^"]+)"/i);
        if (imgMatch) extras.image = imgMatch[1];
        return extras;
      })
      .catch(function() { return {}; });
  }


  var tcgEditingEntry = null;
  // Se activa cuando el formulario se ha rellenado desde una foto escaneada; permite que al
  // guardar la carta se vuelva al paso de escaneo en vez de cerrar el popup, para encadenar
  // varias fotos seguidas sin tener que reabrirlo cada vez.
  var tcgAddFromScan = false;

  function resetTcgAddPopup() {
    tcgEditingEntry = null;
    tcgAddFromScan = false;
    tcgAddTitleEl.textContent = 'Añadir carta desde Cardmarket';
    tcgAddSubmitBtn.textContent = 'Añadir a mi colección';
    tcgAddUrlInput.value = '';
    tcgAddLinkStatus.hidden = true;
    tcgAddLinkStatus.className = 'tcg-add-status';
    tcgAddAnalyzeBtn.disabled = false;
    tcgAddAnalyzeBtn.textContent = 'Analizar enlace';
    tcgAddScanBtn.disabled = false;
    tcgScanFileInput.value = '';
    tcgScanPreview.hidden = true;
    tcgScanPreview.classList.remove('is-scanning');
    tcgScanPreviewImg.removeAttribute('src');
    tcgAddStepLink.hidden = false;
    tcgAddStepForm.hidden = true;
    tcgAddStepMatch.hidden = true;
    tcgAddMatchList.innerHTML = '';
    tcgAddFormStatus.hidden = true;
    tcgAddPreview.hidden = true;
    tcgAddPreviewImg.removeAttribute('src');
    tcgAddNameInput.value = '';
    tcgAddSetInput.value = '';
    tcgAddNumberInput.value = '';
    tcgAddImageInput.value = '';
    tcgAddSubmitBtn.dataset.cardmarketUrl = '';
    if (!tcgAddLangSelect.options.length) {
      TCG_LANGS.filter(function(l) { return l[0] !== 'all'; }).forEach(function(l) {
        var opt = document.createElement('option');
        opt.value = l[0];
        opt.textContent = l[1];
        tcgAddLangSelect.appendChild(opt);
      });
    }
    tcgAddLangSelect.value = tcgLang !== 'all' ? tcgLang : 'en';
  }

  function openTcgAddPopup() {
    resetTcgAddPopup();
    // El Pokémon "activo" es el de la búsqueda que se está viendo ahora mismo (si hay
    // alguna). Se fija aquí y ya no cambia aunque el usuario edite el nombre de la carta
    // en el formulario — así la carta siempre se archiva bajo el Pokémon correcto, aunque
    // se escriba un nombre distinto (variante, en japonés, con una errata, etc.).
    var contextName = ((tcgLastResults && tcgLastResults.englishName) || tcgSearchInput.value.trim());
    tcgAddPopup.dataset.contextName = contextName || '';
    tcgAddPopup.dataset.contextSlug = contextName ? speciesSlug(contextName) : '';
    tcgAddContextNote.hidden = false;
    if (contextName) {
      tcgAddNameInput.value = contextName;
      tcgAddContextNote.textContent = 'Se guardará en la colección de \u201c' + contextName + '\u201d. Puedes cambiar el texto de abajo (ej. \u201c' + contextName + ' ex\u201d): no afecta a dónde se guarda.';
    } else {
      tcgAddContextNote.textContent = 'No hay ninguna búsqueda activa: la carta se agrupará según el nombre del Pokémon que escribas abajo.';
    }
    tcgAddPopup.hidden = false;
    requestAnimationFrame(function() { tcgAddPopup.classList.add('is-open'); });
  }

  // Igual que openTcgAddPopup pero partiendo de una carta manual ya guardada: se salta el
  // paso del enlace y abre directamente el formulario relleno con sus datos actuales, para
  // poder corregir cualquier campo (típicamente la URL de la imagen) sin tener que borrarla
  // y volver a crearla.
  function openTcgEditPopup(entry) {
    resetTcgAddPopup();
    tcgEditingEntry = entry;
    tcgAddTitleEl.textContent = 'Editar carta añadida a mano';
    tcgAddSubmitBtn.textContent = 'Guardar cambios';
    tcgAddPopup.dataset.contextName = entry.displayName || '';
    tcgAddPopup.dataset.contextSlug = entry.slug || '';
    tcgAddContextNote.hidden = true;

    tcgAddStepLink.hidden = true;
    tcgAddStepForm.hidden = false;
    tcgAddFormStatus.hidden = true;
    tcgAddNameInput.value = entry.displayName || '';
    tcgAddSetInput.value = entry.setName || '';
    tcgAddNumberInput.value = entry.number || '';
    tcgAddLangSelect.value = entry.lang || (tcgLang !== 'all' ? tcgLang : 'en');
    tcgAddImageInput.value = entry.image || '';
    tcgAddSubmitBtn.dataset.cardmarketUrl = entry.cardmarketUrl || '';
    if (entry.image) {
      tcgAddPreview.hidden = false;
      tcgAddPreviewImg.src = entry.image;
      tcgAddPreviewText.textContent = 'Imagen actual de la carta. Cambia la URL de abajo si quieres probar otra.';
    } else {
      tcgAddPreview.hidden = true;
    }

    tcgAddPopup.hidden = false;
    requestAnimationFrame(function() { tcgAddPopup.classList.add('is-open'); });
  }

  function closeTcgAddPopup() {
    tcgAddPopup.classList.remove('is-open');
    setTimeout(function() { tcgAddPopup.hidden = true; }, 250);
  }

  function showTcgAddForm(prefill, statusText, isError) {
    tcgAddStepLink.hidden = true;
    tcgAddStepMatch.hidden = true;
    tcgAddStepForm.hidden = false;
    if (statusText) {
      tcgAddFormStatus.hidden = false;
      tcgAddFormStatus.textContent = statusText;
      tcgAddFormStatus.className = 'tcg-add-status' + (isError ? ' is-error' : ' is-ok');
    } else {
      tcgAddFormStatus.hidden = true;
    }
    prefill = prefill || {};
    tcgAddNameInput.value = prefill.cardName || tcgAddPopup.dataset.contextName || '';
    tcgAddSetInput.value = prefill.setName || '';
    tcgAddNumberInput.value = prefill.number || '';
    tcgAddSubmitBtn.dataset.cardmarketUrl = prefill.cardmarketUrl || '';
    if (prefill.image) {
      tcgAddPreview.hidden = false;
      tcgAddPreviewImg.src = prefill.image;
      tcgAddPreviewText.textContent = 'Imagen detectada automáticamente. Revisa los datos antes de añadir la carta.';
      tcgAddImageInput.value = prefill.image;
    } else {
      tcgAddPreview.hidden = true;
      tcgAddImageInput.value = '';
    }
    tcgAddNameInput.focus();
  }

  tcgAddManualLink.addEventListener('click', function() {
    tcgAddFromScan = false;
    showTcgAddForm({ cardmarketUrl: tcgAddUrlInput.value.trim() }, null, false);
  });

  // ---------- Escanear carta con la cámara ----------
  // Reutiliza el mismo paso 2 del formulario (showTcgAddForm) que ya usa el análisis de
  // enlace de Cardmarket: la IA solo rellena nombre/set/número/idioma, el usuario revisa y
  // confirma con el botón normal de "Añadir a mi colección". No se añade nada sin repasar.

  var GROQ_AI_MODEL = 'qwen/qwen3.8-27b';
  var GROQ_CARD_SCAN_PROMPT = 'Esta es una foto de una carta del juego de cartas coleccionables de Pok\u00e9mon, en cualquier idioma (incluido japon\u00e9s). Identif\u00edcala y responde \u00daNICAMENTE con un objeto JSON sin texto adicional ni backticks, con esta forma exacta: {"name": "nombre del Pok\u00e9mon en ingl\u00e9s", "set": "nombre de la expansi\u00f3n o set si se distingue, si no cadena vac\u00eda", "number": "n\u00famero impreso en la carta tal cual aparece (ej. 025/078), si no cadena vac\u00eda", "lang": "c\u00f3digo de idioma de la carta: en, ja, es, es-mx, fr, de, it, pt, pt-br, pt-pt, nl, pl, ru, ko, zh-tw, zh-cn, id o th; cadena vac\u00eda si no est\u00e1s seguro"}. Si no reconoces la carta con confianza, deja "name" como cadena vac\u00eda.';

  // Redimensiona/comprime la foto en el propio navegador antes de enviarla: una foto de
  // móvil sin tocar puede pesar varios MB, y para identificar una carta sobra con mucha
  // menos resolución (más rápido de subir y más barato en tokens de la API).
  function resizeImageFile(file, maxDim) {
    return new Promise(function(resolve, reject) {
      var img = new Image();
      var url = URL.createObjectURL(file);
      img.onload = function() {
        URL.revokeObjectURL(url);
        var w = img.naturalWidth, h = img.naturalHeight;
        var scale = Math.min(1, maxDim / Math.max(w, h));
        var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
        var canvas = document.createElement('canvas');
        canvas.width = cw; canvas.height = ch;
        canvas.getContext('2d').drawImage(img, 0, 0, cw, ch);
        resolve(canvas.toDataURL('image/jpeg', 0.85).split(',')[1]);
      };
      img.onerror = function() { URL.revokeObjectURL(url); reject(new Error('No se pudo leer la foto')); };
      img.src = url;
    });
  }

  function isValidTcgLangCode(code) {
    return TCG_LANGS.some(function(l) { return l[0] === code && l[0] !== 'all'; });
  }

  function callGroqCardScan(base64Image) {
    return fetch('https://pokedex-avisos.danicrevi95.workers.dev/ai', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: GROQ_AI_MODEL,
        max_tokens: 300,
        messages: [{
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: base64Image } },
            { type: 'text', text: GROQ_CARD_SCAN_PROMPT }
          ]
        }]
      })
    }).then(function(res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }).then(function(data) {
      var text = (data.content || []).map(function(b) { return b.text || ''; }).join('').trim();
      text = text.replace(/^```json\s*|^```\s*|```\s*$/g, '').trim();
      var parsed;
      try { parsed = JSON.parse(text); } catch (e) { return null; }
      return (parsed && parsed.name) ? parsed : null;
    });
  }

  // Quita la parte "/078" y los ceros a la izquierda, para comparar números entre lo que
  // lee la IA y lo que devuelve TCGdex sin que el formato exacto importe.
  function normalizeCardNumber(n) {
    if (!n) return '';
    return String(n).trim().split('/')[0].replace(/^0+(?=\d)/, '').toLowerCase();
  }

  var tcgPendingScanPrefill = null;

  // Busca en el catálogo de TCGdex (en el idioma que detectó la IA, y también en inglés
  // por si acaso) cartas cuyo nombre coincida, y las afina por número y set si se pudieron
  // leer. Reutiliza los mismos campos (localId, set.name) que ya usa la búsqueda principal,
  // así que no hace falta pedir la ficha completa de cada candidata.
  function findScannedCardCandidates(result) {
    var langs = [];
    if (result.lang && isValidTcgLangCode(result.lang)) langs.push(result.lang);
    if (langs.indexOf('en') === -1) langs.push('en');

    var searches = langs.map(function(lang) {
      return tcgFetchJson(tcgNameSearchUrl(lang, result.name))
        .then(function(list) { return { lang: lang, list: Array.isArray(list) ? list : [] }; })
        .catch(function() { return { lang: lang, list: [] }; });
    });

    return Promise.all(searches).then(function(byLang) {
      var seen = {};
      var candidates = [];
      byLang.forEach(function(entry) {
        entry.list.forEach(function(c) {
          if (seen[c.id] || !tcgNameMatches(c.name, result.name)) return;
          seen[c.id] = true;
          candidates.push(c);
        });
      });
      if (!result.number) return candidates.slice(0, 6);
      var wantNum = normalizeCardNumber(result.number);
      var byNumber = candidates.filter(function(c) { return normalizeCardNumber(tcgCardLocalNumber(c)) === wantNum; });
      if (byNumber.length === 0) return candidates.slice(0, 6);
      if (byNumber.length === 1 || !result.set) return byNumber;
      // Varias ediciones comparten número (sets distintos): afinar por nombre del set.
      var wantSet = result.set.toLowerCase().trim();
      var bySet = byNumber.filter(function(c) {
        var setName = (c.set && c.set.name) ? c.set.name.toLowerCase() : '';
        return setName && (setName.indexOf(wantSet) !== -1 || wantSet.indexOf(setName) !== -1);
      });
      return bySet.length > 0 ? bySet : byNumber;
    });
  }

  function showTcgAddMatchStep(candidates, scannedLang) {
    tcgAddStepLink.hidden = true;
    tcgAddStepForm.hidden = true;
    tcgAddStepMatch.hidden = false;
    tcgAddMatchStatus.textContent = candidates.length === 1
      ? 'Encontré esta carta en el catálogo. ¿Es la que has escaneado?'
      : 'Encontré varias cartas parecidas. Toca la que has escaneado:';
    tcgAddMatchList.innerHTML = '';
    candidates.forEach(function(card) {
      var setLabel = card.set ? card.set.name : '';
      var num = tcgCardLocalNumber(card);
      var row = document.createElement('button');
      row.type = 'button';
      row.className = 'tcg-add-match-row';
      row.innerHTML =
        (card.image ? '<img src="' + tcgCardImageUrl(card.image, 'low') + '" alt="" referrerpolicy="no-referrer">' : '<span class="ph"></span>') +
        '<span><span class="tcg-add-match-name">' + shareEscapeHtml(card.name) + '</span>' +
        '<span class="tcg-add-match-meta">' + shareEscapeHtml(setLabel) + (num ? ' \u00b7 #' + shareEscapeHtml(num) : '') + '</span></span>';
      row.addEventListener('click', function() { confirmScannedCardMatch(card, scannedLang); });
      tcgAddMatchList.appendChild(row);
    });
  }

  // La carta escogida YA existe en el catálogo: se marca como poseída directamente, sin
  // crear ninguna carta nueva/duplicada. El idioma que se guarda es el que leyó la IA en la
  // foto (scannedLang) — NO el idioma del endpoint que encontró la coincidencia, ya que en
  // TCGdex el mismo id de carta se puede consultar en cualquier idioma indistintamente, así
  // que ese dato no dice nada sobre el idioma real en que está impresa la carta física.
  function confirmScannedCardMatch(card, scannedLang) {
    var slug = speciesSlug(card.name || '');
    var setLabel = card.set ? card.set.name : (card.id.split('-')[0] || '');
    tcgOwned.add(card.id);
    tcgOwnedMeta[card.id] = { slug: slug, setName: setLabel, number: tcgCardLocalNumber(card), lang: (scannedLang && isValidTcgLangCode(scannedLang)) ? scannedLang : '' };
    saveTcgOwned();
    saveTcgOwnedMeta();
    markPokedexOwnedBySlug(slug);

    // Si esta carta ya está pintada en la rejilla (misma búsqueda activa), se marca ahí
    // mismo al momento, sin esperar a rehacer la búsqueda.
    var wrap = tcgGridEl.querySelector('[data-card-id="' + card.id + '"]');
    if (wrap) {
      wrap.classList.add('owned');
      refreshTcgCardVisibility(wrap);
      updateTcgCheckBadge(wrap, card.id);
    }

    if (tcgAddFromScan) {
      continueScanningNextCard(card.name);
    } else {
      closeTcgAddPopup();
    }
  }

  tcgAddMatchManualLink.addEventListener('click', function() {
    if (tcgPendingScanPrefill && tcgPendingScanPrefill.lang && isValidTcgLangCode(tcgPendingScanPrefill.lang)) {
      tcgAddLangSelect.value = tcgPendingScanPrefill.lang;
    }
    showTcgAddForm(
      tcgPendingScanPrefill || {},
      'No la encontré en el catálogo con esos datos. Revisa y añádela a mano.',
      false
    );
  });

  function scanCardPhoto(file) {
    tcgAddScanBtn.disabled = true;
    tcgAddAnalyzeBtn.disabled = true;
    tcgAddLinkStatus.hidden = false;
    tcgAddLinkStatus.className = 'tcg-add-status';
    tcgAddLinkStatus.textContent = 'Leyendo la foto\u2026';

    resizeImageFile(file, 1024)
      .then(function(base64) {
        tcgScanPreviewImg.src = 'data:image/jpeg;base64,' + base64;
        tcgScanPreview.hidden = false;
        tcgScanPreview.classList.add('is-scanning');
        return callGroqCardScan(base64);
      })
      .then(function(result) {
        if (!result) {
          tcgAddScanBtn.disabled = false;
          tcgAddAnalyzeBtn.disabled = false;
          tcgAddLinkStatus.hidden = true;
          tcgScanPreview.hidden = true;
          tcgScanPreview.classList.remove('is-scanning');
          showTcgAddForm({}, 'No he podido identificar la carta en la foto. Rellena los datos a mano.', true);
          return;
        }
        tcgAddLinkStatus.textContent = 'Buscándola en el catálogo\u2026';
        tcgPendingScanPrefill = { cardName: result.name, setName: result.set || '', number: result.number || '', lang: result.lang || '' };
        return findScannedCardCandidates(result).then(function(candidates) {
          tcgAddScanBtn.disabled = false;
          tcgAddAnalyzeBtn.disabled = false;
          tcgAddLinkStatus.hidden = true;
          tcgScanPreview.hidden = true;
          tcgScanPreview.classList.remove('is-scanning');
          tcgAddFromScan = true;
          if (candidates.length > 0) {
            showTcgAddMatchStep(candidates, result.lang);
          } else {
            if (result.lang && isValidTcgLangCode(result.lang)) tcgAddLangSelect.value = result.lang;
            showTcgAddForm(
              { cardName: result.name, setName: result.set || '', number: result.number || '' },
              'No la encontré en el catálogo, así que se guardará como carta añadida a mano. Revisa los datos antes de confirmar.',
              false
            );
          }
        });
      })
      .catch(function(err) {
        tcgAddScanBtn.disabled = false;
        tcgAddAnalyzeBtn.disabled = false;
        tcgScanPreview.hidden = true;
        tcgScanPreview.classList.remove('is-scanning');
        var isAuthError = err && /HTTP 401/.test(err.message || '');
        showTcgAddForm(
          {},
          isAuthError
            ? 'El servicio de IA no acepta la petición. Revisa la configuración de Groq.'
            : 'No se pudo consultar la IA. Rellena los datos a mano.',
          true
        );
      });
  }

  tcgAddScanBtn.addEventListener('click', function() {
    if (!aiWorkerEnabled) {
      tcgAddLinkStatus.hidden = false;
      tcgAddLinkStatus.className = 'tcg-add-status is-error';
      tcgAddLinkStatus.textContent = 'El servicio de IA no está activado. Revisa Ajustes.';
      return;
    }
    tcgScanFileInput.value = '';
    tcgScanFileInput.click();
  });

  tcgScanFileInput.addEventListener('change', function() {
    var file = tcgScanFileInput.files && tcgScanFileInput.files[0];
    if (file) scanCardPhoto(file);
  });

  tcgAddAnalyzeBtn.addEventListener('click', function() {
    tcgAddFromScan = false;
    var url = tcgAddUrlInput.value.trim();
    if (!url) {
      tcgAddLinkStatus.hidden = false;
      tcgAddLinkStatus.textContent = 'Pega antes un enlace de Cardmarket.';
      tcgAddLinkStatus.className = 'tcg-add-status is-error';
      return;
    }
    tcgAddAnalyzeBtn.disabled = true;
    tcgAddAnalyzeBtn.textContent = 'Analizando…';
    tcgAddLinkStatus.hidden = false;
    tcgAddLinkStatus.className = 'tcg-add-status';
    tcgAddLinkStatus.textContent = 'Leyendo los datos de la carta…';

    var urlParts = parseCardmarketUrlParts(url);
    if (!urlParts) {
      tcgAddAnalyzeBtn.disabled = false;
      tcgAddAnalyzeBtn.textContent = 'Analizar enlace';
      showTcgAddForm(
        { cardmarketUrl: url },
        'No reconozco ese enlace como una ficha de carta de Cardmarket. Rellena los datos a mano.',
        true
      );
      return;
    }

    fetchCardmarketExtras(url).then(function(extras) {
      tcgAddAnalyzeBtn.disabled = false;
      tcgAddAnalyzeBtn.textContent = 'Analizar enlace';
      var prefill = {
        cardName: urlParts.cardName,
        setName: urlParts.setName,
        number: extras.number || '',
        image: extras.image || '',
        cardmarketUrl: url
      };
      var gotExtras = !!(extras.number || extras.image);
      showTcgAddForm(
        prefill,
        gotExtras
          ? 'Datos detectados. Revísalos antes de añadir la carta.'
          : 'Se leyó el nombre y el set desde el enlace, pero no se pudo leer el número ni la imagen automáticamente. Complétalos a mano si los tienes.',
        !gotExtras
      );
    });
  });

  // Tras añadir una carta que vino de un escaneo, no cerramos el panel: se vuelve al primer
  // paso (donde ya está el botón de escanear) para poder encadenar cartas de un tirón sin
  // reabrir el panel cada vez. Cualquier otra vía (enlace, a mano, editar) sigue cerrando
  // como siempre.
  function continueScanningNextCard(addedName) {
    tcgAddFromScan = false;
    tcgEditingEntry = null;
    tcgAddStepForm.hidden = true;
    tcgAddStepMatch.hidden = true;
    tcgAddStepLink.hidden = false;
    tcgAddUrlInput.value = '';
    tcgAddLinkStatus.hidden = false;
    tcgAddLinkStatus.className = 'tcg-add-status is-ok';
    tcgAddLinkStatus.textContent = ' \u201c' + addedName + '\u201d añadida. Escanea la siguiente o cierra este panel.';
    tcgAddLinkStatus.insertAdjacentHTML('afterbegin', ICO.tick);
    // A diferencia del panel normal (donde el Pokémon activo se queda "pegado" a propósito),
    // en una tanda de escaneos cada foto suele ser de un Pokémon distinto: se borra el
    // contexto para que cada carta se archive según lo que identifique la IA, no según lo
    // que se estuviera buscando cuando se abrió el panel por primera vez.
    tcgAddPopup.dataset.contextName = '';
    tcgAddPopup.dataset.contextSlug = '';
    tcgAddContextNote.hidden = false;
    tcgAddContextNote.textContent = 'Cada carta escaneada se archivará según el Pokémon que identifique la IA.';
  }

  tcgAddSubmitBtn.addEventListener('click', function() {
    var displayName = tcgAddNameInput.value.trim();
    if (!displayName) {
      tcgAddFormStatus.hidden = false;
      tcgAddFormStatus.textContent = 'Escribe al menos el nombre del Pokémon.';
      tcgAddFormStatus.className = 'tcg-add-status is-error';
      tcgAddNameInput.focus();
      return;
    }

    if (tcgEditingEntry) {
      var editEntry = tcgEditingEntry;
      editEntry.displayName = displayName;
      editEntry.setName = tcgAddSetInput.value.trim();
      editEntry.number = tcgAddNumberInput.value.trim();
      editEntry.lang = tcgAddLangSelect.value;
      editEntry.image = tcgAddImageInput.value.trim() || null;
      editEntry.cardmarketUrl = tcgAddSubmitBtn.dataset.cardmarketUrl || '';
      tcgCustom[editEntry.id] = editEntry;
      saveTcgCustom();
      // Persistir también la imagen de una carta manual en el almacenamiento compartido.
      // La carta sigue siendo local hasta que exista sincronización de colección, pero la
      // imagen ya no depende del teléfono original.
      if (editEntry.image) publishTcgSharedImage(editEntry.id, editEntry.image, function(storedUrl) {
        if (tcgCustom[editEntry.id]) { tcgCustom[editEntry.id].image = storedUrl; saveTcgCustom(); }
      });
      closeTcgAddPopup();

      // Reconstruimos la carta en el sitio donde estaba para que se vea el cambio (ej. la
      // nueva imagen) al momento, sin tener que rehacer la búsqueda.
      var oldNode = tcgGridEl.querySelector('[data-card-id="' + editEntry.id + '"]');
      if (oldNode) oldNode.replaceWith(buildCustomTcgCard(editEntry));
      return;
    }

    var slug = tcgAddPopup.dataset.contextSlug || speciesSlug(displayName);
    var id = 'custom-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
    var entry = {
      id: id,
      slug: slug,
      displayName: displayName,
      setName: tcgAddSetInput.value.trim(),
      number: tcgAddNumberInput.value.trim(),
      lang: tcgAddLangSelect.value,
      image: tcgAddImageInput.value.trim() || null,
      cardmarketUrl: tcgAddSubmitBtn.dataset.cardmarketUrl || '',
      addedAt: Date.now()
    };
    tcgCustom[id] = entry;
    saveTcgCustom();
    // Guardar una copia Cloudflare de la imagen introducida por URL.
    if (entry.image) publishTcgSharedImage(id, entry.image, function(storedUrl) {
      if (tcgCustom[id]) { tcgCustom[id].image = storedUrl; saveTcgCustom(); }
    });
    tcgOwned.add(id);
    tcgOwnedMeta[id] = { slug: slug, setName: entry.setName || 'Añadida a mano' };
    saveTcgOwned();
    saveTcgOwnedMeta();
    markPokedexOwnedBySlug(slug);

    // Si la búsqueda actual es la de este mismo Pokémon, la mostramos al momento.
    var currentSlug = speciesSlug((tcgLastResults && tcgLastResults.englishName) || tcgSearchInput.value.trim() || '');
    if (currentSlug === slug) appendCustomCardsToGridBySlug(slug);

    if (tcgAddFromScan) {
      continueScanningNextCard(displayName);
    } else {
      closeTcgAddPopup();
    }
  });

  var tcgCardDetailCache = {};

  function formatEuro(value) {
    if (typeof value !== 'number' || isNaN(value)) return null;
    return value.toFixed(2).replace('.', ',') + ' \u20ac';
  }

  function fetchTcgCardDetail(id, lang) {
    var key = lang + ':' + id;
    if (tcgCardDetailCache[key]) return tcgCardDetailCache[key];
    var promise = tcgFetchJson('https://api.tcgdex.net/v2/' + encodeURIComponent(lang) + '/cards/' + encodeURIComponent(id))
      .catch(function() { return null; });
    tcgCardDetailCache[key] = promise;
    return promise;
  }

  // Pinta la sección de precios de Cardmarket dentro del visor de la carta.
  function renderTcgLightboxPricing(detail) {
    var cm = detail && detail.pricing && detail.pricing.cardmarket;
    if (!cm) {
      tcgLightboxPriceBodyEl.innerHTML = '<p class="tcg-lightbox-price-note">No hay datos de precio disponibles para esta carta.</p>';
      return;
    }
    var avg = formatEuro(cm.avg);
    var low = formatEuro(cm.low);
    var trend = formatEuro(cm.trend);
    if (!avg && !low && !trend) {
      tcgLightboxPriceBodyEl.innerHTML = '<p class="tcg-lightbox-price-note">No hay datos de precio disponibles para esta carta.</p>';
      return;
    }
    var cells = [
      ['Medio', avg],
      ['M\u00ednimo', low],
      ['Tendencia', trend]
    ];
    var grid = document.createElement('div');
    grid.className = 'tcg-lightbox-price-grid';
    cells.forEach(function(pair) {
      var cell = document.createElement('div');
      cell.className = 'tcg-lightbox-price-cell';
      var label = document.createElement('span');
      label.className = 'tcg-lightbox-price-cell-label';
      label.textContent = pair[0];
      var value = document.createElement('span');
      value.className = 'tcg-lightbox-price-cell-value';
      value.textContent = pair[1] || '\u2014';
      cell.appendChild(label);
      cell.appendChild(value);
      grid.appendChild(cell);
    });
    tcgLightboxPriceBodyEl.innerHTML = '';
    tcgLightboxPriceBodyEl.appendChild(grid);
    var note = document.createElement('p');
    note.className = 'tcg-lightbox-price-note';
    note.textContent = 'Precio de venta habitual (no foil), en euros. Puede variar seg\u00fan estado y vendedor.';
    tcgLightboxPriceBodyEl.appendChild(note);
  }

  function renderTcgLightboxBadges(detail) {
    try { if (window.pcHolo) window.pcHolo.set(detail); } catch (e) {}
    tcgLightboxBadgesEl.innerHTML = '';
    if (!detail) return;
    var badges = [];
    if (detail.rarity) badges.push(detail.rarity);
    if (typeof detail.hp === 'number') badges.push(detail.hp + ' HP');
    if (Array.isArray(detail.types)) detail.types.forEach(function(t) { badges.push(t); });
    if (detail.illustrator) badges.push('Ilustr.: ' + detail.illustrator);
    badges.forEach(function(text) {
      var badge = document.createElement('span');
      badge.className = 'tcg-lightbox-badge';
      badge.textContent = text;
      tcgLightboxBadgesEl.appendChild(badge);
    });
  }

  var tcgFixCtx = null;
  function openTcgLightbox(url, alt, card, englishName, setLabel, lang) {
    tcgFixCtx = (card && card.id) ? { card: card, alt: alt || '', englishName: englishName || '', setLabel: setLabel || '' } : null;
    var fixBtn = document.getElementById('tcg-lightbox-fiximg');
    if (fixBtn) fixBtn.hidden = !tcgFixCtx;
    var askBtn = document.getElementById('tcg-lightbox-ask');
    if (askBtn) askBtn.hidden = !tcgFixCtx;
    try { uxRenderCardChart(tcgFixCtx ? tcgFixCtx.card.id : ''); } catch (e) {}
    tcgLightboxImg.src = url;
    tcgLightboxImg.alt = alt || '';
    tcgLightboxImg.onerror = null;
    tcgLightboxEl.hidden = false;
    try { if (window.pcHolo) window.pcHolo.reset(); } catch (e) {}

    var displayName = alt || (card && card.name) || '';
    tcgLightboxNameEl.textContent = displayName;
    tcgLightboxMetaEl.textContent = setLabel || '';
    tcgLightboxBadgesEl.innerHTML = '';
    tcgLightboxPriceBodyEl.innerHTML = '<p class="tcg-lightbox-price-note">Consultando precio en Cardmarket\u2026</p>';
    tcgLightboxEl.dataset.cardId = (card && card.id) || '';
    renderTcgLightboxOwnedBox((card && card.id) || '');

    var num = card ? tcgCardLocalNumber(card) : '';
    var fallbackUrl = cardmarketCardSearchUrl(englishName || displayName, num, null);
    tcgLightboxCardmarketLink.href = fallbackUrl;

    if (!card || !card.id) return;
    var fetchLang = lang || (card._matchLang) || (tcgLang !== 'all' ? tcgLang : 'en');
    var requestToken = card.id + ':' + fetchLang;
    tcgLightboxEl.dataset.token = requestToken;

    var hasKnownImage = !!card.image;
    var resolvedSetCode = null;

    var setIdForLink = card.id && card.id.lastIndexOf('-') !== -1 ? card.id.slice(0, card.id.lastIndexOf('-')) : null;
    var setInfoPromise = setIdForLink ? ensureSetInfo(setIdForLink) : Promise.resolve(null);
    setInfoPromise.then(function(info) {
      if (tcgLightboxEl.dataset.token !== requestToken || !info || !info.tcgOnline) return;
      resolvedSetCode = info.tcgOnline;
      tcgLightboxCardmarketLink.href = cardmarketCardSearchUrl(englishName || displayName, num, resolvedSetCode);
    });

    // Último recurso cuando TCGdex no tiene foto y/o precio para esta edición (típico en
    // japonés): buscamos la carta directamente en Cardmarket con el mismo criterio nombre + set
    // + número que usa el enlace de abajo, y si encontramos una ficha usamos su miniatura y/o su
    // precio. Es "mejor esfuerzo": puede fallar, o dar con una edición ligeramente distinta si el
    // nombre no encaja del todo bien.
    function tryCardmarketFallback(needsImage, needsPrice) {
      if (!needsImage && !needsPrice) return;
      setInfoPromise.then(function() {
        if (tcgLightboxEl.dataset.token !== requestToken) return;
        fetchCardmarketFallback(englishName || displayName, num, resolvedSetCode).then(function(fb) {
          if (tcgLightboxEl.dataset.token !== requestToken || !fb) return;
          if (needsImage && fb.image) {
            tcgLightboxImg.onerror = null;
            tcgLightboxImg.src = fb.image;
          }
          if (needsPrice && fb.price) renderTcgLightboxPricing({ pricing: { cardmarket: fb.price } });
          if (fb.url) tcgLightboxCardmarketLink.href = fb.url;
        });
      });
    }

    if (hasKnownImage) {
      tcgLightboxImg.onerror = function() { tryCardmarketFallback(true, false); };
    }

    fetchTcgCardDetail(card.id, fetchLang).then(function(detail) {
      if (tcgLightboxEl.dataset.token !== requestToken) return; // el usuario ya abrió otra carta
      renderTcgLightboxBadges(detail);
      var cm = detail && detail.pricing && detail.pricing.cardmarket;
      var hasPrice = !!(cm && (typeof cm.avg === 'number' || typeof cm.trend === 'number' || typeof cm.low === 'number'));
      renderTcgLightboxPricing(detail);
      if (detail && detail.set && detail.set.name) {
        var localNum = detail.localId || num;
        tcgLightboxMetaEl.textContent = detail.set.name + (localNum ? ' \u00b7 #' + localNum : '');
      }
      tryCardmarketFallback(!hasKnownImage, !hasPrice);
    });
  }

  // Busca la carta directamente en Cardmarket (mismo criterio nombre + set + número de
  // cardmarketCardSearchUrl) y, del primer resultado, saca el enlace a su ficha y una miniatura;
  // luego reutiliza fetchManualCardmarketPrice sobre esa ficha para leer el precio. Se cachea por
  // combinación de nombre/número/set para no repetir la búsqueda si se vuelve a abrir la carta.
  var tcgCardmarketFallbackCache = {};

  function fetchCardmarketFallback(englishName, localNum, setCode) {
    var key = (englishName || '') + '|' + (localNum || '') + '|' + (setCode || '');
    if (tcgCardmarketFallbackCache[key]) return tcgCardmarketFallbackCache[key];
    var searchUrl = cardmarketCardSearchUrl(englishName, localNum, setCode);
    var promise = fetchViaProxies(searchUrl)
      .then(function(res) { return res.text(); })
      .then(function(html) {
        var linkMatch = html.match(/href="(https:\/\/www\.cardmarket\.com\/en\/Pokemon\/Products\/Singles\/[^"]+)"/);
        if (!linkMatch) return null;
        var productUrl = linkMatch[1];
        var afterLink = html.slice(linkMatch.index, linkMatch.index + 2500);
        var imgMatch = afterLink.match(/(?:data-src|src)="(https:\/\/static\.cardmarket\.com\/img\/[^"]+)"/);
        var image = imgMatch ? imgMatch[1] : null;
        return fetchManualCardmarketPrice(productUrl).then(function(price) {
          return { url: productUrl, image: image, price: price };
        });
      })
      .catch(function() { return null; });
    tcgCardmarketFallbackCache[key] = promise;
    return promise;
  }

  // Visor de la carta para las cartas añadidas a mano: no tienen id de TCGdex, así que no
  // podemos pedir su precio a esa API como con el resto de cartas. Si la carta se guardó con
  // un enlace de Cardmarket, intentamos leer el precio directamente de esa ficha (mismo proxy
  // que ya usamos para leer la imagen y el número al añadirla); si no hay enlace o la lectura
  // falla, mostramos igualmente el enlace de búsqueda en Cardmarket para consultarlo a mano.
  var tcgManualPriceCache = {};

  function fetchManualCardmarketPrice(url) {
    if (tcgManualPriceCache[url]) return tcgManualPriceCache[url];
    var promise = fetchViaProxies(url)
      .then(function(res) { return res.text(); })
      .then(function(html) {
        function grab(label) {
          var re = new RegExp(label + '\\s*<\\/(?:dt|span|th)>\\s*<[^>]+>\\s*([0-9][0-9.,]*)\\s*(?:&nbsp;|\\s)*(?:\\u20ac|EUR)', 'i');
          var m = html.match(re);
          return m ? parseFloat(m[1].replace(/\./g, '').replace(',', '.')) : null;
        }
        var price = {
          trend: grab('Price\\s*Trend'),
          avg: grab('30-days\\s*average'),
          low: grab('1-day\\s*average') || grab('7-days\\s*average')
        };
        if (price.trend == null && price.avg == null && price.low == null) return null;
        return price;
      })
      .catch(function() { return null; });
    tcgManualPriceCache[url] = promise;
    return promise;
  }

  // ---------- Hucha: valor total de la colección ----------
  // Reutiliza los mismos dos orígenes de precio que ya usa el visor de cada carta suelta:
  // la API de TCGdex (primera parte, sin proxy) para cartas del catálogo, y el scraping de
  // la ficha de Cardmarket (con proxy) para las añadidas a mano. Aquí solo se agregan.

  var HUCHA_TTL_MS = 24 * 60 * 60 * 1000; // no volver a pedir un precio antes de 24h
  var HUCHA_CONCURRENCY = 3; // varias cartas a la vez, pero sin bombardear los proxies
  var PRICE_DROP_THRESHOLD = 0.10; // avisar si una carta baja un 10% o más desde la última vez que se consultó
  var HUCHA_HISTORY_MAX = 180; // ~medio año de puntos diarios, de sobra para la gráfica

  // Se usa el precio de tendencia; si una carta no lo tiene (pasa a veces) se cae a los
  // otros dos para no dejarla fuera del total sin más.
  function pickCardmarketPrice(cm) {
    if (!cm) return null;
    if (typeof cm.trend === 'number') return cm.trend;
    if (typeof cm.avg === 'number') return cm.avg;
    if (typeof cm.low === 'number') return cm.low;
    return null;
  }

  // TCGdex puede incluir precios solo en variants_detailed aunque la carta no tenga
  // pricing agregado. Aprovecha la primera variante con precio válido en ese caso.
  function pickTcgCardmarketPrice(detail) {
    if (!detail) return null;
    var price = pickCardmarketPrice(detail.pricing && detail.pricing.cardmarket);
    if (price !== null) return price;
    var variants = Array.isArray(detail.variants_detailed) ? detail.variants_detailed : [];
    for (var i = 0; i < variants.length; i++) {
      price = pickCardmarketPrice(variants[i] && variants[i].pricing && variants[i].pricing.cardmarket);
      if (typeof price === 'number' && price > 0) return price;
    }
    return null;
  }

  function fetchHuchaCardPrice(id) {
    if (id.indexOf('custom-') === 0) {
      var entry = tcgCustom[id];
      if (!entry || !entry.cardmarketUrl) return Promise.resolve(null);
      return fetchManualCardmarketPrice(entry.cardmarketUrl).then(pickCardmarketPrice);
    }
    var meta = tcgOwnedMeta[id] || tcgSavedMeta[id] || {};
    var lang = typeof tcgInferCardLang === 'function' ? tcgInferCardLang(meta, id) : (meta.lang || 'en');
    if (tcgCardmarketUrls[id]) {
      return fetchManualCardmarketPrice(tcgCardmarketUrls[id]).then(function(cm) {
        var v = pickCardmarketPrice(cm);
        if (v !== null) return v;
        return fetchHuchaCardPriceTcgdex(id, lang);
      });
    }
    return fetchHuchaCardPriceTcgdex(id, lang).then(function(v) {
      if (v !== null) return v;
      // TCGdex no trae precio (típico de cartas japonesas): se busca la carta en Cardmarket sola.
      return resolveCardmarketUrl(id, lang).then(function(url) {
        if (!url) return null;
        return fetchManualCardmarketPrice(url).then(pickCardmarketPrice);
      });
    });
  }

  var TCG_CM_MISS_KEY = 'pokecheck_tcg_cm_miss_v1';
  var tcgCmMiss = {};
  try { tcgCmMiss = JSON.parse(localStorage.getItem(TCG_CM_MISS_KEY) || '{}') || {}; } catch (e) { tcgCmMiss = {}; }
  var CM_LANG_ID = { en: 1, fr: 2, de: 3, es: 4, it: 5, 'zh-cn': 6, ja: 7, pt: 8, ko: 10, 'zh-tw': 11 };

  // Busca la carta en Cardmarket por nombre + número y guarda el enlace que mejor encaja.
  // Si hay duda (varias parecidas sin poder distinguirlas) no adivina: no guarda nada.
  function resolveCardmarketUrl(id, lang) {
    if (tcgCardmarketUrls[id]) return Promise.resolve(tcgCardmarketUrls[id]);
    var miss = tcgCmMiss[id];
    if (miss && Date.now() - miss < 7 * 24 * 60 * 60 * 1000) return Promise.resolve(null);
    var meta = tcgOwnedMeta[id] || tcgSavedMeta[id] || {};
    return fetchTcgCardDetail(id, lang).then(function(detail) {
      var name = formatName(tcgMetaSlug(meta) || '') || (detail && detail.name) || '';
      var number = String((detail && detail.localId) || meta.number || '').replace(/\D/g, '').replace(/^0+/, '');
      var setName = tcgMetaSetName(meta) || (detail && detail.set && detail.set.name) || '';
      if (!name) return null;
      var q = encodeURIComponent(name + (number ? ' ' + number : ''));
      var langId = CM_LANG_ID[lang];
      var searchUrl = 'https://www.cardmarket.com/en/Pokemon/Products/Search?searchString=' + q + (langId && lang !== 'en' ? '&language=' + langId : '');
      return fetchViaProxies(searchUrl)
        .then(function(res) { return res.text(); })
        .then(function(html) {
          var seen = {}, cands = [], re = /href="((?:https?:\/\/www\.cardmarket\.com)?\/[a-z]{2}\/Pokemon\/Products\/Singles\/[^"#?]+)/gi, m;
          while ((m = re.exec(html))) { if (!seen[m[1]]) { seen[m[1]] = 1; cands.push(m[1]); } }
          var nameToks = name.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
          var setToks = setName.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(function(t) { return t.length > 2; });
          var best = null, bestScore = 0, tie = false;
          cands.forEach(function(u) {
            var parts = u.split('/Singles/')[1].split('/');
            var setSlug = (parts[0] || '').toLowerCase(), cardSlug = (parts[1] || '').toLowerCase();
            var cardToks = cardSlug.split(/[-+]/);
            if (!nameToks.every(function(t) { return cardSlug.indexOf(t) !== -1; })) return;
            var score = 10;
            if (number) {
              var hasNum = cardToks.some(function(t) { var d = t.replace(/\D/g, '').replace(/^0+/, ''); return d === number; });
              if (hasNum) score += 20; else return;
            }
            setToks.forEach(function(t) { if (setSlug.indexOf(t) !== -1) score += 3; });
            if (score > bestScore) { best = u; bestScore = score; tie = false; } else if (score === bestScore) tie = true;
          });
          if (!best || tie) { tcgCmMiss[id] = Date.now(); try { localStorage.setItem(TCG_CM_MISS_KEY, JSON.stringify(tcgCmMiss)); } catch (e) {} return null; }
          if (best.charAt(0) === '/') best = 'https://www.cardmarket.com' + best;
          tcgCardmarketUrls[id] = best;
          saveTcgCardmarketUrls();
          return best;
        });
    }).catch(function() { return null; });
  }

  function fetchHuchaCardPriceTcgdex(id, lang) {
    return fetchTcgCardDetail(id, lang).then(function(detail) {
      var pr = pickTcgCardmarketPrice(detail);
      if (pr !== null || lang === 'en') return pr;
      return fetchTcgCardDetail(id, 'en').then(function(d2) {
        return pickTcgCardmarketPrice(d2);
      });
    });
  }

  // Recorre las cartas poseídas y solo pide precio de las que no estén en caché o lleven
  // más de un día ahí (o todas, si force=true, para el botón de refresco manual). Pinta el
  // total al momento con lo que ya hubiera en caché, y lo repinta cuando termina el resto.
  function refreshHuchaPrices(force) {
    if (huchaRefreshing) return;
    var now = Date.now();
    var pending = Array.from(tcgOwned).filter(function(id) {
      var cached = huchaPriceCache[id];
      var meta = tcgOwnedMeta[id] || tcgSavedMeta[id] || {};
      var wantedLang = typeof tcgInferCardLang === 'function' ? tcgInferCardLang(meta, id) : (meta.lang || 'en');
      return force || !cached || cached.lang !== wantedLang || (now - cached.at) > HUCHA_TTL_MS;
    });
    if (pending.length === 0) { renderHuchaTotal(); return; }

    huchaRefreshing = true;
    renderHuchaTotal();

    var drops = [];
    var i = 0;
    function next() {
      if (i >= pending.length) return Promise.resolve();
      var id = pending[i++];
      var previous = huchaPriceCache[id];
      var lmeta = tcgOwnedMeta[id] || tcgSavedMeta[id] || {};
      var lang = id.indexOf('custom-') === 0 ? (lmeta.lang || 'en') : tcgInferCardLang(lmeta, id);
      return fetchHuchaCardPrice(id)
        .then(function(price) {
          if (typeof price === 'number' && previous && typeof previous.price === 'number' && previous.price > 0) {
            var change = (price - previous.price) / previous.price;
            if (change <= -PRICE_DROP_THRESHOLD) {
              var meta = tcgOwnedMeta[id];
              drops.push({ name: meta ? formatName(tcgMetaSlug(meta) || '') : id, from: previous.price, to: price, pct: change });
            }
          }
          // Solo se guarda el precio inmediatamente anterior (no un histórico completo) para
          // poder mostrar "quién ha subido/bajado" desde la última vez que se consultó.
          var prevPrice = (previous && typeof previous.price === 'number') ? previous.price : null;
          huchaPriceCache[id] = { price: price, at: Date.now(), prevPrice: prevPrice, lang: lang };
        })
        .catch(function() { huchaPriceCache[id] = { price: null, at: Date.now(), lang: lang }; })
        .then(next);
    }
    var workers = [];
    for (var w = 0; w < HUCHA_CONCURRENCY; w++) workers.push(next());
    Promise.all(workers).catch(function() {}).then(function() {
      huchaRefreshing = false;
      // Cartas que ya no están en la colección no necesitan seguir ocupando la caché.
      Object.keys(huchaPriceCache).forEach(function(id) { if (!tcgOwned.has(id)) delete huchaPriceCache[id]; });
      saveHuchaCache();
      recordHuchaSnapshot();
      renderHuchaTotal();
      if (drops.length > 0) notifyPriceDrops(drops);
    });
  }

  // Aviso local (Notification API del propio navegador, sin service worker ni servidor).
  // Solo se llama justo después de un refresco de la hucha, así que solo puede avisar de
  // bajadas ocurridas entre dos veces que se abrió la app o las Estadísticas.
  function notifyPriceDrops(drops) {
    if (!priceAlertsEnabled) return;
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    var title, body;
    if (drops.length === 1) {
      title = drops[0].name + ' ha bajado de precio';
      body = formatEuro(drops[0].from) + ' \u2192 ' + formatEuro(drops[0].to) + ' (' + Math.round(drops[0].pct * 100) + '%)';
    } else {
      title = drops.length + ' cartas han bajado de precio';
      body = drops.slice(0, 5).map(function(d) { return d.name + ' ' + Math.round(d.pct * 100) + '%'; }).join(', ') + (drops.length > 5 ? '\u2026' : '');
    }
    try { new Notification(title, { body: body }); } catch (e) {}
  }

  function computeHuchaTotal() {
    var total = 0, known = 0, invested = 0, gain = 0, gainKnown = 0;
    tcgOwned.forEach(function(id) {
      var qty = tcgQuantityOf(id);
      var cached = huchaPriceCache[id];
      var price = (cached && typeof cached.price === 'number') ? cached.price : null;
      if (price !== null) { total += price * qty; known++; }
      var paid = tcgPricePaid[id];
      if (typeof paid === 'number') {
        invested += paid * qty;
        if (price !== null) { gain += (price - paid) * qty; gainKnown++; }
      }
    });
    return { total: total, known: known, ownedCount: tcgOwned.size, invested: invested, gain: gain, gainKnown: gainKnown };
  }

  // La carta más "vieja" en caché marca cómo de desactualizado podría estar el total.
  function huchaOldestCacheAt() {
    var oldest = null;
    tcgOwned.forEach(function(id) {
      var cached = huchaPriceCache[id];
      if (cached && (oldest === null || cached.at < oldest)) oldest = cached.at;
    });
    return oldest;
  }

  function huchaRelativeTime(ts) {
    if (!ts) return null;
    var mins = Math.round((Date.now() - ts) / 60000);
    if (mins < 1) return 'justo ahora';
    if (mins < 60) return 'hace ' + mins + ' min';
    var hours = Math.round(mins / 60);
    if (hours < 24) return 'hace ' + hours + ' h';
    return 'hace ' + Math.round(hours / 24) + ' d';
  }

  function recordHuchaSnapshot() {
    var stats = computeHuchaTotal();
    if (stats.ownedCount === 0) return;
    var today = new Date().toISOString().slice(0, 10);
    var last = huchaHistory[huchaHistory.length - 1];
    if (last && last.date === today) {
      last.total = stats.total;
    } else {
      huchaHistory.push({ date: today, total: stats.total });
      if (huchaHistory.length > HUCHA_HISTORY_MAX) huchaHistory = huchaHistory.slice(-HUCHA_HISTORY_MAX);
    }
    saveHuchaHistory();
  }

  var huchaRange = 30;
  function renderHuchaSparkline() {
    if (!huchaSparklineEl) return;
    if (huchaHistory.length < 2) { huchaSparklineEl.hidden = true; huchaSparklineEl.innerHTML = ''; return; }
    var points = huchaRange ? huchaHistory.slice(-huchaRange) : huchaHistory.slice();
    if (points.length < 2) points = huchaHistory.slice(-2);
    var values = points.map(function(p) { return p.total; });
    var min = Math.min.apply(null, values), max = Math.max.apply(null, values);
    var range = max - min || 1;
    var w = 300, h = 72, pad = 4;
    var step = (w - pad * 2) / (points.length - 1);
    var coords = values.map(function(v, i) {
      return (pad + i * step).toFixed(1) + ',' + (h - pad - ((v - min) / range) * (h - pad * 2)).toFixed(1);
    });
    var first = values[0], last = values[values.length - 1], diff = last - first;
    var up = diff >= 0, color = up ? '#2f9e5b' : '#d9485f';
    var pct = first > 0 ? Math.round(diff / first * 1000) / 10 : 0;
    var short = function(d) { var x = String(d).split('-'); return x[2] + '/' + x[1]; };
    var tabs = [[7, '7 d'], [30, '30 d'], [0, 'Todo']].map(function(r) {
      return '<button type="button" data-range="' + r[0] + '" class="' + (r[0] === huchaRange ? 'is-active' : '') + '">' + r[1] + '</button>';
    }).join('');
    huchaSparklineEl.hidden = false;
    huchaSparklineEl.innerHTML = '<div class="hucha-range">' + tabs + '</div>' +
      '<svg viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none">' +
      '<polygon points="' + pad + ',' + h + ' ' + coords.join(' ') + ' ' + (w - pad) + ',' + h + '" fill="' + color + '" fill-opacity=".14"/>' +
      '<polyline points="' + coords.join(' ') + '" fill="none" stroke="' + color + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>' +
      '<div class="hucha-chart-foot"><span>' + short(points[0].date) + ' \u00b7 ' + formatEuro(first) + '</span>' +
      '<span class="' + (up ? 'is-up' : 'is-down') + '">' + (up ? '+' : '') + formatEuro(diff) + ' (' + (up ? '+' : '') + pct + '%)</span></div>';
    huchaSparklineEl.querySelectorAll('.hucha-range button').forEach(function(btn) {
      btn.addEventListener('click', function() { huchaRange = parseInt(btn.getAttribute('data-range'), 10); renderHuchaSparkline(); });
    });
  }

  function renderHuchaTotal() {
    if (!huchaValueEl) return;
    var stats = computeHuchaTotal();
    huchaValueEl.textContent = formatEuro(stats.total) || '0,00 \u20ac';
    var subParts = [];
    if (stats.ownedCount === 0) {
      subParts.push('Aún no tienes cartas marcadas.');
    } else {
      subParts.push(stats.known + ' / ' + stats.ownedCount + ' con precio');
      var rel = huchaRelativeTime(huchaOldestCacheAt());
      if (rel) subParts.push('actualizado ' + rel);
    }
    huchaSubEl.textContent = subParts.join(' \u00b7 ');
    if (stats.invested > 0 && stats.gainKnown > 0) {
      huchaGainEl.hidden = false;
      huchaGainEl.className = 'hucha-gain ' + (stats.gain >= 0 ? 'is-up' : 'is-down');
      huchaGainEl.textContent = 'Invertido ' + formatEuro(stats.invested) + ' \u00b7 ' +
        (stats.gain >= 0 ? '+' : '') + formatEuro(stats.gain) + ' (' + stats.gainKnown + ' cartas con precio pagado)';
    } else {
      huchaGainEl.hidden = true;
    }
    huchaRefreshBtn.classList.toggle('is-loading', huchaRefreshing);
    huchaRefreshBtn.disabled = huchaRefreshing;
    renderHuchaSparkline();
    renderHuchaMovers();
    renderHome();
  }

  // Top 3 subidas y top 3 bajadas desde la última vez que se consultó cada carta (no todas
  // se consultan el mismo día, así que es "desde su propio último chequeo", no una ventana
  // de 24h uniforme para toda la colección).
  function renderHuchaMovers() {
    if (!huchaMoversEl) return;
    var moves = [];
    tcgOwned.forEach(function(id) {
      var cached = huchaPriceCache[id];
      if (!cached || typeof cached.price !== 'number' || typeof cached.prevPrice !== 'number' || cached.prevPrice <= 0) return;
      var pct = (cached.price - cached.prevPrice) / cached.prevPrice;
      if (pct === 0) return;
      var meta = tcgOwnedMeta[id];
      moves.push({ name: meta ? formatName(tcgMetaSlug(meta) || '') : id, pct: pct });
    });
    if (moves.length === 0) { huchaMoversEl.hidden = true; huchaMoversEl.innerHTML = ''; return; }
    moves.sort(function(a, b) { return b.pct - a.pct; });
    var ups = moves.filter(function(m) { return m.pct > 0; }).slice(0, 3);
    var downs = moves.filter(function(m) { return m.pct < 0; }).slice(-3).reverse();
    var top = ups.concat(downs);
    huchaMoversEl.hidden = false;
    huchaMoversEl.innerHTML = '<p class="hucha-movers-title">Top subidas/bajadas</p>' +
      top.map(function(m) {
        var cls = m.pct >= 0 ? 'is-up' : 'is-down';
        var sign = m.pct >= 0 ? '+' : '';
        return '<div class="hucha-mover-row"><span class="hucha-mover-name">' + shareEscapeHtml(m.name) + '</span>' +
          '<span class="hucha-mover-pct ' + cls + '">' + sign + Math.round(m.pct * 100) + '%</span></div>';
      }).join('');
  }

  // ---------- Exportar la colección a CSV ----------
  // Para cada carta poseída obtiene nombre/set/número (de TCGdex si es una carta normal, del
  // propio registro si es añadida a mano) junto con el mismo precio que ya usa la hucha.
  function csvEscape(value) {
    var s = (value === null || value === undefined) ? '' : String(value);
    if (/[",\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function fetchCsvRowData(id) {
    if (id.indexOf('custom-') === 0) {
      var entry = tcgCustom[id] || {};
      return fetchHuchaCardPrice(id).then(function(price) {
        return {
          pokemon: entry.slug || '', card: entry.displayName || '', set: entry.setName || '',
          number: entry.number || '', lang: entry.lang ? tcgLangEntry(entry.lang)[1] : '',
          price: price, cardmarketUrl: entry.cardmarketUrl || '',
          addedAt: entry.addedAt ? new Date(entry.addedAt).toISOString().slice(0, 10) : ''
        };
      });
    }
    return fetchTcgCardDetail(id, 'en').then(function(detail) {
      var meta = tcgOwnedMeta[id] || {};
      var price = pickCardmarketPrice(detail && detail.pricing && detail.pricing.cardmarket);
      return {
        pokemon: meta.slug || '', card: (detail && detail.name) || '',
        set: (detail && detail.set && detail.set.name) || meta.setName || '',
        number: (detail && detail.localId) || meta.number || '',
        lang: meta.lang ? tcgLangEntry(meta.lang)[1] : '',
        price: price, cardmarketUrl: '', addedAt: ''
      };
    });
  }

  function exportCollectionCsv() {
    if (tcgOwned.size === 0) { showBackupStatus('Todavía no tienes ninguna carta marcada.', true); return; }
    var labelEl = csvExportBtn.querySelector('span');
    var originalLabel = labelEl.textContent;
    csvExportBtn.disabled = true;
    labelEl.textContent = 'Generando CSV\u2026';

    var ids = Array.from(tcgOwned);
    var rows = new Array(ids.length);
    var i = 0;
    function next() {
      if (i >= ids.length) return Promise.resolve();
      var idx = i;
      var id = ids[i++];
      return fetchCsvRowData(id).then(function(data) {
        var qty = tcgQuantityOf(id);
        var paid = (typeof tcgPricePaid[id] === 'number') ? tcgPricePaid[id] : null;
        var total = (typeof data.price === 'number') ? data.price * qty : null;
        rows[idx] = [
          data.pokemon, data.card, data.set, data.number, data.lang, qty,
          paid !== null ? paid.toFixed(2) : '',
          typeof data.price === 'number' ? data.price.toFixed(2) : '',
          total !== null ? total.toFixed(2) : '',
          data.addedAt, data.cardmarketUrl
        ].map(csvEscape).join(',');
      }).then(next);
    }
    var workers = [];
    for (var w = 0; w < 3; w++) workers.push(next());
    Promise.all(workers).then(function() {
      var header = ['Pokémon', 'Carta', 'Set', 'Número', 'Idioma', 'Copias', 'Precio pagado (ud.)', 'Precio actual (tendencia)', 'Valor total', 'Añadida', 'Cardmarket'].map(csvEscape).join(',');
      var csvContent = '\uFEFF' + [header].concat(rows).join('\r\n');
      var blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'coleccion-pokemon-' + new Date().toISOString().slice(0, 10) + '.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
      csvExportBtn.disabled = false;
      labelEl.textContent = originalLabel;
      showBackupStatus('CSV generado: ' + ids.length + ' cartas.');
    });
  }

  csvExportBtn.addEventListener('click', exportCollectionCsv);

  // ---------- Exportar la colección como página HTML para compartir ----------
  // Instantánea de solo lectura: nombre, set, número, cantidad y precio de cada carta que
  // tienes, en un único archivo .html sin lógica de la app ni acceso a tu localStorage. Las
  // imágenes se cargan desde TCGdex/Cardmarket igual que en la app, así que hace falta
  // conexión a internet para verlas (no es un archivo 100% offline, pero no depende de nada
  // más que ese único archivo).
  function shareEscapeHtml(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function fetchShareRowData(id) {
    var qty = tcgQuantityOf(id);
    var cachedPrice = huchaPriceCache[id];
    var price = (cachedPrice && typeof cachedPrice.price === 'number') ? cachedPrice.price : null;
    if (id.indexOf('custom-') === 0) {
      var entry = tcgCustom[id] || {};
      return Promise.resolve({
        name: entry.displayName || '', set: entry.setName || '', number: entry.number || '',
        image: entry.image || null, qty: qty, price: price
      });
    }
    return fetchTcgCardDetail(id, 'en').then(function(detail) {
      var meta = tcgOwnedMeta[id] || {};
      var overrideImg = tcgImageOverrides[id];
      return {
        name: (detail && detail.name) || formatName(meta.slug || ''),
        set: (detail && detail.set && detail.set.name) || meta.setName || '',
        number: (detail && detail.localId) || meta.number || '',
        image: overrideImg || ((detail && detail.image) ? tcgCardImageUrl(detail.image, 'low') : null),
        qty: qty, price: price
      };
    }).catch(function() {
      var meta = tcgOwnedMeta[id] || {};
      return { name: formatName(meta.slug || ''), set: meta.setName || '', number: meta.number || '', image: tcgImageOverrides[id] || null, qty: qty, price: price };
    });
  }

  function buildShareHtml(rows, opts) {
    opts = opts || {};
    var total = 0, known = 0, count = 0;
    rows.forEach(function(r) { count += r.qty; if (typeof r.price === 'number') { total += r.price * r.qty; known++; } });
    var dateStr = new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
    var cardsHtml = rows.map(function(r) {
      var img = r.image ? '<img src="' + shareEscapeHtml(r.image) + '" alt="" loading="lazy">' : '<div class="ph"></div>';
      var priceHtml = typeof r.price === 'number' ? '<span class="price">' + shareEscapeHtml(formatEuro(r.price)) + '</span>' : '';
      var qtyHtml = r.qty > 1 ? '<span class="qty">\u00d7' + r.qty + '</span>' : '';
      return '<div class="card">' + (opts.dups ? '<span class="badge">\u00d7' + r.qty + '</span>' : '') + img +
        '<div class="name">' + shareEscapeHtml(r.name) + '</div>' +
        '<div class="set">' + shareEscapeHtml(r.set) + (r.number ? ' \u00b7 #' + shareEscapeHtml(r.number) : '') + '</div>' +
        '<div class="foot">' + priceHtml + qtyHtml + '</div>' +
        '</div>';
    }).join('');
    return '<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<title>' + shareEscapeHtml(opts.title || ('Colecci\u00f3n Pok\u00e9mon \u2014 ' + rows.length + ' cartas')) + '</title><style>' +
      ':root{--bg:#14130f;--surface:#1d1b16;--border:#2c2a23;--text:#f3efe4;--text-dim:#a49d8c;--accent:#e0b64c;}' +
      '*{box-sizing:border-box;}body{margin:0;background:var(--bg);color:var(--text);' +
      'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;padding:22px 16px 40px;}' +
      'h1{font-size:19px;margin:0 0 4px;}.meta{color:var(--text-dim);font-size:13px;margin:0 0 22px;}' +
      '.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:12px;max-width:960px;margin:0 auto;}' +
      '.card{position:relative;background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:8px;text-align:center;}' +
      '.card img,.card .ph{width:100%;aspect-ratio:245/337;object-fit:cover;border-radius:6px;margin-bottom:6px;background:#0a0a08;display:block;}' +
      '.name{font-size:11.5px;font-weight:600;line-height:1.25;}' +
      '.set{font-size:9.5px;color:var(--text-dim);margin:2px 0 4px;}' +
      '.foot{display:flex;align-items:center;justify-content:center;gap:6px;}' +
      '.price{font-family:ui-monospace,monospace;font-size:11.5px;color:var(--accent);font-weight:700;}' +
      '.qty{font-size:10px;color:var(--text-dim);}' +
      '.badge{position:absolute;top:4px;right:4px;background:var(--accent);color:#14130f;font-size:11px;font-weight:800;line-height:1;padding:4px 7px;border-radius:999px;box-shadow:0 1px 4px rgba(0,0,0,.5);}' +
      'footer{max-width:960px;margin:26px auto 0;font-size:11px;color:var(--text-dim);text-align:center;}' +
      '</style></head><body>' +
      '<h1>' + shareEscapeHtml(opts.heading || 'Mi colecci\u00f3n Pok\u00e9mon') + '</h1>' +
      '<p class="meta">' + (opts.dups ? rows.length + ' cartas con m\u00e1s de una copia \u00b7 ' + count + ' copias en total' : count + ' cartas') + (known > 0 && !opts.dups ? ' \u00b7 valor aprox. ' + shareEscapeHtml(formatEuro(total)) + ' (' + known + '/' + rows.length + ' con precio)' : '') +
      ' \u00b7 generado el ' + dateStr + '</p>' +
      '<div class="grid">' + cardsHtml + '</div>' +
      '<footer>Instant\u00e1nea de solo lectura, no se actualiza sola.</footer>' +
      '</body></html>';
  }

  function exportShareHtml() {
    if (tcgOwned.size === 0) { showBackupStatus('Todavía no tienes ninguna carta marcada.', true); return; }
    var labelEl = shareExportBtn.querySelector('span');
    var originalLabel = labelEl.textContent;
    shareExportBtn.disabled = true;

    var ids = Array.from(tcgOwned);
    var rows = new Array(ids.length);
    var i = 0;
    function next() {
      if (i >= ids.length) return Promise.resolve();
      var idx = i;
      var id = ids[i++];
      labelEl.textContent = 'Generando\u2026 (' + idx + ' / ' + ids.length + ')';
      return fetchShareRowData(id).then(function(data) { rows[idx] = data; }).then(next);
    }
    var workers = [];
    for (var w = 0; w < 3; w++) workers.push(next());
    Promise.all(workers).then(function() {
      var html = buildShareHtml(rows);
      var blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'coleccion-pokemon-' + new Date().toISOString().slice(0, 10) + '.html';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
      shareExportBtn.disabled = false;
      labelEl.textContent = originalLabel;
      showBackupStatus('Archivo generado. Ábrelo o compártelo desde tus descargas.');
    });
  }

  shareExportBtn.addEventListener('click', exportShareHtml);

  // ---------- Repetidas: cartas con más de una copia, con imágenes y exportación ----------
  // Toma las cartas de tcgOwned con cantidad total > 1 (la cantidad total ya la mantiene el
  // modelo de copias en tcgQuantities), muestra una cuadrícula con imagen y genera, con el mismo
  // generador que la exportación de la colección, una página HTML de solo lectura para enviar.
  var dupsPopup = document.getElementById('dups-popup');
  var dupsGridEl = document.getElementById('dups-grid');
  var dupsMetaEl = document.getElementById('dups-meta');
  var dupsShareBtn = document.getElementById('dups-share-btn');
  var dupsRows = [];
  var dupsLoadToken = 0;

  function tcgDuplicateIds() {
    return Array.from(tcgOwned).filter(function(id) { return tcgQuantityOf(id) > 1; });
  }

  function loadShareRows(ids, onProgress) {
    var rows = new Array(ids.length);
    var i = 0, done = 0;
    function next() {
      if (i >= ids.length) return Promise.resolve();
      var idx = i;
      var id = ids[i++];
      return fetchShareRowData(id).then(function(data) {
        rows[idx] = data;
        done++;
        if (onProgress) onProgress(done, ids.length);
      }).then(next);
    }
    var workers = [];
    for (var w = 0; w < 3; w++) workers.push(next());
    return Promise.all(workers).then(function() { return rows; });
  }

  function renderDupsGrid() {
    var total = 0;
    dupsRows.forEach(function(r) { total += r.qty; });
    dupsMetaEl.textContent = dupsRows.length + ' cartas con más de una copia · ' + total + ' copias en total';
    dupsGridEl.innerHTML = dupsRows.map(function(r) {
      var img = r.image
        ? '<img src="' + shareEscapeHtml(r.image) + '" alt="" loading="lazy" referrerpolicy="no-referrer">'
        : '<div class="dups-ph"></div>';
      return '<div class="dups-card"><span class="dups-qty">\u00d7' + r.qty + '</span>' + img +
        '<div class="dups-name">' + shareEscapeHtml(r.name) + '</div>' +
        '<div class="dups-set">' + shareEscapeHtml(r.set) + (r.number ? ' \u00b7 #' + shareEscapeHtml(r.number) : '') + '</div></div>';
    }).join('');
  }

  function openDupsPopup() {
    var ids = tcgDuplicateIds();
    var token = ++dupsLoadToken;
    dupsRows = [];
    dupsGridEl.innerHTML = '';
    dupsShareBtn.disabled = ids.length === 0;
    var _csvb = document.getElementById('dups-csv-btn'); if (_csvb) _csvb.disabled = ids.length === 0;
    var _imgb = document.getElementById('dups-img-btn'); if (_imgb) _imgb.disabled = ids.length === 0;
    dupsPopup.hidden = false;
    requestAnimationFrame(function() { dupsPopup.classList.add('is-open'); });
    if (ids.length === 0) {
      dupsMetaEl.textContent = 'Todavía no tienes ninguna carta con más de una copia.';
      return;
    }
    dupsMetaEl.textContent = 'Cargando\u2026 (0 / ' + ids.length + ')';
    loadShareRows(ids, function(d, n) {
      if (token === dupsLoadToken) dupsMetaEl.textContent = 'Cargando\u2026 (' + d + ' / ' + n + ')';
    }).then(function(rows) {
      if (token !== dupsLoadToken) return;
      dupsRows = rows.filter(Boolean).sort(function(a, b) { return b.qty - a.qty || String(a.name).localeCompare(String(b.name)); });
      renderDupsGrid();
    });
  }
  function closeDupsPopup() {
    dupsLoadToken++;
    dupsPopup.classList.remove('is-open');
    setTimeout(function() { dupsPopup.hidden = true; }, 250);
  }

  function shareDupsHtml() {
    if (!dupsRows.length) return;
    var labelEl = dupsShareBtn.querySelector('span');
    var originalLabel = labelEl.textContent;
    dupsShareBtn.disabled = true;
    labelEl.textContent = 'Generando\u2026';
    var html = buildShareHtml(dupsRows, { dups: true, heading: 'Mis cartas repetidas', title: 'Cartas repetidas \u2014 ' + dupsRows.length + ' cartas' });
    var fileName = 'repetidas-pokemon-' + new Date().toISOString().slice(0, 10) + '.html';
    var file = null;
    try { file = new File([html], fileName, { type: 'text/html' }); } catch (e) {}
    function download() {
      var blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
    }
    function finish() { dupsShareBtn.disabled = false; labelEl.textContent = originalLabel; }
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: 'Mis cartas repetidas' })
        .catch(function(err) { if (!err || err.name !== 'AbortError') download(); })
        .then(finish);
    } else {
      download();
      finish();
    }
  }

  document.getElementById('dups-backdrop').addEventListener('click', closeDupsPopup);
  document.getElementById('dups-close').addEventListener('click', closeDupsPopup);
  dupsShareBtn.addEventListener('click', shareDupsHtml);

  // Compartir como imagen: dibuja las repetidas en un lienzo (12 cartas por imagen) y las manda con
  // el menú de compartir del móvil (WhatsApp, Telegram...), de modo que la otra persona las ve
  // directamente en el chat, sin abrir archivos ni enlaces.
  var dupsImgBtn = document.getElementById('dups-img-btn');
  function dupsLoadImage(url) {
    return new Promise(function(resolve) {
      if (!url) return resolve(null);
      var im = new Image();
      im.crossOrigin = 'anonymous';
      im.referrerPolicy = 'no-referrer';
      im.onload = function() { resolve(im); };
      im.onerror = function() { resolve(null); };
      im.src = url;
    });
  }
  function dupsFitText(ctx, text, maxW) {
    text = String(text || '');
    if (ctx.measureText(text).width <= maxW) return text;
    while (text.length > 1 && ctx.measureText(text + '\u2026').width > maxW) text = text.slice(0, -1);
    return text + '\u2026';
  }
  function dupsDrawPage(rows, imgs, pageNo, pages, totalCards, totalCopies) {
    var COLS = 4, CW = 240, CH = 330, PAD = 16, INFO = 46, HEAD = 74;
    var nrows = Math.ceil(rows.length / COLS);
    var W = COLS * CW + (COLS + 1) * PAD;
    var H = HEAD + nrows * (CH + INFO + PAD) + PAD;
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#14130f'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#f3efe4'; ctx.font = '700 28px -apple-system, Segoe UI, sans-serif'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('Mis cartas repetidas' + (pages > 1 ? ' (' + pageNo + '/' + pages + ')' : ''), PAD, 38);
    ctx.fillStyle = '#a49d8c'; ctx.font = '16px -apple-system, Segoe UI, sans-serif';
    ctx.fillText(totalCards + ' cartas \u00b7 ' + totalCopies + ' copias en total', PAD, 62);
    rows.forEach(function(r, i) {
      var x = PAD + (i % COLS) * (CW + PAD);
      var y = HEAD + Math.floor(i / COLS) * (CH + INFO + PAD);
      ctx.fillStyle = '#1d1b16'; ctx.fillRect(x, y, CW, CH + INFO);
      var im = imgs[i];
      if (im) { ctx.drawImage(im, x + 6, y + 6, CW - 12, CH - 12); }
      else { ctx.fillStyle = '#0a0a08'; ctx.fillRect(x + 6, y + 6, CW - 12, CH - 12); }
      var label = '\u00d7' + r.qty;
      ctx.font = '800 20px -apple-system, Segoe UI, sans-serif';
      var bw = ctx.measureText(label).width + 20;
      ctx.fillStyle = '#e0b64c'; ctx.fillRect(x + CW - bw - 10, y + 12, bw, 30);
      ctx.fillStyle = '#14130f'; ctx.fillText(label, x + CW - bw, y + 34);
      ctx.fillStyle = '#f3efe4'; ctx.font = '600 15px -apple-system, Segoe UI, sans-serif';
      ctx.fillText(dupsFitText(ctx, r.name, CW - 16), x + 8, y + CH + 16);
      ctx.fillStyle = '#a49d8c'; ctx.font = '12px -apple-system, Segoe UI, sans-serif';
      ctx.fillText(dupsFitText(ctx, (r.set || '') + (r.number ? ' \u00b7 #' + r.number : ''), CW - 16), x + 8, y + CH + 34);
    });
    return c;
  }
  function dupsCanvasToFile(canvas, name) {
    return new Promise(function(resolve, reject) {
      try {
        canvas.toBlob(function(b) {
          if (!b) return reject(new Error('blocked'));
          resolve(new File([b], name, { type: 'image/png' }));
        }, 'image/png');
      } catch (e) { reject(e); }
    });
  }
  function shareDupsImages() {
    if (!dupsRows.length) return;
    var labelEl = dupsImgBtn.querySelector('span');
    var originalLabel = labelEl.textContent;
    dupsImgBtn.disabled = true;
    labelEl.textContent = 'Generando im\u00e1genes\u2026';
    var PER = 12, pages = Math.ceil(dupsRows.length / PER), totalCopies = 0;
    dupsRows.forEach(function(r) { totalCopies += r.qty; });
    var date = new Date().toISOString().slice(0, 10);
    var jobs = [];
    for (var p = 0; p < pages; p++) (function(p) {
      var chunk = dupsRows.slice(p * PER, (p + 1) * PER);
      jobs.push(Promise.all(chunk.map(function(r) { return dupsLoadImage(r.image); })).then(function(imgs) {
        var canvas = dupsDrawPage(chunk, imgs, p + 1, pages, dupsRows.length, totalCopies);
        return dupsCanvasToFile(canvas, 'repetidas-' + date + '-' + (p + 1) + '.png');
      }));
    })(p);
    function finish() { dupsImgBtn.disabled = false; labelEl.textContent = originalLabel; }
    Promise.all(jobs).then(function(files) {
      if (navigator.canShare && navigator.canShare({ files: files })) {
        return navigator.share({ files: files, title: 'Mis cartas repetidas' }).catch(function(err) {
          if (err && err.name === 'AbortError') return;
          throw err;
        });
      }
      files.forEach(function(f, i) {
        setTimeout(function() {
          var url = URL.createObjectURL(f);
          var a = document.createElement('a');
          a.href = url; a.download = f.name;
          document.body.appendChild(a); a.click(); document.body.removeChild(a);
          setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
        }, i * 400);
      });
    }).catch(function() {
      dupsMetaEl.textContent = 'No se han podido generar las im\u00e1genes (el navegador bloquea las cartas externas). Usa "Compartir repetidas".';
    }).then(finish);
  }
  dupsImgBtn.addEventListener('click', shareDupsImages);


  // ---------- Cambios: intercambios entre usuarios (versión simple) ----------
  // Cada persona elige un alias, publica lo que ofrece y lo que busca, y la app cruza las listas.
  // Sin chat ni mapa: el contacto es un texto opcional que cada uno decide compartir.
  // Necesita el Worker de la carpeta intercambios-worker (ver LEEME.md). La URL se fija aquí:
  var TRADE_DEFAULT_URL = 'https://pokedex-cambios.danicrevi95.workers.dev';
  var TRADE_CFG_KEY = 'pokecheck_trade_cfg_v2';
  var TRADE_DONE_KEY = 'pokecheck_trade_done_v1';
  var tradeCfg = { id: '', token: '', alias: '', contact: '', contactPublic: false, sig: '', hidden: false, pubAt: 0 };
  var tradeDone = {};
  try { var _td = JSON.parse(localStorage.getItem(TRADE_DONE_KEY) || '{}'); if (_td && typeof _td === 'object') tradeDone = _td; } catch (e) {}
  try {
    var _tc = JSON.parse(localStorage.getItem(TRADE_CFG_KEY) || 'null');
    if (_tc && typeof _tc === 'object') {
      tradeCfg.id = String(_tc.id || ''); tradeCfg.token = String(_tc.token || ''); tradeCfg.alias = String(_tc.alias || '');
      tradeCfg.contact = String(_tc.contact || ''); tradeCfg.contactPublic = !!_tc.contactPublic; tradeCfg.sig = String(_tc.sig || '');
      tradeCfg.hidden = !!_tc.hidden; tradeCfg.pubAt = +_tc.pubAt || 0;
    }
  } catch (e) {}
  function saveTradeCfg() { try { localStorage.setItem(TRADE_CFG_KEY, JSON.stringify(tradeCfg)); } catch (e) {} }
  function saveTradeDone() { try { localStorage.setItem(TRADE_DONE_KEY, JSON.stringify(tradeDone)); } catch (e) {} }
  var tradeRootEl = document.getElementById('trade-root');
  var tradeBadgeEl = document.getElementById('trade-tab-badge');
  var tradeSection = 'match';
  var tradeCache = null;       // { sig, offers, wants } de la última lista construida
  var tradePublishing = null;  // promesa en curso (evita publicar dos veces a la vez)
  var tradeToken_ = 0;         // descarta respuestas de pantallas que ya no se ven

  function tradeBase() { return String(TRADE_DEFAULT_URL || '').replace(/\/+$/, ''); }
  function tradeRegistered() { return !!(tradeBase() && tradeCfg.token && tradeCfg.id); }
  function tradeApi(path, method, body) {
    var opts = { method: method || 'GET', headers: {} };
    if (tradeCfg.token) opts.headers['x-token'] = tradeCfg.token;
    if (body !== undefined) { opts.headers['content-type'] = 'application/json'; opts.body = JSON.stringify(body); }
    return fetch(tradeBase() + path, opts).then(function(res) {
      return res.json().catch(function() { return {}; }).then(function(data) {
        if (!res.ok) { var e = new Error(data.error || ('Error del servidor (' + res.status + ')')); e.status = res.status; throw e; }
        return data;
      });
    }, function() { throw new Error('No se pudo conectar. Revisa tu conexión e inténtalo de nuevo.'); });
  }
  function tradeRefreshBadge() {
    if (!tradeBadgeEl) return;
    if (!tradeRegistered()) { tradeBadgeEl.hidden = true; tradeBadgeEl.textContent = ''; return; }
    tradeApi('/contacts', 'GET').then(function(d) {
      var unread = (d.messages || []).filter(function(m) { return !m.read; }).length;
      tradeBadgeEl.hidden = unread < 1; tradeBadgeEl.textContent = unread > 99 ? '99+' : String(unread);
    }).catch(function() { tradeBadgeEl.hidden = true; });
  }
  function tradeLeave() { tradeToken_++; }
  function tradeForget() {
    tradeCfg = { id: '', token: '', alias: '', contact: '', contactPublic: false, sig: '', hidden: false, pubAt: 0 };
    tradeCache = null; saveTradeCfg();
    if (tradeBadgeEl) { tradeBadgeEl.hidden = true; tradeBadgeEl.textContent = ''; }
  }
  function tradeTime(ts) {
    var d = new Date(ts), now = new Date();
    var hm = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    return d.toDateString() === now.toDateString() ? 'hoy ' + hm : d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) + ' ' + hm;
  }
  function tradeButton(label, cls, fn) {
    var b = shopEl('button', cls || 'shop-refresh-btn', label);
    b.type = 'button'; b.addEventListener('click', fn);
    return b;
  }
  function recoverLegacyTradeProfile(code, statusEl) {
    var t = String(code || '').trim();
    if (!t) { if (statusEl) { statusEl.textContent = 'Introduce tu código de recuperación.'; statusEl.hidden = false; statusEl.classList.add('is-error'); } return; }
    if (statusEl) { statusEl.textContent = 'Recuperando perfil…'; statusEl.hidden = false; statusEl.classList.remove('is-error'); }
    tradeCfg.token = t;
    tradeApi('/me', 'GET').then(function(d) {
      tradeCfg.id = d.id; tradeCfg.alias = d.alias; tradeCfg.contact = d.contact || '';
      tradeCfg.contactPublic = !!d.contactPublic; tradeCfg.hidden = !!d.hidden; tradeCfg.sig = ''; saveTradeCfg();
      if (statusEl) { statusEl.textContent = 'Perfil recuperado. Abriendo Intercambios…'; statusEl.hidden = false; }
      closeSettingsPopup(); renderTradeMain('match');
    }).catch(function(e) {
      tradeCfg.token = '';
      if (statusEl) { statusEl.textContent = e.status === 401 ? 'Ese código no es válido.' : e.message; statusEl.hidden = false; statusEl.classList.add('is-error'); }
    });
  }
  function tradeField(parent, placeholder, value, maxlen) {
    var i = document.createElement('input');
    i.type = 'text'; i.placeholder = placeholder; i.value = value || ''; i.maxLength = maxlen || 120;
    i.autocomplete = 'off'; i.autocapitalize = 'off'; i.spellcheck = false;
    parent.appendChild(i);
    return i;
  }
  function tradeNote(parent, text, isError) {
    var p = shopEl('p', 'tcg-add-status' + (isError ? ' is-error' : ''), text);
    p.setAttribute('role', 'status'); p.setAttribute('aria-live', 'polite');
    parent.appendChild(p);
    return p;
  }
  function tradeClear() { tradeRootEl.innerHTML = ''; window.scrollTo(0, 0); }

  // --- Mis listas: "ofrezco" y "busco" salen solas de la colección ---
  // Busco = cartas guardadas (favoritas) que todavía no tienes.
  function tradeWantsList() {
    var out = [];
    Array.from(tcgSaved).forEach(function(id) {
      var m = tcgSavedMeta[id];
      if (!m || !m.image || tcgOwned.has(id) || id.indexOf('custom-') === 0) return;
      out.push({ id: id, n: m.englishName || m.name, s: (m.set && m.set.name) || (id.split('-')[0] || ''), num: m.localId || '', img: tcgCardImageUrl(m.image, 'low'), q: 1 });
    });
    return out;
  }
  // Ofrezco = copias marcadas "para cambio"; si no hay marcadas, las copias que te sobran (más de una).
  function tradeOfferList() {
    var out = [];
    Array.from(tcgOwned).forEach(function(id) {
      var flagged = 0;
      (tcgCopies[id] || []).forEach(function(l) { if (l && l.trade === true) flagged += (l.q || 1); });
      var qty = tcgQuantityOf(id);
      var q = flagged > 0 ? flagged : (qty > 1 ? qty - 1 : 0);
      if (q > 0) out.push({ id: id, q: q });
    });
    return out;
  }
  function tradeSignature() {
    var o = tradeOfferList().map(function(x) { return x.id + 'x' + x.q; }).sort().join(',');
    var w = tradeWantsList().map(function(c) { return c.id; }).sort().join(',');
    return o + '|' + w;
  }
  function tradeBuildLists(onProgress) {
    var sig = tradeSignature();
    if (tradeCache && tradeCache.sig === sig) return Promise.resolve(tradeCache);
    var offs = tradeOfferList(), ids = offs.map(function(x) { return x.id; });
    return loadShareRows(ids, onProgress).then(function(rows) {
      var offers = [];
      ids.forEach(function(id, i) {
        var r = rows[i];
        if (r) offers.push({ id: id, n: r.name, s: r.set, num: r.number, img: r.image, q: offs[i].q });
      });
      tradeCache = { sig: sig, offers: offers, wants: tradeWantsList() };
      return tradeCache;
    });
  }
  function tradePublish(onProgress) {
    if (tradePublishing) return tradePublishing;
    tradePublishing = tradeBuildLists(onProgress).then(function(c) {
      return tradeApi('/me', 'PUT', { offers: c.offers, wants: c.wants, hidden: !!tradeCfg.hidden, contact: tradeCfg.contact }).then(function() {
        tradeCfg.sig = c.sig; tradeCfg.pubAt = Date.now(); saveTradeCfg(); return c;
      });
    }).then(function(c) { tradePublishing = null; return c; }, function(e) { tradePublishing = null; throw e; });
    return tradePublishing;
  }
  function tradeAutoPublish() {
    if (!tradeRegistered() || tradeCfg.sig === tradeSignature()) return Promise.resolve();
    return tradePublish().catch(function(e) { if (e && e.status === 401) throw e; });
  }
  function tradeAuthFailed(e) {
    if (e && e.status === 401) { tradeForget(); renderTradeWelcome('Tu perfil ya no es válido en el servidor. Crea uno nuevo o recupéralo con tu código.'); return true; }
    return false;
  }

  // --- Piezas de interfaz ---
  function tradeGrid(cards, hit) {
    var g = shopEl('div', 'tl-grid');
    cards.forEach(function(c) {
      var d = shopEl('div', 'tl-card' + (hit && hit[c.id] ? ' is-hit' : ''));
      if (c.img && /^https:\/\//i.test(c.img)) {
        var im = document.createElement('img');
        im.src = c.img; im.loading = 'lazy'; im.referrerPolicy = 'no-referrer'; im.alt = c.n || '';
        d.appendChild(im);
      } else { d.appendChild(shopEl('div', 'tl-ph')); }
      if (c.q > 1) d.appendChild(shopEl('span', 'tl-qty', '\u00d7' + c.q));
      d.appendChild(shopEl('div', 'tl-name', c.n || c.id));
      d.appendChild(shopEl('div', 'tl-set', (c.s || '') + (c.num ? ' \u00b7 #' + c.num : '')));
      g.appendChild(d);
    });
    return g;
  }
  function tradeContactEl(contact) {
    var p = shopEl('p', 'tl-contact');
    if (!contact) { p.textContent = 'Contacto no compartido públicamente.'; return p; }
    p.appendChild(document.createTextNode('Contacto: '));
    var href = '';
    if (/^https:\/\//i.test(contact)) href = contact;
    else if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) href = 'mailto:' + contact;
    if (href) {
      var a = document.createElement('a');
      a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = contact;
      p.appendChild(a);
    } else { var b = document.createElement('b'); b.textContent = contact; p.appendChild(b); }
    var copy = shopEl('button', 'shop-chip', 'Copiar contacto'); copy.type = 'button'; copy.style.marginLeft = '8px'; copy.setAttribute('aria-label', 'Copiar contacto público');
    copy.addEventListener('click', function() {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(contact).then(function() { copy.textContent = 'Copiado'; }, function() { window.prompt('Contacto público:', contact); });
      else window.prompt('Contacto público:', contact);
    });
    p.appendChild(copy);
    return p;
  }
  function tradeRow(title, badge, lines, fn) {
    var row = shopEl('button', 'trade-row');
    row.type = 'button';
    var box = document.createElement('div'); box.style.flex = '1'; box.style.minWidth = '0';
    var b = shopEl('b', null, title);
    if (badge) b.appendChild(shopEl('span', 'tl-badge', badge));
    box.appendChild(b);
    lines.forEach(function(t) { if (t) box.appendChild(shopEl('small', null, t)); });
    row.appendChild(box);
    row.appendChild(shopEl('span', null, '\u203a'));
    row.addEventListener('click', fn);
    return row;
  }
  function tradeNames(list, total) {
    var t = list.join(', ');
    return total > list.length ? t + ' y ' + (total - list.length) + ' m\u00e1s' : t;
  }

  // --- Bienvenida y alta ---
  function renderTradeWelcome(notice) {
    tradeLeave(); tradeClear();
    var googleCredential = '';
    var hero = shopEl('div', 'trade-hero trade-auth-hero');
    hero.appendChild(shopEl('div', 'trade-auth-mark', '↔'));
    hero.appendChild(shopEl('p', 'trade-kicker', 'INTERCAMBIOS'));
    hero.appendChild(shopEl('h2', null, 'Tus cambios, sin códigos'));
    hero.appendChild(shopEl('p', null, 'Entra con Google y elige un alias una sola vez. Lo usaremos automáticamente para publicar tus cartas y encontrar intercambios.'));
    var msg = shopEl('p', 'tcg-add-status', ''); msg.hidden = !notice; if (notice) msg.textContent = notice;
    hero.appendChild(msg);
    var googleBox = shopEl('div', 'trade-google-box'); hero.appendChild(googleBox);
    var aliasPanel = shopEl('div', 'trade-alias-panel'); aliasPanel.hidden = true;
    aliasPanel.appendChild(shopEl('p', null, 'Elige el nombre que verán otras personas en Intercambios.'));
    var alias = tradeField(aliasPanel, 'Tu alias (3-24 caracteres)', '', 24);
    var aliasBtn = tradeButton('Continuar con este alias', 'shop-refresh-btn', function() {
      var value = alias.value.trim(); if (!value) { msg.textContent = 'Escribe un alias para continuar.'; msg.hidden = false; return; }
      aliasBtn.disabled = true; msg.hidden = true;
      tradeApi('/auth/google', 'POST', { credential: googleCredential, alias: value }).then(completeTradeGoogle).catch(function(e) { msg.textContent = e.message; msg.classList.add('is-error'); msg.hidden = false; aliasBtn.disabled = false; });
    });
    aliasPanel.appendChild(aliasBtn); hero.appendChild(aliasPanel);
    function completeTradeGoogle(d) {
      if (d.needsAlias) { googleCredential = googleCredential || ''; alias.value = String(d.suggestedAlias || '').replace(/[^\p{L}\p{N}_.\- ]/gu, '').slice(0, 24); aliasPanel.hidden = false; googleBox.hidden = true; msg.textContent = 'Solo falta elegir tu alias.'; msg.hidden = false; alias.focus(); return; }
      tradeCfg.id = d.id; tradeCfg.token = d.token; tradeCfg.alias = d.alias; tradeCfg.contact = d.contact || ''; tradeCfg.contactPublic = !!d.contactPublic; tradeCfg.hidden = !!d.hidden; tradeCfg.sig = ''; tradeCfg.pubAt = 0; saveTradeCfg();
      tradeSection = 'mine'; renderTradeMain('mine');
    }
    function receiveGoogle(response) {
      googleCredential = response && response.credential || ''; if (!googleCredential) { msg.textContent = 'Google no devolvió una sesión válida.'; msg.hidden = false; return; }
      msg.hidden = true;
      tradeApi('/auth/google', 'POST', { credential: googleCredential }).then(completeTradeGoogle).catch(function(e) { msg.textContent = e.message; msg.classList.add('is-error'); msg.hidden = false; });
    }
    function mountGoogle() {
      if (googleBox.dataset.ready) return;
      if (!window.google || !google.accounts || !google.accounts.id) { setTimeout(mountGoogle, 250); return; }
      google.accounts.id.initialize({ client_id: '578535912701-ugs19uo2hfhg5mjl412nooja1c8v86f0.apps.googleusercontent.com', callback: receiveGoogle, context: 'signin' });
      google.accounts.id.renderButton(googleBox, { theme: 'outline', size: 'large', text: 'continue_with', shape: 'pill', locale: 'es', width: 320 });
      googleBox.dataset.ready = '1';
    }
    mountGoogle();
    hero.appendChild(shopEl('p', 'trade-auth-note', 'Google solo se usa para iniciar sesión; tu correo no se publica.'));
    tradeRootEl.appendChild(hero);
  }

  // --- Pantalla principal con tres secciones ---
  function renderTradeMain(section) {
    tradeRefreshBadge();
    tradeLeave(); tradeClear();
    tradeSection = section || 'match';
    var seg = shopEl('div', 'trade-seg');
    [['match', 'Coincidencias'], ['people', 'Personas'], ['mine', 'Mi lista']].forEach(function(p) {
      var b = shopEl('button', 'trade-seg-btn' + (p[0] === tradeSection ? ' is-active' : ''), p[1]);
      b.type = 'button';
      b.addEventListener('click', function() { renderTradeMain(p[0]); });
      seg.appendChild(b);
    });
    tradeRootEl.appendChild(seg);
    var content = shopEl('div', 'trade-body');
    tradeRootEl.appendChild(content);
    if (tradeSection === 'match') renderTradeMatches(content);
    else if (tradeSection === 'people') renderTradePeople(content);
    else renderTradeMine(content);
  }

  function renderTradeMatches(content) {
    var my = tradeToken_;
    var status = tradeNote(content, 'Actualizando tu lista y buscando coincidencias\u2026');
    var list = shopEl('div'); content.appendChild(list);
    tradeAutoPublish().then(function() { return tradeApi('/match', 'GET'); }).then(function(d) {
      if (my !== tradeToken_) return;
      var ms = d.matches || [];
      if (!ms.length) {
        status.textContent = (tradeWantsList().length || tradeOfferList().length)
          ? 'Todav\u00eda no hay coincidencias. Cuando alguien tenga lo que buscas o busque lo que ofreces, aparecer\u00e1 aqu\u00ed.'
          : 'Marca cartas como guardadas (las que buscas) y ten alguna repetida (las que ofreces) para ver coincidencias.';
        return;
      }
      var perfect = ms.filter(function(m) { return m.haveN > 0 && m.wantN > 0; }).length;
      status.textContent = ms.length + ' persona' + (ms.length === 1 ? '' : 's') + ' con coincidencias' + (perfect ? ' \u00b7 ' + perfect + ' con intercambio de ida y vuelta' : '') + '.';
      ms.forEach(function(m) {
        var both = m.haveN > 0 && m.wantN > 0;
        list.appendChild(tradeRow(m.alias, tradeDone[m.id] ? 'Completado' : (both ? 'Ida y vuelta' : ''), [
          m.haveN ? 'Tiene ' + m.haveN + ' que buscas: ' + tradeNames(m.have, m.haveN) : '',
          m.wantN ? 'Busca ' + m.wantN + ' que ofreces: ' + tradeNames(m.want, m.wantN) : ''
        ], function() { renderTradeUser(m.id, 'match'); }));
      });
    }).catch(function(e) {
      if (my !== tradeToken_) return;
      if (tradeAuthFailed(e)) return;
      status.textContent = e.message; status.classList.add('is-error');
    });
  }

  function renderTradePeople(content) {
    var my = tradeToken_, timer = null;
    var search = tradeField(content, 'Buscar por alias', '', 24);
    search.type = 'search';
    var status = tradeNote(content, 'Cargando\u2026');
    var list = shopEl('div'); content.appendChild(list);
    function load(q) {
      tradeApi('/users?q=' + encodeURIComponent(q || ''), 'GET').then(function(d) {
        if (my !== tradeToken_) return;
        list.innerHTML = '';
        var us = d.users || [];
        status.classList.remove('is-error');
        status.textContent = us.length ? us.length + ' persona' + (us.length === 1 ? '' : 's') : (q ? 'Nadie con ese alias.' : 'Todav\u00eda no hay nadie m\u00e1s con una lista publicada.');
        us.forEach(function(u) {
          list.appendChild(tradeRow(u.alias, tradeDone[u.id] ? 'Completado' : '', ['Ofrece ' + u.offers + ' \u00b7 Busca ' + u.wants + ' \u00b7 ' + tradeTime(u.updated)], function() { renderTradeUser(u.id, 'people'); }));
        });
      }).catch(function(e) {
        if (my !== tradeToken_) return;
        if (tradeAuthFailed(e)) return;
        status.textContent = e.message; status.classList.add('is-error');
      });
    }
    search.addEventListener('input', function() { clearTimeout(timer); timer = setTimeout(function() { load(search.value.trim()); }, 350); });
    load('');
  }

  function renderTradeUser(id, from) {
    var my = tradeToken_ + 1; tradeLeave(); my = tradeToken_; tradeClear();
    var head = shopEl('div', 'trade-head');
    head.appendChild(tradeButton('\u2039 Volver', 'shop-chip', function() { renderTradeMain(from || 'match'); }));
    head.appendChild(tradeButton(tradeDone[id] ? 'Reabrir intercambio' : 'Marcar como completado', 'shop-chip', function() { tradeDone[id] = tradeDone[id] ? 0 : Date.now(); saveTradeDone(); renderTradeUser(id, from); }));
    tradeRootEl.appendChild(head);
    var box = shopEl('div'); tradeRootEl.appendChild(box);
    var status = tradeNote(box, 'Cargando\u2026');
    tradeApi('/user/' + encodeURIComponent(id), 'GET').then(function(u) {
      if (my !== tradeToken_) return;
      box.innerHTML = '';
      var hero = shopEl('div', 'trade-hero');
      hero.appendChild(shopEl('h2', null, u.alias));
      hero.appendChild(tradeContactEl(u.contact));
      var contactActions = shopEl('div', 'trade-actions');
      var contactBtn = tradeButton('Enviar mensaje privado', 'shop-chip', function() {
        var message = window.prompt('Escribe un mensaje privado para ' + u.alias + ':', 'Hola, me interesa intercambiar contigo.');
        if (!message || !message.trim()) return;
        contactBtn.disabled = true;
        tradeApi('/contact', 'POST', { toId: id, message: message.trim() }).then(function() { contactBtn.textContent = 'Mensaje enviado'; })
          .catch(function(e) { contactBtn.disabled = false; window.alert(e.message); });
      });
      contactActions.appendChild(contactBtn); hero.appendChild(contactActions);
      hero.appendChild(shopEl('p', null, 'Lista actualizada ' + tradeTime(u.updated) + '.'));
      box.appendChild(hero);
      var myWants = {}, myOffers = {};
      tradeWantsList().forEach(function(c) { myWants[c.id] = true; });
      tradeOfferList().forEach(function(c) { myOffers[c.id] = true; });
      var have = u.offers.filter(function(c) { return myWants[c.id]; });
      var want = u.wants.filter(function(c) { return myOffers[c.id]; });
      var haveSet = {}, wantSet = {};
      have.forEach(function(c) { haveSet[c.id] = true; }); want.forEach(function(c) { wantSet[c.id] = true; });
      function section(title, cards, hit) {
        if (!cards.length) return;
        box.appendChild(shopEl('h3', 'trade-h', title + ' (' + cards.length + ')'));
        box.appendChild(tradeGrid(cards, hit));
      }
      section('Tiene lo que buscas', have, haveSet);
      section('Busca lo que ofreces', want, wantSet);
      section('Resto de cartas que ofrece', u.offers.filter(function(c) { return !haveSet[c.id]; }), null);
      section('Resto de cartas que busca', u.wants.filter(function(c) { return !wantSet[c.id]; }), null);
      if (!u.offers.length && !u.wants.length) box.appendChild(tradeNote(box, 'Esta persona no tiene cartas publicadas ahora mismo.'));
    }).catch(function(e) {
      if (my !== tradeToken_) return;
      if (tradeAuthFailed(e)) return;
      status.textContent = e.message; status.classList.add('is-error');
    });
  }

  function renderTradeInbox(parent) {
    tradeApi('/contacts', 'GET').then(function(d) {
      var messages = d.messages || [];
      if (!messages.length) return;
      var unread = messages.filter(function(m) { return !m.read; });
      if (unread.length) Promise.all(unread.map(function(m) { return tradeApi('/contact/' + encodeURIComponent(m.id), 'PUT').catch(function() {}); })).then(tradeRefreshBadge);
      parent.appendChild(shopEl('h3', 'trade-h', 'Mensajes privados'));
      messages.forEach(function(m) {
        var label = m.read ? '' : 'Nuevo';
        var row = tradeRow(m.alias, label, [m.message, tradeTime(m.created)], function() {
          var reply = window.prompt('Responder a ' + m.alias + ':', '');
          if (!reply || !reply.trim()) return;
          tradeApi('/contact', 'POST', { toId: m.fromId, message: reply.trim() }).then(function() {
            return tradeApi('/contact/' + encodeURIComponent(m.id), 'PUT');
          }).then(function() { renderTradeMain('mine'); }).catch(function(e) { window.alert(e.message); });
        });
        parent.appendChild(row);
      });
    }).catch(function(e) { if (e && e.status !== 401) parent.appendChild(tradeNote(parent, e.message, true)); });
  }

  function renderTradeMine(content) {
    var my = tradeToken_;
    var hero = shopEl('div', 'trade-hero');
    hero.appendChild(shopEl('h2', null, tradeCfg.alias || 'Mi perfil'));
    var info = shopEl('p', null, 'Preparando tu lista\u2026');
    hero.appendChild(info);
    var msg = shopEl('p', 'tcg-add-status', ''); msg.hidden = true;
    function say(t, err) { msg.textContent = t; msg.classList.toggle('is-error', !!err); msg.hidden = !t; }

    var contact = tradeField(hero, 'Contacto opcional (ej. Instagram @usuario)', tradeCfg.contact, 120);
    hero.appendChild(tradeButton('Guardar contacto', 'shop-chip', function() {
      var v = contact.value.trim();
      tradeApi('/me', 'PUT', { contact: v }).then(function() { tradeCfg.contact = v; saveTradeCfg(); say('Contacto guardado.'); })
        .catch(function(e) { if (!tradeAuthFailed(e)) say(e.message, true); });
    }));
    var contactPublicLab = shopEl('label', 'toggle'); contactPublicLab.style.margin = '8px 0 4px'; contactPublicLab.style.display = 'flex'; contactPublicLab.style.gap = '8px'; contactPublicLab.style.alignItems = 'center';
    var contactPublicCb = document.createElement('input'); contactPublicCb.type = 'checkbox'; contactPublicCb.checked = !!tradeCfg.contactPublic;
    contactPublicLab.appendChild(contactPublicCb); contactPublicLab.appendChild(shopEl('span', 'toggle-label', 'Mostrar mi contacto públicamente'));
    contactPublicCb.addEventListener('change', function() {
      var next = contactPublicCb.checked;
      tradeApi('/me', 'PUT', { contactPublic: next }).then(function() { tradeCfg.contactPublic = next; saveTradeCfg(); say(next ? 'Tu contacto se mostrará a otros usuarios.' : 'Tu contacto ha quedado privado.'); })
        .catch(function(e) { contactPublicCb.checked = !next; if (!tradeAuthFailed(e)) say(e.message, true); });
    });
    hero.appendChild(contactPublicLab);
    var lab = shopEl('label', 'toggle'); lab.style.margin = '12px 0 4px'; lab.style.display = 'flex'; lab.style.gap = '8px'; lab.style.alignItems = 'center';
    var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !tradeCfg.hidden;
    lab.appendChild(cb); lab.appendChild(shopEl('span', 'toggle-label', 'Mi lista es visible para los dem\u00e1s'));
    cb.addEventListener('change', function() {
      var hidden = !cb.checked;
      tradeApi('/me', 'PUT', { hidden: hidden }).then(function() { tradeCfg.hidden = hidden; saveTradeCfg(); say(hidden ? 'Tu lista est\u00e1 oculta: nadie podr\u00e1 verla.' : 'Tu lista vuelve a ser visible.'); })
        .catch(function(e) { cb.checked = !cb.checked; if (!tradeAuthFailed(e)) say(e.message, true); });
    });
    hero.appendChild(lab);
    var actions = shopEl('div', 'trade-actions');
    var pub = tradeButton('Publicar ahora', 'shop-refresh-btn', function() {
      pub.disabled = true; say('Publicando\u2026');
      tradeCfg.sig = '';
      tradePublish(function(d, t) { say('Preparando cartas ' + d + '/' + t + '\u2026'); }).then(function(c) {
        pub.disabled = false; say('Lista publicada: ' + c.offers.length + ' ofrecidas y ' + c.wants.length + ' buscadas.'); fill(c);
      }).catch(function(e) { pub.disabled = false; if (!tradeAuthFailed(e)) say(e.message, true); });
    });
    actions.appendChild(pub);
    actions.appendChild(tradeButton('Copiar c\u00f3digo de recuperaci\u00f3n', 'shop-chip', function() {
      var t = tradeCfg.token;
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function() { say('C\u00f3digo copiado. Gu\u00e1rdalo: sirve para recuperar tu perfil en otro m\u00f3vil.'); }, function() { window.prompt('Tu c\u00f3digo de recuperaci\u00f3n:', t); });
      else window.prompt('Tu c\u00f3digo de recuperaci\u00f3n:', t);
    }));
    hero.appendChild(actions);
    hero.appendChild(msg);
    content.appendChild(hero);
    var inbox = shopEl('div'); content.appendChild(inbox); renderTradeInbox(inbox);
    var lists = shopEl('div'); content.appendChild(lists);

    var del = shopEl('div', 'trade-actions');
    del.appendChild(tradeButton('Borrar mi perfil', 'shop-chip', function() {
      if (!window.confirm('\u00bfBorrar tu perfil y tus listas del servidor? Esto no afecta a tu colecci\u00f3n.')) return;
      tradeApi('/me', 'DELETE').then(function() { tradeForget(); renderTradeWelcome(); })
        .catch(function(e) { if (!tradeAuthFailed(e)) say(e.message, true); });
    }));
    content.appendChild(del);

    function fill(c) {
      if (my !== tradeToken_) return;
      lists.innerHTML = '';
      info.textContent = 'Ofrezco: ' + c.offers.length + ' \u00b7 Busco: ' + c.wants.length + (tradeCfg.pubAt ? ' \u00b7 Publicado ' + tradeTime(tradeCfg.pubAt) : '');
      lists.appendChild(shopEl('h3', 'trade-h', 'Ofrezco (' + c.offers.length + ')'));
      lists.appendChild(c.offers.length ? tradeGrid(c.offers) : shopEl('p', 'tcg-add-status', 'Sin cartas que ofrecer. Aparecen aqu\u00ed tus repetidas o las copias que marques para cambio.'));
      lists.appendChild(shopEl('h3', 'trade-h', 'Busco (' + c.wants.length + ')'));
      lists.appendChild(c.wants.length ? tradeGrid(c.wants) : shopEl('p', 'tcg-add-status', 'Sin cartas buscadas. Guarda cartas en la secci\u00f3n TCG y aparecer\u00e1n aqu\u00ed.'));
    }
    tradeBuildLists().then(function(c) { fill(c); return tradeAutoPublish(); })
      .then(function() { if (my === tradeToken_ && tradeCache) fill(tradeCache); })
      .catch(function(e) { if (my !== tradeToken_) return; if (!tradeAuthFailed(e)) { info.textContent = 'No se pudo preparar tu lista.'; say(e.message, true); } });
  }

  function tradeOnEnter() {
    tradeRefreshBadge();
    if (!tradeRegistered()) { renderTradeWelcome(); return; }
    renderTradeMain(tradeSection || 'match');
  }
  setTimeout(tradeRefreshBadge, 1200);

  // CSV de repetidas pensado para Google Sheets: la primera columna lleva =IMAGE(url), así que al
  // importarlo en una hoja de cálculo cada carta se ve como imagen y se puede compartir por enlace.
  var dupsCsvBtn = document.getElementById('dups-csv-btn');
  function exportDupsCsv() {
    if (!dupsRows.length) return;
    var header = ['Imagen', 'Carta', 'Set', 'Número', 'Copias', 'URL imagen'].map(csvEscape).join(',');
    var lines = dupsRows.map(function(r) {
      var url = r.image ? String(r.image).replace(/\.webp$/i, '.png') : '';
      var safeUrl = url.replace(/"/g, '');
      var formula = safeUrl ? '=IMAGE("' + safeUrl + '")' : '';
      return [formula, r.name, r.set, r.number, r.qty, safeUrl].map(csvEscape).join(',');
    });
    var csvContent = '\uFEFF' + [header].concat(lines).join('\r\n');
    var blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'repetidas-pokemon-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
  }
  dupsCsvBtn.addEventListener('click', exportDupsCsv);
  document.addEventListener('keydown', function(e) { if (e.key === 'Escape' && !dupsPopup.hidden) closeDupsPopup(); });

  function openManualTcgLightbox(entry) {
    tcgLightboxImg.src = entry.image || '';
    tcgLightboxImg.alt = entry.displayName || '';
    tcgLightboxEl.hidden = false;
    try { if (window.pcHolo) window.pcHolo.reset(); } catch (e) {}

    tcgLightboxNameEl.textContent = entry.displayName || '';
    tcgLightboxMetaEl.textContent = (entry.setName || 'Añadida a mano') + (entry.number ? ' \u00b7 #' + entry.number : '');
    tcgLightboxBadgesEl.innerHTML = '';
    tcgLightboxPriceBodyEl.innerHTML = '<p class="tcg-lightbox-price-note">Consultando precio en Cardmarket\u2026</p>';
    tcgLightboxEl.dataset.cardId = entry.id || '';
    renderTcgLightboxOwnedBox(entry.id || '');

    var fallbackUrl = entry.cardmarketUrl || cardmarketCardSearchUrl(entry.displayName, entry.number, entry.setName);
    tcgLightboxCardmarketLink.href = fallbackUrl;

    var requestToken = 'manual:' + entry.id;
    tcgLightboxEl.dataset.token = requestToken;

    if (!entry.cardmarketUrl) {
      tcgLightboxPriceBodyEl.innerHTML = '<p class="tcg-lightbox-price-note">Esta carta no tiene un enlace de Cardmarket guardado, así que no se puede consultar su precio aquí. Usa el enlace de abajo para buscarla.</p>';
      return;
    }

    fetchManualCardmarketPrice(entry.cardmarketUrl).then(function(price) {
      if (tcgLightboxEl.dataset.token !== requestToken) return; // el usuario ya abrió otra carta
      if (!price) {
        tcgLightboxPriceBodyEl.innerHTML = '<p class="tcg-lightbox-price-note">No se pudo leer el precio automáticamente. Consúltalo en el enlace de Cardmarket de abajo.</p>';
        return;
      }
      renderTcgLightboxPricing({ pricing: { cardmarket: price } });
    });
  }

  // <copies-ui>
  // Bloque de copias del visor: una tarjeta por línea (copias idénticas agrupadas) con cantidad,
  // estado, acabado, idioma, precio pagado y graduación. Cada cambio se guarda al momento.
  var TCG_COPY_COND_LABELS = { MT: 'MT · Mint', NM: 'NM · Casi nueva', EX: 'EX · Excelente', GD: 'GD · Buena', LP: 'LP · Poco jugada', PL: 'PL · Jugada', PO: 'PO · Mala' };
  var TCG_COPY_FINISHES = [['normal', 'Normal'], ['reverse', 'Reverse'], ['holo', 'Holo']];
  var TCG_COPY_GRADERS = ['PSA', 'CGC', 'BGS', 'TAG', 'Otra'];
  var TCG_COPY_MAX_LINES = 12;

  function tcgCopySelect(pairs, value, emptyLabel, onChange) {
    var sel = document.createElement('select');
    var list = pairs.slice();
    if (value && !list.some(function(p) { return p[0] === value; })) list.push([value, value]);
    [['', emptyLabel]].concat(list).forEach(function(p) {
      var o = document.createElement('option');
      o.value = p[0];
      o.textContent = p[1];
      sel.appendChild(o);
    });
    sel.value = value || '';
    sel.addEventListener('change', function() { onChange(sel.value); });
    return sel;
  }
  function tcgCopyNumInput(value, step, min, max, placeholder, onChange) {
    var inp = document.createElement('input');
    inp.type = 'number';
    inp.inputMode = 'decimal';
    inp.step = step;
    inp.min = min;
    if (max) inp.max = max;
    inp.placeholder = placeholder;
    inp.value = (typeof value === 'number') ? String(value) : '';
    inp.addEventListener('change', function() { onChange(inp); });
    return inp;
  }
  function tcgCopyField(label, control) {
    var f = document.createElement('label');
    f.className = 'tcg-copy-field';
    var sp = document.createElement('span');
    sp.textContent = label;
    f.appendChild(sp);
    f.appendChild(control);
    return f;
  }
  function tcgCopiesChanged(id) {
    tcgCopiesCommit(id);
    updateTcgCheckBadge(tcgLightboxCurrentWrap(), id);
  }
  function tcgCopiesRefreshTotal(id) {
    var lines = tcgCopies[id] || [], total = 0;
    lines.forEach(function(l) { total += l.q; });
    tcgLightboxCopiesTotalEl.textContent = lines.length > 1 ? (total + ' en total') : '';
    tcgLightboxCopyAddBtn.disabled = lines.length >= TCG_COPY_MAX_LINES;
  }

  function buildTcgCopyLine(id, line, idx, count) {
    var box = document.createElement('div');
    box.className = 'tcg-copy';

    var top = document.createElement('div');
    top.className = 'tcg-copy-top';
    var ctrls = document.createElement('div');
    ctrls.className = 'tcg-lightbox-qty-controls';
    var minus = document.createElement('button');
    minus.type = 'button';
    minus.setAttribute('aria-label', 'Quitar una copia');
    minus.textContent = '\u2212';
    var qEl = document.createElement('span');
    qEl.className = 'tcg-copy-q';
    qEl.textContent = String(line.q);
    var plus = document.createElement('button');
    plus.type = 'button';
    plus.setAttribute('aria-label', 'Añadir una copia');
    plus.textContent = '+';
    ctrls.appendChild(minus);
    ctrls.appendChild(qEl);
    ctrls.appendChild(plus);
    top.appendChild(ctrls);
    if (count > 1) {
      var title = document.createElement('span');
      title.className = 'tcg-copy-title';
      title.textContent = 'Versión ' + (idx + 1);
      top.appendChild(title);
    }
    box.appendChild(top);

    minus.addEventListener('click', function() {
      var lines = tcgCopies[id];
      if (!lines) return;
      if (line.q > 1) {
        line.q--;
        qEl.textContent = String(line.q);
        tcgCopiesChanged(id);
        tcgCopiesRefreshTotal(id);
      } else if (lines.length > 1) {
        lines.splice(lines.indexOf(line), 1);
        tcgCopiesChanged(id);
        renderTcgLightboxCopies(id);
      } else {
        tcgRemoveOwnership(id, tcgLightboxCurrentWrap());
        tcgLightboxOwnedBox.hidden = true;
      }
    });
    plus.addEventListener('click', function() {
      if (line.q >= 999) return;
      line.q++;
      qEl.textContent = String(line.q);
      tcgCopiesChanged(id);
      tcgCopiesRefreshTotal(id);
    });

    var grid = document.createElement('div');
    grid.className = 'tcg-copy-grid';

    var condPairs = TCG_COPY_CONDS.map(function(c) { return [c, TCG_COPY_COND_LABELS[c] || c]; });
    grid.appendChild(tcgCopyField('Estado', tcgCopySelect(condPairs, line.cond, 'Sin indicar', function(v) {
      line.cond = v || null;
      tcgCopiesChanged(id);
    })));
    grid.appendChild(tcgCopyField('Acabado', tcgCopySelect(TCG_COPY_FINISHES, line.fin, 'Sin indicar', function(v) {
      line.fin = v || null;
      tcgCopiesChanged(id);
    })));
    var langPairs = TCG_LANGS.slice(1).map(function(e) { return [e[0], e[1]]; });
    grid.appendChild(tcgCopyField('Idioma', tcgCopySelect(langPairs, line.lang, 'Sin indicar', function(v) {
      line.lang = v || null;
      tcgCopiesChanged(id);
    })));
    grid.appendChild(tcgCopyField('Precio pagado (ud.)', tcgCopyNumInput(line.paid, '0.01', '0', '', '0,00', function(inp) {
      var val = parseFloat(String(inp.value).replace(',', '.'));
      if (isNaN(val) || val < 0) { line.paid = null; inp.value = ''; } else { line.paid = val; }
      tcgCopiesChanged(id);
    })));

    var gradeNum = tcgCopyNumInput(line.grade ? line.grade.n : null, '0.5', '1', '10', '1 a 10', function(inp) {
      if (!line.grade) { inp.value = ''; return; }
      var n = parseFloat(String(inp.value).replace(',', '.'));
      if (isNaN(n) || n < 1 || n > 10) { line.grade.n = null; inp.value = ''; } else { line.grade.n = n; }
      tcgCopiesChanged(id);
    });
    gradeNum.disabled = !line.grade;
    var graderPairs = TCG_COPY_GRADERS.map(function(g) { return [g, g]; });
    grid.appendChild(tcgCopyField('Graduación', tcgCopySelect(graderPairs, line.grade ? line.grade.co : '', 'Sin graduar', function(v) {
      line.grade = v ? { co: v, n: line.grade ? line.grade.n : null } : null;
      gradeNum.disabled = !v;
      if (!v) gradeNum.value = '';
      tcgCopiesChanged(id);
    })));
    grid.appendChild(tcgCopyField('Nota', gradeNum));
    box.appendChild(grid);
    return box;
  }

  function renderTcgLightboxCopies(id) {
    tcgLightboxCopiesEl.innerHTML = '';
    var lines = tcgCopies[id];
    if (!lines || !lines.length) { tcgLightboxCopiesTotalEl.textContent = ''; return; }
    lines.forEach(function(l, i) {
      tcgLightboxCopiesEl.appendChild(buildTcgCopyLine(id, l, i, lines.length));
    });
    tcgCopiesRefreshTotal(id);
  }

  tcgLightboxCopyAddBtn.addEventListener('click', function() {
    var id = tcgLightboxEl.dataset.cardId;
    if (!id || !tcgOwned.has(id)) return;
    var lines = tcgCopies[id] || (tcgCopies[id] = []);
    if (lines.length >= TCG_COPY_MAX_LINES) return;
    var prev = lines[lines.length - 1];
    lines.push({ q: 1, cond: null, fin: null, lang: prev ? prev.lang : null, grade: null, paid: null, trade: false });
    tcgCopiesChanged(id);
    renderTcgLightboxCopies(id);
  });

  // Pinta (o esconde) el bloque de copias del visor según si la carta que se está mostrando
  // ahora mismo está marcada como poseída. Se llama cada vez que se abre una carta en el visor,
  // tanto normales como añadidas a mano.
  function renderTcgLightboxOwnedBox(id) {
    if (!id || !tcgOwned.has(id)) { tcgLightboxOwnedBox.hidden = true; return; }
    tcgCopiesReconcile();
    tcgLightboxOwnedBox.hidden = false;
    setTcgCopiesOpen(false);
    renderTcgLightboxCopies(id);
    tcgUpdatePinBtn(id);
  }

  function tcgLightboxCurrentWrap() {
    return (tcgLightboxIndex >= 0) ? tcgLightboxDeck[tcgLightboxIndex] : null;
  }
  // </copies-ui>

  function closeTcgLightbox() {
    tcgLightboxEl.hidden = true;
    tcgLightboxImg.src = '';
    tcgLightboxEl.dataset.token = '';
    tcgLightboxDeck = [];
    tcgLightboxIndex = -1;
    updateTcgLightboxNav();
  }

  // Navegación entre cartas dentro del visor (swipe o flechas), para poder repasar todos los
  // artes/ediciones de un Pokémon sin cerrar y volver a abrir cada carta. La "baraja" se arma
  // a partir de las cartas que hay en el mismo grid donde se pulsó la lupa (da igual si son
  // cartas normales o añadidas a mano, ambas guardan en el propio elemento cómo abrirse).
  var tcgLightboxDeck = [];
  var tcgLightboxIndex = -1;

  function tcgOpenLightboxFromCard(wrap) {
    var grid = wrap.parentElement;
    var deck = grid ? Array.prototype.filter.call(grid.children, function(el) {
      return el.nodeType === 1 && el.classList.contains('tcg-card') && typeof el._openLightbox === 'function';
    }) : [wrap];
    if (deck.indexOf(wrap) === -1) deck = [wrap];
    tcgLightboxDeck = deck;
    tcgLightboxIndex = deck.indexOf(wrap);
    wrap._openLightbox();
    updateTcgLightboxNav();
  }

  function tcgLightboxGo(delta) {
    if (tcgLightboxDeck.length < 2) return;
    var next = (tcgLightboxIndex + delta + tcgLightboxDeck.length) % tcgLightboxDeck.length;
    tcgLightboxIndex = next;
    var wrap = tcgLightboxDeck[tcgLightboxIndex];
    if (wrap && typeof wrap._openLightbox === 'function') wrap._openLightbox();
    updateTcgLightboxNav();
  }

  function updateTcgLightboxNav() {
    var has = tcgLightboxDeck.length > 1;
    tcgLightboxPrevBtn.hidden = !has;
    tcgLightboxNextBtn.hidden = !has;
    tcgLightboxCounterEl.hidden = !has;
    if (has) tcgLightboxCounterEl.textContent = (tcgLightboxIndex + 1) + ' / ' + tcgLightboxDeck.length;
  }

  tcgLightboxPrevBtn.addEventListener('click', function(e) { e.stopPropagation(); tcgLightboxGo(-1); });
  tcgLightboxNextBtn.addEventListener('click', function(e) { e.stopPropagation(); tcgLightboxGo(1); });

  (function() {
    var startX = 0, startY = 0, tracking = false;
    tcgLightboxImgWrapEl.addEventListener('touchstart', function(e) {
      if (e.touches.length !== 1) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      tracking = true;
    }, { passive: true });
    tcgLightboxImgWrapEl.addEventListener('touchend', function(e) {
      if (!tracking) return;
      tracking = false;
      var t = e.changedTouches[0];
      var dx = t.clientX - startX;
      var dy = t.clientY - startY;
      // Debe ser un gesto claramente horizontal y de recorrido suficiente, para no confundirlo
      // con un scroll vertical accidental.
      if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
      tcgLightboxGo(dx < 0 ? 1 : -1);
    }, { passive: true });
  })();

  tcgLightboxClose.addEventListener('click', closeTcgLightbox);
  tcgLightboxEl.addEventListener('click', function(e) {
    if (e.target === tcgLightboxEl) closeTcgLightbox();
  });
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape' && !tcgLightboxEl.hidden) closeTcgLightbox();
  });

  tcgCollectionBackEl.addEventListener('click', function() {
    tcgSearchInput.value = '';
    showTcgEmptyState();
  });

  function tcgFetchJson(url) {
    return fetch(url).then(function(res) {
      if (!res.ok) throw new Error('request failed: ' + res.status);
      return res.json();
    });
  }

  // Construye la URL de búsqueda por nombre en TCGdex. Por defecto TCGdex hace una
  // búsqueda "laxista" (el término puede aparecer en cualquier parte del nombre), lo
  // que provoca falsos positivos: buscar "ラッキー" (Chansey) también encontraba
  // "ブラッキー" (Umbreon, termina en ラッキー) y objetos como "ラッキーヘルメット"
  // (Lucky Helmet, empieza por ラッキー). Se arregla en dos pasos:
  //  1) el "*" al final del término le dice a TCGdex que solo valen nombres que
  //     EMPIECEN por ese texto (así se descarta Umbreon, que no empieza por ラッキー);
  //  2) category=Pokemon descarta cartas de Entrenador/Energía (así se descarta
  //     Lucky Helmet, que sí empieza por ラッキー pero es un objeto, no un Pokémon).
  function tcgNameSearchUrl(langCode, term) {
    // *term* = el nombre puede ir en medio (Mega Charizard, Alolan Raichu, Misty's Psyduck)
    // Una sola petición por idioma; el filtrado fino va en tcgNameMatches.
    var t = String(term || '').trim();
    return 'https://api.tcgdex.net/v2/' + encodeURIComponent(langCode) + '/cards?name=*' +
      encodeURIComponent(t) + '*&category=Pokemon';
  }

  function tcgNormalizeName(s) {
    return String(s || '').toLowerCase()
      .replace(/[’']/g, '')
      .replace(/[éèê]/g, 'e').replace(/[áà]/g, 'a').replace(/[íì]/g, 'i').replace(/[óò]/g, 'o').replace(/[úù]/g, 'u')
      .replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9fff]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Coincide con el Pokémon buscado: forma base, Mega, regionales, entrenador.
  // Evita falsos positivos (Mew → Mewtwo, Onix → Steelix solo si no hay word boundary).
  function tcgNameMatches(cardName, term) {
    if (!cardName || !term) return false;
    var card = tcgNormalizeName(cardName);
    var q = tcgNormalizeName(term);
    if (!card || !q || q.length < 2) return false;
    if (card === q) return true;
    // En japonés los modificadores suelen ir pegados al nombre: かがやくリザードン,
    // メガリザードンXex. La coincidencia por substring es segura aquí porque
    // comparamos la especie japonesa completa y no un fragmento latino.
    if (/[぀-ヿ㐀-鿿]/.test(q) && card.indexOf(q) !== -1) return true;
    // Prefijo exacto del nombre de carta: "charizard ex"
    if (card.indexOf(q) === 0) {
      var n = card.charAt(q.length);
      return !n || n === ' ' || n === '-';
    }
    // Palabra completa en el nombre: "mega charizard x", "alolan raichu", "mistys psyduck"
    var re = new RegExp('(?:^| )' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:$| |-)');
    if (re.test(card)) return true;
    // Todas las palabras del query presentes (entrenador + especie)
    var qWords = q.split(' ').filter(Boolean);
    var cWords = card.split(' ').filter(Boolean);
    if (qWords.length > 1 && qWords.every(function(w) { return cWords.indexOf(w) !== -1; })) return true;
    return false;
  }

  // Compatibilidad: una petición contains + filtro local (rápido).
  function tcgSearchSpeciesTerm(term) {
    var t = String(term || '').trim();
    // Quitamos solo modificadores de carta, nunca fragmentos internos de nombres
    // (por ejemplo, la V de Vaporeon no se elimina).
    t = t.replace(/(shiny|shining|radiant|brillante|brilliante|mega|gigantamax|gmax|ex|gx|vstar|vmax|v-union|break|prime|legend|lv\.?x|tera|ancient|future|amazing|prism\s+star|tag\s+team|dark|light)/gi, ' ');
    t = t.replace(/\s+/g, ' ').replace(/[-–—]+/g, ' ').trim();
    return t || String(term || '').trim();
  }

  function tcgFetchNameVariants(langCode, speciesName) {
    var original = String(speciesName || '').trim();
    var base = tcgSearchSpeciesTerm(original);
    var terms = [base];
    if (original && original.toLowerCase() !== base.toLowerCase()) terms.push(original);
    // Algunas expansiones japonesas recientes indexan las formas con el prefijo
    // japonés y no devuelven esos resultados al buscar solo el nombre base.
    if (langCode === 'ja' && base) {
      terms.push('メガ' + base, 'メガ ' + base, 'かがやく' + base, 'ひかる' + base);
    }
    return Promise.all(terms.map(function(term) {
      return tcgFetchJson(tcgNameSearchUrl(langCode, term)).catch(function() { return []; });
    })).then(function(rows) {
      var raw = [], seenRaw = {};
      rows.forEach(function(list) { (Array.isArray(list) ? list : []).forEach(function(c) {
        if (!c || !c.id || seenRaw[c.id]) return;
        seenRaw[c.id] = true; raw.push(c);
      }); });
      // Las respuestas resumidas de algunos idiomas pueden reciclar IDs; la ficha
      // detallada del idioma es la fuente de verdad para evitar Jynx/Blastoise.
      return Promise.all(raw.map(function(card) {
        if (langCode === 'en') return Promise.resolve(card);
        return fetchTcgCardDetail(card.id, langCode).then(function(detail) {
          if (!detail || !detail.name || !tcgNameMatches(detail.name, base)) return null;
          card.name = detail.name; card.image = detail.image || card.image || null; card.localId = detail.localId || card.localId; card.set = detail.set || card.set;
          return card;
        }).catch(function() { return null; });
      }));
    }).then(function(cards) {
      return cards.filter(function(c) { return c && (!c.name || tcgNameMatches(c.name, base)); });
    }).catch(function() { return []; });
  }

  // Devuelve el listado {id, name, display} del Pokédex para un slug dado (ej. "charmander")
  function pokedexEntryForSlug(slug) {
    for (var i = 0; i < allPokemonList.length; i++) {
      if (allPokemonList[i].name === slug) return allPokemonList[i];
    }
    return null;
  }

  // Cuenta cuántas cartas marcadas como "tengo" hay por cada Pokémon (según tcgOwnedMeta)
  function tcgOwnedCountsByPokemon() {
    var counts = {};
    tcgOwned.forEach(function(cardId) {
      var slug = tcgMetaSlug(tcgOwnedMeta[cardId]);
      if (!slug) return;
      counts[slug] = (counts[slug] || 0) + 1;
    });
    return counts;
  }

  // Muestra el estado inicial de la pestaña TCG: mensaje + colecciones ya empezadas (si hay)
  function showTcgEmptyState() {
    tcgViewingOwnedOnly = false;
    tcgGridEl.innerHTML = '';
    tcgCollectionBackEl.hidden = true;
    tcgStatusEl.textContent = 'Escribe el nombre de un Pok\u00e9mon para ver sus cartas.';
    tcgStatusEl.style.display = 'block';
    tcgStatusEl.style.padding = '';
    renderTcgMissingDexSection();
    renderTcgOwnedSection();
    renderTcgSavedSection();
    renderAllCustomSections();
  }

  // Construye una casilla clicable para un Pokémon que falta en la Pokédex;
  // al pulsarla, busca directamente sus cartas TCG.
  function buildMissingDexTile(name, dexId) {
    var displayName = formatName(name);

    var tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'tcg-collection-card';
    tile.dataset.id = dexId;

    var spriteWrap = document.createElement('span');
    spriteWrap.className = 'tcg-collection-logo-wrap';
    spriteWrap.appendChild(buildImg(dexId));
    tile.appendChild(spriteWrap);

    var info = document.createElement('span');
    info.className = 'tcg-collection-info';

    var nameEl = document.createElement('span');
    nameEl.className = 'tcg-collection-name';
    nameEl.textContent = displayName;
    info.appendChild(nameEl);

    var numEl = document.createElement('span');
    numEl.className = 'tcg-collection-count';
    numEl.textContent = formatNum(dexId);
    info.appendChild(numEl);

    tile.appendChild(info);

    tile.addEventListener('click', function() {
      openTcgPokemonCollection(displayName);
    });

    return tile;
  }

  var tcgMissingDexExpanded = false;
  var tcgMissingDexDirty = true;

  // Especies de las que todavía no tienes ninguna carta marcada como "tengo"
  // (independiente de lo capturado en la Pokédex).
  function getMissingDexCards() {
    var ownedCounts = tcgOwnedCountsByPokemon();
    var all = gensContainer.querySelectorAll('.poke-card');
    var result = [];
    all.forEach(function(card) {
      if (!ownedCounts[card.dataset.name]) result.push(card);
    });
    return result;
  }

  function populateMissingDexGrid() {
    var missing = getMissingDexCards();
    tcgMissingDexGridEl.innerHTML = '';
    var byGen = {};
    var genOrder = [];
    missing.forEach(function(card) {
      var section = card.closest('.gen-section');
      var genId = section ? section.dataset.gen : '0';
      if (!byGen[genId]) {
        byGen[genId] = { section: section, cards: [] };
        genOrder.push(genId);
      }
      byGen[genId].cards.push(card);
    });
    genOrder.sort(function(a, b) { return Number(a) - Number(b); });
    genOrder.forEach(function(genId) {
      var group = byGen[genId];
      var regionEl = group.section ? group.section.querySelector('.gen-region') : null;

      var header = document.createElement('div');
      header.className = 'tcg-missing-dex-gen-header';

      var roman = document.createElement('span');
      roman.className = 'gen-roman';
      roman.textContent = toRoman(Number(genId));
      header.appendChild(roman);

      var label = document.createElement('span');
      label.className = 'tcg-missing-dex-gen-label';
      label.textContent = regionEl ? regionEl.textContent : ('Generaci\u00f3n ' + genId);
      header.appendChild(label);

      var costBtn = document.createElement('button');
      costBtn.type = 'button';
      costBtn.className = 'tcg-missing-cost-btn';
      costBtn.textContent = 'Estimar coste';
      header.appendChild(costBtn);

      var costResult = document.createElement('p');
      costResult.className = 'tcg-missing-cost-result';
      costResult.hidden = true;

      costBtn.addEventListener('click', function() {
        estimateMissingGenCost(group.cards, costBtn, costResult);
      });

      tcgMissingDexGridEl.appendChild(header);
      tcgMissingDexGridEl.appendChild(costResult);
      group.cards.forEach(function(card) {
        tcgMissingDexGridEl.appendChild(buildMissingDexTile(card.dataset.name, card.dataset.id));
      });
    });
    tcgMissingDexDirty = false;
  }

  var MISSING_COST_TTL_MS = 7 * 24 * 60 * 60 * 1000; // una semana: es solo una referencia
  var MISSING_COST_CONCURRENCY = 3;

  function saveTcgMissingCostCache() {
    try { localStorage.setItem(TCG_MISSING_COST_KEY, JSON.stringify(tcgMissingCostCache)); } catch (e) {}
  }

  // Precio de UNA edición representativa (la primera que encuentra la búsqueda, no
  // necesariamente la más barata) para una especie que aún no tienes. Es una referencia,
  // no una cotización exacta; se cachea 7 días para no repetir la búsqueda cada vez.
  function estimateSpeciesCardPrice(name) {
    var cached = tcgMissingCostCache[name];
    if (cached && (Date.now() - cached.at) < MISSING_COST_TTL_MS) return Promise.resolve(cached.price);
    return tcgFetchJson(tcgNameSearchUrl('en', name)).then(function(matches) {
      var list = Array.isArray(matches) ? matches : [];
      var match = list.filter(function(c) { return tcgNameMatches(c.name, name); })[0] || list[0];
      if (!match) { tcgMissingCostCache[name] = { price: null, at: Date.now() }; return null; }
      return fetchTcgCardDetail(match.id, 'en').then(function(detail) {
        var price = pickCardmarketPrice(detail && detail.pricing && detail.pricing.cardmarket);
        tcgMissingCostCache[name] = { price: price, at: Date.now() };
        return price;
      });
    }).catch(function() {
      tcgMissingCostCache[name] = { price: null, at: Date.now() };
      return null;
    });
  }

  // Recorre las especies que faltan de una generación (con concurrencia limitada, para no
  // disparar cientos de peticiones a la vez) y suma un precio de referencia por cada una.
  function estimateMissingGenCost(cards, btnEl, resultEl) {
    btnEl.disabled = true;
    var names = cards.map(function(c) { return c.dataset.name; });
    var total = 0, known = 0, i = 0;
    resultEl.hidden = false;
    resultEl.textContent = 'Calculando\u2026 (0 / ' + names.length + ')';

    function next() {
      if (i >= names.length) return Promise.resolve();
      var name = names[i++];
      return estimateSpeciesCardPrice(name).then(function(price) {
        if (typeof price === 'number') { total += price; known++; }
        resultEl.textContent = 'Calculando\u2026 (' + i + ' / ' + names.length + ')';
      });
    }
    var workers = [];
    for (var w = 0; w < MISSING_COST_CONCURRENCY; w++) workers.push(next());
    Promise.all(workers).then(function() {
      saveTcgMissingCostCache();
      btnEl.disabled = false;
      btnEl.hidden = true;
      resultEl.textContent = '\u2248 ' + (formatEuro(total) || '0,00 \u20ac') +
        ' para completar (' + known + ' / ' + names.length + ' con precio de referencia, una edición cada una)';
    });
  }

  // Pinta el desplegable "Te faltan en la Pokédex" con los Pokémon aún no marcados
  // como capturados, para poder saltar directo a buscar sus cartas.
  function renderTcgMissingDexSection() {
    var missing = getMissingDexCards();
    tcgMissingDexDirty = true;
    if (missing.length === 0) {
      tcgMissingDexEl.hidden = true;
      return;
    }
    tcgMissingDexEl.hidden = false;
    tcgMissingDexBadgeEl.textContent = missing.length;
    if (tcgMissingDexExpanded) populateMissingDexGrid();
  }

  tcgMissingDexToggleBtn.addEventListener('click', function() {
    tcgMissingDexExpanded = !tcgMissingDexExpanded;
    tcgMissingDexToggleBtn.setAttribute('aria-expanded', String(tcgMissingDexExpanded));
    tcgMissingDexGridEl.hidden = !tcgMissingDexExpanded;
    if (tcgMissingDexExpanded) {
      if (tcgMissingDexDirty) populateMissingDexGrid();
    }
  });

  // Abre la colección de un Pokémon: reutiliza la búsqueda normal con su nombre.
  // ownedOnly=true (desde "Tus colecciones") filtra el resultado a solo las
  // cartas que ya tienes marcadas; false (desde "Te faltan") muestra todas
  // las disponibles para poder elegir cuál comprar.
  function openTcgPokemonCollection(displayName, ownedOnly) {
    tcgViewingOwnedOnly = !!ownedOnly;
    tcgSearchInput.value = displayName;
    clearTimeout(tcgSearchTimer);
    runTcgSearch();
  }

  function speciesSlug(name) {
    return name.trim().toLowerCase()
      .replace(/[\u2640]/g, '-f').replace(/[\u2642]/g, '-m')
      .replace(/[.'\u2019]/g, '').replace(/\s+/g, '-');
  }

  // Una única petición a PokeAPI por especie, reutilizada por todos los idiomas
  // (evita disparar varias peticiones idénticas cuando se busca en todos a la vez).
  var speciesNamesRequestCache = {};
  function fetchSpeciesNames(englishName) {
    var slug = speciesSlug(englishName);
    if (!speciesNamesRequestCache[slug]) {
      speciesNamesRequestCache[slug] = tcgFetchJson('https://pokeapi.co/api/v2/pokemon-species/' + slug)
        .then(function(species) {
          return species && Array.isArray(species.names) ? species.names : [];
        })
        .catch(function() { return []; });
    }
    return speciesNamesRequestCache[slug];
  }

  // Busca en PokeAPI el nombre real del Pokémon en el idioma pedido (ej. カタカナ en japonés)
  function resolveLocalizedName(englishName, tcgLangCode) {
    var pokeapiCodes = TCG_TO_POKEAPI_LANG[tcgLangCode];
    if (!pokeapiCodes) return Promise.resolve(null);

    var cacheKey = speciesSlug(englishName) + '|' + tcgLangCode;
    if (speciesNameCache[cacheKey] !== undefined) {
      return Promise.resolve(speciesNameCache[cacheKey]);
    }

    return fetchSpeciesNames(englishName)
      .then(function(names) {
        var found = null;
        for (var i = 0; i < pokeapiCodes.length && !found; i++) {
          var entry = names.find(function(n) { return n.language && n.language.name === pokeapiCodes[i]; });
          if (entry) found = entry.name;
        }
        speciesNameCache[cacheKey] = found;
        return found;
      })
      .catch(function() {
        speciesNameCache[cacheKey] = null;
        return null;
      });
  }

  function buildTcgCardSkeleton() {
    var card = document.createElement('div');
    card.className = 'tcg-card is-skeleton';
    var imgWrap = document.createElement('div');
    imgWrap.className = 'tcg-card-img-wrap skel-pulse';
    var setLine = document.createElement('div');
    setLine.className = 'skel-bar skel-pulse';
    setLine.style.cssText = 'height:8px;width:70%;margin:6px auto 0;';
    card.appendChild(imgWrap);
    card.appendChild(setLine);
    return card;
  }

  function showTcgSkeleton() {
    tcgGridEl.innerHTML = '';
    for (var i = 0; i < 8; i++) tcgGridEl.appendChild(buildTcgCardSkeleton());
  }

  function runTcgSearch() {
    var name = tcgSearchInput.value.trim();
    var speciesName = tcgSearchSpeciesTerm(name);
    var myRequestId = ++tcgRequestId;
    tcgGridEl.innerHTML = '';

    if (name === '') {
      showTcgEmptyState();
      return;
    }

    tcgMissingDexEl.hidden = true;
    tcgMissingDexExpanded = false;
    tcgMissingDexToggleBtn.setAttribute('aria-expanded', 'false');
    tcgMissingDexGridEl.hidden = true;
    tcgCollectionBackEl.hidden = tcgOwned.size === 0;
    showTcgSkeleton();

    if (tcgLang === 'all') {
      runTcgSearchAllLanguages(name, myRequestId);
      return;
    }

    if (tcgLang === 'en') {
      tcgStatusEl.textContent = 'Buscando cartas de \u201c' + name + '\u201d\u2026';
      tcgStatusEl.style.display = 'block';
      tcgFetchNameVariants('en', speciesName)
        .then(function(matches) {
          if (myRequestId !== tcgRequestId) return;
          var filtered = (matches || []).filter(function(c) { return tcgNameMatches(c.name, name); });
          renderTcgResults(filtered.length ? filtered : (matches || []), myRequestId, name, undefined, name);
        })
        .catch(function() {
          if (myRequestId !== tcgRequestId) return;
          tcgGridEl.innerHTML = '';
          tcgStatusEl.textContent = 'No se pudo conectar con la base de datos de cartas. Comprueba tu conexi\u00f3n.';
        });
      return;
    }

    tcgStatusEl.textContent = 'Traduciendo el nombre a ' + tcgLangLabel(tcgLang) + '\u2026';
    tcgStatusEl.style.display = 'block';

    resolveLocalizedName(speciesName, tcgLang).then(function(localizedName) {
      if (myRequestId !== tcgRequestId) return;

      if (localizedName) {
        // Nombre real encontrado (ej. \u30d2\u30c8\u30ab\u30b2): buscamos directamente en ese idioma,
        // y adem\u00e1s cruzamos con las ediciones en ingl\u00e9s por si alguna carta no aparece
        // por nombre (texto ligeramente distinto) pero s\u00ed existe en la base de datos por id.
        tcgStatusEl.textContent = 'Buscando \u201c' + localizedName + '\u201d en ' + tcgLangLabel(tcgLang) + '\u2026';
        Promise.all([
          tcgFetchNameVariants(tcgLang, localizedName),
          tcgFetchNameVariants('en', speciesName)
        ]).then(function(results) {
          if (myRequestId !== tcgRequestId) return;
          var byNameMatches = Array.isArray(results[0]) ? results[0] : [];
          var enMatches = Array.isArray(results[1]) ? results[1] : [];

          var found = {};
          var merged = [];
          byNameMatches.forEach(function(c) {
            if (!found[c.id]) { found[c.id] = true; merged.push(c); }
          });

          var missing = enMatches.filter(function(m) { return !found[m.id]; });

          if (missing.length === 0) {
            renderTcgResults(merged, myRequestId, localizedName, Math.max(merged.length, enMatches.length), name);
            return;
          }

          tcgStatusEl.textContent = 'Comprobando ediciones adicionales en ' + tcgLangLabel(tcgLang) + '\u2026';
          var detailUrls = missing.map(function(m) {
            return 'https://api.tcgdex.net/v2/' + encodeURIComponent(tcgLang) + '/cards/' + encodeURIComponent(m.id);
          });
          Promise.allSettled(detailUrls.map(function(url) { return tcgFetchJson(url); }))
            .then(function(detailResults) {
              if (myRequestId !== tcgRequestId) return;
              detailResults.forEach(function(r) {
                // No exigimos que tenga imagen: muchas ediciones en japonés (y otros idiomas)
                // existen en la base de datos pero sin la imagen digitalizada, y aun así deben
                // aparecer en la lista (como "Sin imagen aún"), igual que el resto de resultados.
                if (r.status === 'fulfilled' && r.value && r.value.name &&
                    (!r.value.category || r.value.category === 'Pokemon') &&
                    tcgNameMatches(r.value.name, localizedName) && !found[r.value.id]) {
                  found[r.value.id] = true;
                  merged.push({ id: r.value.id, localId: r.value.localId, name: r.value.name, image: r.value.image || null, set: r.value.set });
                }
              });
              renderTcgResults(merged, myRequestId, localizedName, Math.max(merged.length, enMatches.length), name);
            });
        }).catch(function() {
          if (myRequestId !== tcgRequestId) return;
          tcgGridEl.innerHTML = '';
          tcgStatusEl.textContent = 'No se pudo conectar con la base de datos de cartas. Comprueba tu conexi\u00f3n.';
        });
        return;
      }

      // No se pudo traducir el nombre: buscamos en inglés y comprobamos carta a carta
      tcgStatusEl.textContent = 'No se pudo traducir el nombre autom\u00e1ticamente. Buscando ediciones en ' + tcgLangLabel(tcgLang) + '\u2026';
      tcgFetchNameVariants('en', speciesName).then(function(matches) {
        if (myRequestId !== tcgRequestId) return;
        if (!Array.isArray(matches) || matches.length === 0) {
          tcgGridEl.innerHTML = '';
          tcgStatusEl.textContent = 'No se encontraron cartas para \u201c' + name + '\u201d.';
          return;
        }
        matches = matches.filter(function(c) { return !c.name || tcgNameMatches(c.name, name); });
        var detailUrls = matches.map(function(m) {
          return 'https://api.tcgdex.net/v2/' + encodeURIComponent(tcgLang) + '/cards/' + encodeURIComponent(m.id);
        });
        Promise.allSettled(detailUrls.map(function(url) { return tcgFetchJson(url); }))
          .then(function(results) {
            if (myRequestId !== tcgRequestId) return;
            var localized = [];
            results.forEach(function(r) {
              if (r.status === 'fulfilled' && r.value && r.value.name &&
                  (!r.value.category || r.value.category === 'Pokemon')) {
                localized.push({ id: r.value.id, localId: r.value.localId, name: r.value.name, image: r.value.image || null, set: r.value.set });
              }
            });
            renderTcgResults(localized, myRequestId, name, matches.length, name);
          });
      }).catch(function() {
        if (myRequestId !== tcgRequestId) return;
        tcgGridEl.innerHTML = '';
        tcgStatusEl.textContent = 'No se pudo conectar con la base de datos de cartas. Comprueba tu conexi\u00f3n.';
      });
    });
  }

  // Busca el Pokémon en todos los idiomas de TCGdex a la vez y fusiona los
  // resultados por id de carta (una misma carta comparte id entre idiomas).
  function tcgSpeciesNameMatches(cardName, queryName) {
    return tcgNameMatches(cardName, queryName);
  }

  function runTcgSearchAllLanguages(name, myRequestId) {
    tcgStatusEl.textContent = 'Buscando \u201c' + name + '\u201d en todos los idiomas\u2026';
    tcgStatusEl.style.display = 'block';

    var searchName = tcgSearchSpeciesTerm(name);
    var langCodes = TCG_LANGS
      .map(function(l) { return l[0]; })
      .filter(function(code) { return code !== 'all'; });

    var tasks = langCodes.map(function(code) {
      if (code === 'en') {
        return tcgFetchNameVariants('en', searchName)
          .then(function(matches) { return { code: code, queryName: (typeof searchName !== 'undefined' ? searchName : (typeof query !== 'undefined' ? query : name)), cards: Array.isArray(matches) ? matches : [] }; })
          .catch(function() { return { code: code, cards: [] }; });
      }
      return resolveLocalizedName(searchName, code).then(function(localizedName) {
        var query = localizedName || searchName;
        return tcgFetchNameVariants(code, query)
          .then(function(matches) { return { code: code, queryName: (typeof searchName !== 'undefined' ? searchName : (typeof query !== 'undefined' ? query : name)), cards: Array.isArray(matches) ? matches : [] }; })
          .catch(function() { return { code: code, cards: [] }; });
      }).catch(function() {
        return { code: code, cards: [] };
      });
    });

    Promise.all(tasks).then(function(results) {
      if (myRequestId !== tcgRequestId) return;
      // Sin ficha detalle por carta: tcgFetchNameVariants ya filtró por nombre.
      // Solo deduplicar por id (misma carta en varios idiomas).
      var seen = {}, merged = [];
      results.forEach(function(r) {
        (r.cards || []).forEach(function(c) {
          if (!c || !c.id || seen[c.id]) return;
          var expected = r.queryName || name;
          if (c.name && !tcgNameMatches(c.name, expected)) return;
          seen[c.id] = true;
          c._matchLang = r.code;
          c._queryName = expected;
          merged.push(c);
        });
      });
      if (!merged.length) {
        tcgGridEl.innerHTML = '';
        tcgStatusEl.textContent = 'No se encontraron cartas de “' + name + '” en ningún idioma.';
        tcgStatusEl.style.display = 'block';
        return;
      }
      renderTcgResults(merged, myRequestId, name, null, name);
      tcgStatusEl.textContent = merged.length + ' cartas encontradas en todos los idiomas.';
      tcgStatusEl.style.display = 'block';
      tcgStatusEl.style.padding = '0 0 14px';
    });
  }

  function tcgLangLabel(code) {
    for (var i = 0; i < TCG_LANGS.length; i++) {
      if (TCG_LANGS[i][0] === code) return TCG_LANGS[i][1];
    }
    return code;
  }

  // Precio medio de Cardmarket por id de carta, para poder ordenar por precio sin tener que
  // pedirlo carta a carta cada vez (se guarda en memoria mientras dura la sesión). Solo se
  // rellena bajo demanda, la primera vez que el usuario elige ordenar por precio.
  var tcgPriceHints = {};

  function ensureCardPriceHints(cards) {
    var pending = cards.filter(function(c) { return tcgPriceHints[c.id] === undefined; });
    if (pending.length === 0) return Promise.resolve();
    return Promise.all(pending.map(function(c) {
      return fetchTcgCardDetail(c.id, 'en').then(function(detail) {
        var cm = detail && detail.pricing && detail.pricing.cardmarket;
        var val = null;
        if (cm) {
          if (typeof cm.avg === 'number') val = cm.avg;
          else if (typeof cm.trend === 'number') val = cm.trend;
          else if (typeof cm.low === 'number') val = cm.low;
        }
        tcgPriceHints[c.id] = val;
      });
    }));
  }

  function tcgCardPriceHint(id) {
    var v = tcgPriceHints[id];
    return typeof v === 'number' ? v : null;
  }

  function tcgSetReleaseHint(setId) {
    var info = setId ? tcgSetInfoCache[setId] : null;
    return info && info.releaseDate ? info.releaseDate : null;
  }

  function sortTcgCards(cards) {
    var arr = cards.slice();
    if (tcgSort === 'name') {
      arr.sort(function(a, b) { return String(a.name || '').localeCompare(String(b.name || '')); });
    } else if (tcgSort === 'number') {
      arr.sort(function(a, b) {
        var an = parseInt(String(a.localId || '').replace(/\D/g, ''), 10);
        var bn = parseInt(String(b.localId || '').replace(/\D/g, ''), 10);
        if (isNaN(an)) an = 999999;
        if (isNaN(bn)) bn = 999999;
        return an - bn;
      });
    } else if (tcgSort === 'price-asc' || tcgSort === 'price-desc') {
      var dir = tcgSort === 'price-asc' ? 1 : -1;
      arr.sort(function(a, b) {
        var ap = tcgCardPriceHint(a.id);
        var bp = tcgCardPriceHint(b.id);
        // Las cartas sin precio conocido (todavía sin consultar, o Cardmarket no tiene dato)
        // se quedan siempre al final, sea cual sea la dirección elegida.
        if (ap == null && bp == null) return 0;
        if (ap == null) return 1;
        if (bp == null) return -1;
        return (ap - bp) * dir;
      });
    } else if (tcgSort === 'newest') {
      arr.sort(function(a, b) {
        var ad = tcgSetReleaseHint(tcgCardSetId(a));
        var bd = tcgSetReleaseHint(tcgCardSetId(b));
        if (!ad && !bd) return 0;
        if (!ad) return 1;
        if (!bd) return -1;
        return ad < bd ? 1 : ad > bd ? -1 : 0;
      });
    }
    return arr;
  }

  // Igual que sortTcgCards pero para las cartas añadidas a mano (usan otros nombres de
  // campo: displayName/number en vez de name/localId). Precio y fecha de salida no se
  // ordenan porque las cartas manuales no tienen esos datos; se quedan en su orden actual.
  function sortCustomTcgCards(entries) {
    var arr = entries.slice();
    if (tcgSort === 'name') {
      arr.sort(function(a, b) { return String(a.displayName || '').localeCompare(String(b.displayName || '')); });
    } else if (tcgSort === 'number') {
      arr.sort(function(a, b) {
        var an = parseInt(String(a.number || '').replace(/\D/g, ''), 10);
        var bn = parseInt(String(b.number || '').replace(/\D/g, ''), 10);
        if (isNaN(an)) an = 999999;
        if (isNaN(bn)) bn = 999999;
        return an - bn;
      });
    }
    return arr;
  }

  function renderTcgResults(cards, myRequestId, name, totalMatched, englishName) {
    if (myRequestId !== tcgRequestId) return;
    tcgCompletionEl.hidden = true;
    if (tcgViewingOwnedOnly) {
      cards = cards.filter(function(c) { return tcgOwned.has(c.id); });
      totalMatched = cards.length;
    }
    tcgLastResults = { cards: cards, name: name, totalMatched: totalMatched, englishName: englishName || name };
    tcgGridEl.innerHTML = '';
    var customSlug = speciesSlug(tcgLastResults.englishName || '');
    var customMatches = customCardsForSlug(customSlug).filter(function(entry) {
      return !tcgViewingOwnedOnly || tcgOwned.has(entry.id);
    });
    if (cards.length === 0 && customMatches.length === 0) {
      tcgStatusEl.textContent = 'No se encontraron cartas de \u201c' + name + '\u201d en ' + tcgLangLabel(tcgLang) + '.';
      tcgStatusEl.style.display = 'block';
      return;
    }
    if (cards.length === 0) {
      tcgStatusEl.style.display = 'none';
    } else if (totalMatched && totalMatched > cards.length) {
      tcgStatusEl.textContent = cards.length + ' de ' + totalMatched + ' cartas disponibles en ' + tcgLangLabel(tcgLang) + '.';
      tcgStatusEl.style.display = 'block';
      tcgStatusEl.style.padding = '0 0 14px';
    } else {
      tcgStatusEl.style.display = 'none';
    }
    var ordered = sortTcgCards(cards);
    ordered.forEach(function(card) {
      var setLabel = card.set ? card.set.name : (card.id.split('-')[0] || '');
      tcgGridEl.appendChild(buildTcgCard(card, setLabel, tcgLastResults.englishName));
    });
    sortCustomTcgCards(customMatches).forEach(function(entry) { tcgGridEl.appendChild(buildCustomTcgCard(entry)); });
    maybeWarmSortData(cards, myRequestId);
    renderTcgCompletion(cards, myRequestId);
    loadSharedTcgImageOverrides(cards, myRequestId);
  }

  // Cuánto costaría, al precio actual, comprar las cartas de esta búsqueda que aún no tienes.
  // Reutiliza el mismo caché de precio (tcgPriceHints) que ya usa el ordenado por precio, así
  // que si luego se ordena por precio no hay que volver a pedir nada.
  function renderTcgCompletion(cards, myRequestId) {
    if (tcgViewingOwnedOnly) { tcgCompletionEl.hidden = true; return; }
    var missing = cards.filter(function(c) { return !tcgOwned.has(c.id); });
    if (missing.length === 0) { tcgCompletionEl.hidden = true; return; }
    tcgCompletionEl.hidden = false;
    tcgCompletionEl.textContent = 'Calculando el coste de completar esta búsqueda\u2026';
    ensureCardPriceHints(missing).then(function() {
      if (myRequestId !== tcgRequestId) return;
      var total = 0, known = 0;
      missing.forEach(function(c) {
        var v = tcgCardPriceHint(c.id);
        if (v !== null) { total += v; known++; }
      });
      if (known === 0) {
        tcgCompletionEl.innerHTML = 'Te faltan <strong>' + missing.length + '</strong> cartas de esta búsqueda, sin precio conocido todavía.';
        return;
      }
      var priceNote = known < missing.length ? ' (' + known + ' de ' + missing.length + ' con precio conocido)' : '';
      tcgCompletionEl.innerHTML = 'Te faltan <strong>' + missing.length + '</strong> cartas de esta búsqueda \u00b7 <strong>' +
        (formatEuro(total) || '0,00 \u20ac') + '</strong> al precio actual' + priceNote + '.';
    });
  }

  // Ordenar por precio o por fecha de salida necesita datos que las cartas no traen de serie
  // (el precio hay que pedirlo carta a carta, la fecha del set una vez por set) — así que la
  // primera vez la lista se pinta con lo que ya haya en caché (las que no tengan dato se van al
  // final) y, en cuanto llega el resto, se reordena sola sin repetir la búsqueda ni tocar el
  // texto de estado.
  function maybeWarmSortData(cards, myRequestId) {
    if (tcgSort === 'price-asc' || tcgSort === 'price-desc') {
      if (!cards.some(function(c) { return tcgPriceHints[c.id] === undefined; })) return;
      ensureCardPriceHints(cards).then(function() {
        if (myRequestId !== tcgRequestId || !tcgLastResults || tcgLastResults.cards !== cards) return;
        refreshTcgGridOrderOnly();
      });
    } else if (tcgSort === 'newest') {
      var setIds = [];
      cards.forEach(function(c) {
        var sid = tcgCardSetId(c);
        if (sid && tcgSetInfoCache[sid] === undefined && setIds.indexOf(sid) === -1) setIds.push(sid);
      });
      if (setIds.length === 0) return;
      Promise.all(setIds.map(ensureSetInfo)).then(function() {
        if (myRequestId !== tcgRequestId || !tcgLastResults || tcgLastResults.cards !== cards) return;
        refreshTcgGridOrderOnly();
      });
    }
  }

  function refreshTcgGridOrderOnly() {
    if (!tcgLastResults) return;
    var ordered = sortTcgCards(tcgLastResults.cards);
    tcgGridEl.innerHTML = '';
    ordered.forEach(function(card) {
      var setLabel = card.set ? card.set.name : (card.id.split('-')[0] || '');
      tcgGridEl.appendChild(buildTcgCard(card, setLabel, tcgLastResults.englishName));
    });
    var customSlug = speciesSlug(tcgLastResults.englishName || '');
    var customMatches = customCardsForSlug(customSlug).filter(function(entry) {
      return !tcgViewingOwnedOnly || tcgOwned.has(entry.id);
    });
    sortCustomTcgCards(customMatches).forEach(function(entry) { tcgGridEl.appendChild(buildCustomTcgCard(entry)); });
  }

  // Rangos de la Pokédex nacional por generación (estables, no cambian).
  var GEN_RANGES = [
    { id: 1, region: 'kanto', min: 1, max: 151 },
    { id: 2, region: 'johto', min: 152, max: 251 },
    { id: 3, region: 'hoenn', min: 252, max: 386 },
    { id: 4, region: 'sinnoh', min: 387, max: 493 },
    { id: 5, region: 'unova', min: 494, max: 649 },
    { id: 6, region: 'kalos', min: 650, max: 721 },
    { id: 7, region: 'alola', min: 722, max: 809 },
    { id: 8, region: 'galar', min: 810, max: 905 },
    { id: 9, region: 'paldea', min: 906, max: 1025 }
  ];

  // Colores oficiales de los 18 tipos. El tipo de un Pokémon no cambia nunca,
  // así que esto se pide una vez a PokeAPI (18 peticiones, una por tipo) y se
  // guarda en localStorage para siempre: no hace falta refrescarlo jamás ni
  // pedir el detalle de cada Pokémon uno a uno (eso sí sería lento, ver nota
  // de fetchAllGenerations más abajo).
  var POKE_TYPE_COLORS = {
    normal:'#A8A878', fire:'#F08030', water:'#6890F0', electric:'#F8D030',
    grass:'#78C850', ice:'#98D8D8', fighting:'#C03028', poison:'#A040A0',
    ground:'#E0C068', flying:'#A890F0', psychic:'#F85888', bug:'#A8B820',
    rock:'#B8A038', ghost:'#705898', dragon:'#7038F8', dark:'#705848',
    steel:'#B8B8D0', fairy:'#EE99AC'
  };
  var POKE_TYPE_ORDER = Object.keys(POKE_TYPE_COLORS);
  var pokemonTypesMap = {}; // id numérico -> ['fire'] o ['grass','poison']

  function loadPokemonTypesCache() {
    try {
      var raw = localStorage.getItem(POKE_TYPES_CACHE_KEY);
      if (raw) pokemonTypesMap = JSON.parse(raw) || {};
    } catch (e) { pokemonTypesMap = {}; }
  }

  function savePokemonTypesCache() {
    try { localStorage.setItem(POKE_TYPES_CACHE_KEY, JSON.stringify(pokemonTypesMap)); } catch (e) {}
  }

  // nameToId: { "bulbasaur": 1, ... }, construido a partir de la misma lista
  // de especies que ya se usa para pintar la Pokédex. No distingue qué tipo
  // es el "principal" de cada Pokémon (PokeAPI no lo da por esta vía) — para
  // un punto de color esto no hace falta: si tiene dos tipos, se muestran los
  // dos a partes iguales.
  function ensurePokemonTypesLoaded(nameToId) {
    if (Object.keys(pokemonTypesMap).length > 0) { renderAllTypeDots(); return; }
    var tasks = POKE_TYPE_ORDER.map(function(typeName) {
      return fetch('https://pokeapi.co/api/v2/type/' + typeName + '/')
        .then(function(res) { return res.ok ? res.json() : null; })
        .then(function(data) { return { typeName: typeName, data: data }; })
        .catch(function() { return { typeName: typeName, data: null }; });
    });
    Promise.all(tasks).then(function(results) {
      results.forEach(function(r) {
        if (!r.data || !Array.isArray(r.data.pokemon)) return;
        r.data.pokemon.forEach(function(entry) {
          var id = nameToId[entry.pokemon.name];
          if (!id) return;
          if (!pokemonTypesMap[id]) pokemonTypesMap[id] = [];
          if (pokemonTypesMap[id].indexOf(r.typeName) === -1) pokemonTypesMap[id].push(r.typeName);
        });
      });
      if (Object.keys(pokemonTypesMap).length > 0) {
        savePokemonTypesCache();
        renderAllTypeDots();
      }
    });
  }

  function buildTypeDot(id) {
    var types = pokemonTypesMap[id];
    if (!types || !types.length) return null;
    var dot = document.createElement('span');
    dot.className = 'poke-type-dot';
    if (types.length === 1) {
      dot.style.background = POKE_TYPE_COLORS[types[0]];
    } else {
      var sorted = types.slice().sort(function(a, b) { return POKE_TYPE_ORDER.indexOf(a) - POKE_TYPE_ORDER.indexOf(b); });
      dot.style.background = 'linear-gradient(90deg, ' + POKE_TYPE_COLORS[sorted[0]] + ' 50%, ' + POKE_TYPE_COLORS[sorted[1]] + ' 50%)';
    }
    return dot;
  }

  function blendHexColors(hexA, hexB) {
    var a = [parseInt(hexA.substr(1,2),16), parseInt(hexA.substr(3,2),16), parseInt(hexA.substr(5,2),16)];
    var b = [parseInt(hexB.substr(1,2),16), parseInt(hexB.substr(3,2),16), parseInt(hexB.substr(5,2),16)];
    return '#' + a.map(function(v, i) { return Math.round((v + b[i]) / 2).toString(16).padStart(2, '0'); }).join('');
  }

  // Un único color por Pokémon (mezcla de los dos si es de doble tipo) para el resplandor
  // sutil detrás del sprite de las cartas que ya tienes. A diferencia del punto de tipo,
  // aquí sí hace falta un solo color, así que para el doble tipo simplemente se mezclan
  // a partes iguales en vez de elegir uno como "principal" (dato que no tenemos).
  function pokemonGlowColor(id) {
    var types = pokemonTypesMap[id];
    if (!types || !types.length) return null;
    if (types.length === 1) return POKE_TYPE_COLORS[types[0]];
    var sorted = types.slice().sort(function(a, b) { return POKE_TYPE_ORDER.indexOf(a) - POKE_TYPE_ORDER.indexOf(b); });
    return blendHexColors(POKE_TYPE_COLORS[sorted[0]], POKE_TYPE_COLORS[sorted[1]]);
  }

  // Se guarda como variable CSS inerte en la propia tarjeta (tenga o no ya la clase "owned"):
  // el resplandor solo se ve de verdad cuando el CSS de .poke-card.owned la usa, así que no
  // hay que tocar nada en el código que marca/desmarca un Pokémon como tuyo.
  function applyTypeGlow(card, id) {
    var color = pokemonGlowColor(id);
    if (color) card.style.setProperty('--type-tint', color + '2e');
  }

  // Se llama tras cargar los tipos (una vez por visita, gracias a la caché):
  // añade el punto a cada tarjeta ya pintada que todavía no lo tenga.
  function renderAllTypeDots() {
    gensContainer.querySelectorAll('.poke-card:not(.has-type-dot)').forEach(function(card) {
      var id = Number(card.dataset.id);
      var dot = buildTypeDot(id);
      if (!dot) return;
      card.classList.add('has-type-dot');
      card.appendChild(dot);
      applyTypeGlow(card, id);
    });
  }

  // Antes esto hacía 10 peticiones (1 para listar generaciones + 9, una por
  // generación, con datos de sobra: movimientos, tipos, grupos de versión...).
  // Con una única petición a /pokemon-species (solo nombres y números) y
  // agrupando aquí mismo por rango de Pokédex nacional, se consigue el mismo
  // resultado mucho más rápido.
  function fetchAllGenerations() {
    return fetch('https://pokeapi.co/api/v2/pokemon-species?limit=2000&offset=0')
      .then(function(res) {
        if (!res.ok) throw new Error('species failed');
        return res.json();
      })
      .then(function(data) {
        var species = (data.results || []).map(function(s) {
          return { id: idFromUrl(s.url), name: s.name };
        }).sort(function(a, b) { return a.id - b.id; });

        var gens = GEN_RANGES.map(function(g) {
          return {
            id: g.id,
            region: g.region,
            list: species.filter(function(s) { return s.id >= g.min && s.id <= g.max; })
          };
        });

        // Por si en el futuro PokeAPI añade Pokémon más allá del último rango
        // conocido (nueva generación) antes de actualizar esta lista, se agrupan
        // aparte para que no desaparezcan.
        var lastMax = GEN_RANGES[GEN_RANGES.length - 1].max;
        var extra = species.filter(function(s) { return s.id > lastMax; });
        if (extra.length) {
          gens.push({ id: GEN_RANGES.length + 1, region: null, list: extra });
        }

        return gens;
      });
  }

  function buildImg(id) {
    var img = document.createElement('img');
    img.loading = 'lazy';
    img.alt = '';
    img.draggable = false;
    img.dataset.attempt = '0';
    img.src = officialArtUrl(id);
    img.onerror = function() {
      var attempt = Number(img.dataset.attempt);
      if (attempt === 0) {
        img.dataset.attempt = '1';
        img.src = basicSpriteUrl(id);
      } else {
        img.onerror = null;
        img.classList.add('img-missing');
      }
    };
    return img;
  }

  function setCardOwned(card, willOwn) {
    if (card.classList.contains('owned') === willOwn) return false;
    card.classList.toggle('owned', willOwn);
    card.setAttribute('aria-pressed', String(willOwn));
    var id = Number(card.dataset.id);
    var displayName = formatName(card.dataset.name);
    card.setAttribute('aria-label', displayName + ', ' + formatNum(id) + (willOwn ? ', en tu colección' : ', no la tienes'));
    if (willOwn) owned.add(id); else owned.delete(id);
    return true;
  }

  function buildCard(pokemon) {
    var card = document.createElement('button');
    card.type = 'button';
    card.className = 'poke-card';
    card.dataset.id = pokemon.id;
    card.dataset.name = pokemon.name;

    var isOwned = owned.has(pokemon.id);
    var displayName = formatName(pokemon.name);
    if (isOwned) card.classList.add('owned');
    card.setAttribute('aria-pressed', String(isOwned));
    card.setAttribute('aria-label', displayName + ', ' + formatNum(pokemon.id) + (isOwned ? ', en tu colección' : ', no la tienes'));

    var check = document.createElement('span');
    check.className = 'poke-check';
    check.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';

    var spriteWrap = document.createElement('span');
    spriteWrap.className = 'poke-sprite-wrap';
    spriteWrap.appendChild(buildImg(pokemon.id));

    var meta = document.createElement('span');
    meta.className = 'poke-meta';
    var num = document.createElement('span');
    num.className = 'poke-num';
    num.textContent = formatNum(pokemon.id);

    var name = document.createElement('span');
    name.className = 'poke-name';
    name.textContent = displayName;

    card.appendChild(check);
    card.appendChild(spriteWrap);
    var plus = document.createElement('span');
    plus.className = 'poke-more';
    plus.setAttribute('role', 'button');
    plus.setAttribute('aria-label', 'Ver ficha de ' + displayName);
    plus.textContent = '+';
    ['touchstart', 'touchend', 'mousedown', 'pointerdown'].forEach(function(t) { plus.addEventListener(t, function(e) { e.stopPropagation(); }, { passive: true }); });
    plus.addEventListener('click', function(e) { e.stopPropagation(); e.preventDefault(); openDexDetail(pokemon.id); });
    meta.appendChild(num);
    meta.appendChild(plus);
    card.appendChild(meta);
    card.appendChild(name);
    var typeDot = buildTypeDot(pokemon.id);
    if (typeDot) { card.classList.add('has-type-dot'); card.appendChild(typeDot); applyTypeGlow(card, pokemon.id); }

    card.addEventListener('click', function() {
      var willOwn = !card.classList.contains('owned');
      if (setCardOwned(card, willOwn)) {
        var sec = card.closest('.gen-section');
        updateSectionCount(sec);
        saveOwned();
        updateOverallCount();
        if (missingOnly) applyFilters();
        showUndoToast(displayName + (willOwn ? ' a\u00f1adido a tu Pok\u00e9dex.' : ' quitado de tu Pok\u00e9dex.'), function() {
          if (setCardOwned(card, !willOwn)) {
            updateSectionCount(card.closest('.gen-section'));
            saveOwned();
            updateOverallCount();
            if (missingOnly) applyFilters();
          }
        });
        if (willOwn) uxCheckGenComplete(sec);
      }
    });

    return card;
  }

  function updateSectionCount(section) {
    var cards = section.querySelectorAll('.poke-card');
    var ownedCount = section.querySelectorAll('.poke-card.owned').length;
    var total = cards.length;
    section.querySelector('[data-count]').textContent = ownedCount + '/' + total;

    var tome = binderGridEl.querySelector('.binder[data-gen="' + section.dataset.gen + '"]');
    if (tome) {
      tome.querySelector('[data-count]').textContent = ownedCount + '/' + total;
    }
  }

  function updateOverallCount() {
    var ownedTotal = gensContainer.querySelectorAll('.poke-card.owned').length;
    overallCountEl.textContent = ownedTotal + ' / ' + totalCount;
    renderHome();
    var pct = totalCount ? (ownedTotal / totalCount) * 100 : 0;
    overallFillEl.style.width = pct + '%';
  }

  function cardMatchesFilters(card) {
    var matchesSearch = true;
    if (searchQuery) {
      var name = card.dataset.name.toLowerCase();
      var num = String(card.dataset.id);
      matchesSearch = name.indexOf(searchQuery) !== -1 || num.indexOf(searchQuery.replace('#', '')) !== -1;
    }
    var matchesMissing = !missingOnly || !card.classList.contains('owned');
    return matchesSearch && matchesMissing;
  }

  function applyFilters() {
    var filtersActive = searchQuery !== '' || missingOnly;
    var sections = gensContainer.querySelectorAll('.gen-section:not(.is-inactive)');
    var anyVisible = false;

    sections.forEach(function(section) {
      var sectionHasMatch = false;
      section.querySelectorAll('.poke-card').forEach(function(card) {
        var matches = cardMatchesFilters(card);
        card.classList.toggle('is-filtered-out', !matches);
        if (matches) sectionHasMatch = true;
      });
      section.classList.toggle('is-hidden', filtersActive && !sectionHasMatch);
      if (sectionHasMatch) anyVisible = true;
    });

    noResultsEl.classList.toggle('show', filtersActive && !anyVisible);
    scheduleDexSort();
  }

  // ---------- Ordenar la Pokédex por estadística base ----------
  // Las estadísticas base no cambian nunca: se piden a PokeAPI una sola vez por Pokémon y se
  // guardan en el dispositivo. Solo se piden las de los Pokémon que se están viendo.
  var BASE_STATS_KEY = 'pokecheck_base_stats_v1';
  var baseStats = {};
  try { baseStats = JSON.parse(localStorage.getItem(BASE_STATS_KEY) || '{}') || {}; } catch (e) { baseStats = {}; }
  var dexSortKey = 'num', dexSortAsc = true, dexSortToken = 0, dexSortTimer = null;
  var dexSortSelect = document.getElementById('dex-sort-select');
  var dexSortDirBtn = document.getElementById('dex-sort-dir');
  var dexSortStatusEl = document.getElementById('dex-sort-status');

  function dexSortValue(id) {
    var st = baseStats[id];
    if (!st) return null;
    if (dexSortKey === 'total') return st.reduce(function(a, b) { return a + b; }, 0);
    return st[Number(dexSortKey)];
  }
  function ensureBaseStats(ids, onProgress) {
    var pending = ids.filter(function(id) { return !baseStats[id]; }), i = 0, done = 0;
    if (!pending.length) return Promise.resolve();
    function next() {
      if (i >= pending.length) return Promise.resolve();
      var id = pending[i++];
      return fetch('https://pokeapi.co/api/v2/pokemon/' + id + '/')
        .then(function(r) { return r.ok ? r.json() : null; })
        .then(function(d) {
          if (d && d.stats && d.stats.length === 6) baseStats[id] = d.stats.map(function(x) { return x.base_stat; });
        })
        .catch(function() {})
        .then(function() {
          done++;
          if (done % 100 === 0) { try { localStorage.setItem(BASE_STATS_KEY, JSON.stringify(baseStats)); } catch (e) {} }
          if (onProgress) onProgress(done, pending.length);
          return next();
        });
    }
    var ws = [];
    for (var w = 0; w < 8; w++) ws.push(next());
    return Promise.all(ws).then(function() {
      try { localStorage.setItem(BASE_STATS_KEY, JSON.stringify(baseStats)); } catch (e) {}
    });
  }
  function scheduleDexSort() {
    if (dexSortKey === 'num' && dexSortAsc && !gensContainer.querySelector('.poke-stat-badge') && !gensContainer.querySelector('.poke-grid[data-sorted]')) return;
    clearTimeout(dexSortTimer);
    dexSortTimer = setTimeout(applyDexSort, 120);
  }
  function applyDexSort() {
    if (detailViewEl.hidden) return;
    var token = ++dexSortToken;
    var grids = Array.prototype.filter.call(gensContainer.querySelectorAll('.gen-section:not(.is-inactive) .poke-grid'), function(g) { return true; });
    var useStats = dexSortKey !== 'num';
    var cards = [];
    grids.forEach(function(g) { Array.prototype.forEach.call(g.children, function(c) { if (!c.classList.contains('is-filtered-out')) cards.push(c); }); });
    function paint() {
      if (token !== dexSortToken) return;
      grids.forEach(function(g) {
        var list = Array.prototype.slice.call(g.children);
        list.sort(function(a, b) {
          var ia = Number(a.dataset.id), ib = Number(b.dataset.id);
          var va = useStats ? dexSortValue(ia) : ia, vb = useStats ? dexSortValue(ib) : ib;
          if (va == null && vb == null) return ia - ib;
          if (va == null) return 1;
          if (vb == null) return -1;
          if (va !== vb) return dexSortAsc ? va - vb : vb - va;
          return ia - ib;
        });
        list.forEach(function(c) {
          g.appendChild(c);
          var badge = c.querySelector('.poke-stat-badge');
          if (!useStats) { if (badge) badge.remove(); return; }
          var v = dexSortValue(Number(c.dataset.id));
          if (!badge) { badge = document.createElement('span'); badge.className = 'poke-stat-badge'; c.appendChild(badge); }
          badge.textContent = v == null ? '–' : String(v);
        });
        if (useStats || !dexSortAsc) g.setAttribute('data-sorted', '1'); else g.removeAttribute('data-sorted');
      });
      dexSortStatusEl.hidden = true;
    }
    if (!useStats) { paint(); return; }
    var ids = cards.map(function(c) { return Number(c.dataset.id); });
    if (ids.every(function(id) { return baseStats[id]; })) { paint(); return; }
    dexSortStatusEl.hidden = false;
    dexSortStatusEl.textContent = 'Cargando estadísticas…';
    ensureBaseStats(ids, function(d, t) {
      if (token === dexSortToken) dexSortStatusEl.textContent = 'Cargando estadísticas… ' + d + '/' + t;
    }).then(paint);
  }
  // ---------- Ranking global (todos los Pokémon, incluidas Mega y formas) ----------
  var GLOBAL_LIST_KEY = 'pokecheck_all_forms_v1';
  var GLOBAL_PAGE = 100;
  // Se descartan formas que solo cambian el aspecto (gorras de Pikachu, Gigamax, Totem...) y
  // repetirían las mismas estadísticas que la forma base.
  var GLOBAL_EXCLUDE = /(-gmax|-starter|-totem.*|-cosplay|-rock-star|-belle|-pop-star|-phd|-libre|-original-cap|-hoenn-cap|-sinnoh-cap|-unova-cap|-kalos-cap|-alola-cap|-partner-cap|-world-cap)$/;
  var globalList = null, globalKey = '5', globalAsc = false, globalForms = true, globalShown = GLOBAL_PAGE, globalToken = 0;
  var globalViewEl = document.getElementById('global-view');
  var globalListEl = document.getElementById('global-list');
  var globalStatusEl = document.getElementById('global-status');
  var globalMoreBtn = document.getElementById('global-more-btn');
  var globalSortSelect = document.getElementById('global-sort-select');
  var globalDirBtn = document.getElementById('global-dir-btn');
  var globalFormsBtn = document.getElementById('global-forms-btn');

  function loadGlobalList() {
    if (globalList) return Promise.resolve(globalList);
    try {
      var cached = JSON.parse(localStorage.getItem(GLOBAL_LIST_KEY) || 'null');
      if (Array.isArray(cached) && cached.length > 1000) { globalList = cached; return Promise.resolve(globalList); }
    } catch (e) {}
    return fetch('https://pokeapi.co/api/v2/pokemon?limit=2000&offset=0')
      .then(function(r) { if (!r.ok) throw new Error('list'); return r.json(); })
      .then(function(d) {
        globalList = (d.results || []).map(function(x) { return { id: idFromUrl(x.url), name: x.name }; })
          .filter(function(x) { return !GLOBAL_EXCLUDE.test(x.name); })
          .sort(function(a, b) { return a.id - b.id; });
        try { localStorage.setItem(GLOBAL_LIST_KEY, JSON.stringify(globalList)); } catch (e) {}
        return globalList;
      });
  }
  function globalValue(id) {
    var st = baseStats[id];
    if (!st) return null;
    return globalKey === 'total' ? st.reduce(function(a, b) { return a + b; }, 0) : st[Number(globalKey)];
  }
  function renderGlobal(append) {
    if (!globalList) return;
    var entries = globalList.filter(function(x) { return (globalForms || x.id <= 1025) && baseStats[x.id]; });
    entries.sort(function(a, b) {
      var va = globalValue(a.id), vb = globalValue(b.id);
      return va !== vb ? (globalAsc ? va - vb : vb - va) : a.id - b.id;
    });
    var max = entries.reduce(function(m, x) { return Math.max(m, globalValue(x.id)); }, 1);
    var from = append ? globalListEl.children.length : 0, to = Math.min(entries.length, globalShown);
    if (!append) globalListEl.innerHTML = '';
    for (var i = from; i < to; i++) {
      var x = entries[i], v = globalValue(x.id);
      var row = document.createElement('div');
      row.className = 'global-row';
      row.innerHTML = '<span class="global-rank">' + (i + 1) + '</span><span class="global-img"></span>' +
        '<div class="global-main"><div class="global-name">' + shareEscapeHtml(formatName(x.name)) + '</div>' +
        '<div class="global-bar"><i style="width:' + Math.round(v / max * 100) + '%"></i></div></div><span class="global-val">' + v + '</span>';
      row.querySelector('.global-img').appendChild(buildImg(x.id));
      globalListEl.appendChild(row);
    }
    globalMoreBtn.hidden = to >= entries.length;
    globalMoreBtn.textContent = 'Mostrar más (' + (entries.length - to) + ' restantes)';
    globalStatusEl.hidden = false;
    globalStatusEl.textContent = entries.length + ' Pokémon' + (globalForms ? ' (con Mega y formas alternativas)' : ' (solo formas base)');
  }
  function openGlobal() {
    var token = ++globalToken;
    shelfViewEl.hidden = true;
    detailViewEl.hidden = true;
    globalViewEl.hidden = false;
    window.scrollTo(0, 0);
    pushDetailHistory();
    updateShelfFit();
    globalStatusEl.hidden = false;
    globalStatusEl.textContent = 'Cargando lista de Pokémon…';
    globalListEl.innerHTML = '';
    globalMoreBtn.hidden = true;
    loadGlobalList().then(function(list) {
      if (token !== globalToken) return;
      var pending = list.filter(function(x) { return !baseStats[x.id]; }).length;
      if (!pending) { globalShown = GLOBAL_PAGE; renderGlobal(false); return; }
      globalStatusEl.textContent = 'Cargando estadísticas… 0/' + pending + ' (solo la primera vez; se guardan en tu dispositivo)';
      return ensureBaseStats(list.map(function(x) { return x.id; }), function(d, t) {
        if (token === globalToken) globalStatusEl.textContent = 'Cargando estadísticas… ' + d + '/' + t + ' (solo la primera vez; se guardan en tu dispositivo)';
      }).then(function() {
        if (token !== globalToken) return;
        globalShown = GLOBAL_PAGE;
        renderGlobal(false);
      });
    }).catch(function() {
      if (token === globalToken) globalStatusEl.textContent = 'No se pudo cargar la lista. Comprueba tu conexión e inténtalo de nuevo.';
    });
  }
  document.getElementById('global-open-btn').addEventListener('click', openGlobal);
  document.getElementById('global-back-btn').addEventListener('click', function() { globalToken++; exitToShelf(); });
  globalMoreBtn.addEventListener('click', function() { globalShown += GLOBAL_PAGE; renderGlobal(true); });
  globalSortSelect.addEventListener('change', function() { globalKey = globalSortSelect.value; globalShown = GLOBAL_PAGE; renderGlobal(false); });
  globalDirBtn.addEventListener('click', function() {
    globalAsc = !globalAsc;
    globalDirBtn.innerHTML = globalAsc ? '&uarr; De menor a mayor' : '&darr; De mayor a menor';
    globalShown = GLOBAL_PAGE; renderGlobal(false);
  });
  globalFormsBtn.addEventListener('click', function() {
    globalForms = !globalForms;
    globalFormsBtn.textContent = 'Con formas alternativas: ' + (globalForms ? 'sí' : 'no');
    globalShown = GLOBAL_PAGE; renderGlobal(false);
  });

  dexSortSelect.addEventListener('change', function() {
    dexSortKey = dexSortSelect.value;
    dexSortAsc = dexSortKey === 'num';
    dexSortDirBtn.innerHTML = dexSortAsc ? '&uarr; De menor a mayor' : '&darr; De mayor a menor';
    applyDexSort();
  });
  dexSortDirBtn.addEventListener('click', function() {
    dexSortAsc = !dexSortAsc;
    dexSortDirBtn.innerHTML = dexSortAsc ? '&uarr; De menor a mayor' : '&darr; De mayor a menor';
    applyDexSort();
  });

  function buildSection(gen) {
    var section = document.createElement('section');
    section.className = 'gen-section';
    section.dataset.gen = gen.id;

    var header = document.createElement('div');
    header.className = 'gen-header';

    var roman = document.createElement('span');
    roman.className = 'gen-roman';
    roman.textContent = toRoman(gen.id);

    var region = document.createElement('span');
    region.className = 'gen-region';
    var regionName = gen.region ? gen.region.charAt(0).toUpperCase() + gen.region.slice(1) : ('Generaci\u00f3n ' + gen.id);
    region.textContent = regionName;

    var count = document.createElement('span');
    count.className = 'gen-count';
    count.dataset.count = '';

    header.appendChild(roman);
    header.appendChild(region);
    header.appendChild(count);

    var body = document.createElement('div');
    body.className = 'gen-body';

    var grid = document.createElement('div');
    grid.className = 'poke-grid';
    gen.list.forEach(function(p) {
      grid.appendChild(buildCard(p));
    });
    body.appendChild(grid);

    section.appendChild(header);
    section.appendChild(body);

    return section;
  }

  function buildBinder(gen) {
    var color = BINDER_COLORS[(gen.id - 1) % BINDER_COLORS.length];
    var regionName = gen.region ? gen.region.charAt(0).toUpperCase() + gen.region.slice(1) : ('Generaci\u00f3n ' + gen.id);

    var binder = document.createElement('button');
    binder.type = 'button';
    binder.className = 'binder';
    binder.dataset.gen = gen.id;
    binder.style.setProperty('--binder-color', color);
    binder.setAttribute('aria-label', 'Abrir generaci\u00f3n ' + toRoman(gen.id) + ', ' + regionName);

    var spine = document.createElement('span');
    spine.className = 'binder-spine';

    var cover = document.createElement('span');
    cover.className = 'binder-cover';

    var tab = document.createElement('span');
    tab.className = 'binder-tab';
    tab.textContent = 'GEN ' + toRoman(gen.id);

    var roman = document.createElement('span');
    roman.className = 'binder-roman';
    roman.textContent = toRoman(gen.id);

    var region = document.createElement('span');
    region.className = 'binder-region';
    region.textContent = regionName;

    var count = document.createElement('span');
    count.className = 'binder-count';
    count.dataset.count = '';
    count.textContent = '0/' + gen.list.length;

    cover.appendChild(tab);
    cover.appendChild(roman);
    cover.appendChild(region);
    cover.appendChild(count);

    binder.appendChild(spine);
    binder.appendChild(cover);

    binder.addEventListener('click', function() {
      triggerBinderOpen(binder, gen);
    });

    return binder;
  }

  function buildBinderGrid(gens) {
    binderGridEl.innerHTML = '';
    for (var i = 0; i < gens.length; i += 3) {
      var row = document.createElement('div');
      row.className = 'shelf-row';
      gens.slice(i, i + 3).forEach(function(gen) {
        row.appendChild(buildBinder(gen));
      });
      binderGridEl.appendChild(row);
    }
  }

  function triggerBinderOpen(binderEl, gen) {
    if (isAnimatingBinder) return;
    isAnimatingBinder = true;
    binderEl.classList.add('is-opening');
    var delay = REDUCE_MOTION ? 0 : 480;
    setTimeout(function() {
      binderEl.classList.remove('is-opening');
      isAnimatingBinder = false;
      enterDetailMode(gen.id);
    }, delay);
  }

  function pushDetailHistory() {
    if (!history.state || history.state.dexView !== 'detail') {
      history.pushState({ dexView: 'detail' }, '');
    }
  }

  window.addEventListener('popstate', function() {
    if (handlePopupPopstate()) return;
    if (shelfViewEl.hidden) exitToShelf();
  });

  function updateShelfFit() {
    var isShelf = !dexViewEl.hidden && !shelfViewEl.hidden;
    document.body.classList.toggle('fit-shelf', isShelf);
    // "Solo lo que me falta" solo tiene sentido dentro de una generación
    var globalOpen = !document.getElementById('global-view').hidden;
    var fr = document.querySelector('#dex-controls .filter-row');
    if (fr) fr.hidden = isShelf || globalOpen;
    var gr = document.getElementById('dex-global-row');
    if (gr) gr.hidden = !isShelf;
    var sw = document.querySelector('#dex-controls .search-wrap');
    if (sw) sw.hidden = globalOpen;
  }
  function closeGlobal() { document.getElementById('global-view').hidden = true; }

  function maybeShowSwipeHint() {
    if (localStorage.getItem(SWIPE_HINT_KEY)) return;
    try { localStorage.setItem(SWIPE_HINT_KEY, '1'); } catch (e) {}
    swipeHintEl.hidden = false;
    setTimeout(function() { swipeHintEl.hidden = true; }, 2700);
  }

  function enterDetailMode(genId) {
    currentGenId = genId;
    gensContainer.querySelectorAll('.gen-section').forEach(function(section) {
      section.classList.toggle('is-inactive', Number(section.dataset.gen) !== genId);
    });
    closeGlobal();
    shelfViewEl.hidden = true;
    detailViewEl.hidden = false;
    window.scrollTo(0, 0);
    applyFilters();
    pushDetailHistory();
    updateShelfFit();
    maybeShowSwipeHint();
  }

  function enterSearchMode() {
    currentGenId = null;
    gensContainer.querySelectorAll('.gen-section').forEach(function(section) {
      section.classList.remove('is-inactive');
    });
    closeGlobal();
    shelfViewEl.hidden = true;
    detailViewEl.hidden = false;
    applyFilters();
    pushDetailHistory();
    updateShelfFit();
  }

  function exitToShelf() {
    closeGlobal();
    currentGenId = null;
    detailViewEl.hidden = true;
    shelfViewEl.hidden = false;
    searchInput.value = '';
    searchQuery = '';
    window.scrollTo(0, 0);
    if (history.state && history.state.dexView === 'detail') {
      history.back();
    }
    updateShelfFit();
  }

  var allPokemonList = []; // [{ id, name, display }] usado por los desplegables de sugerencias

  function populatePokeSuggestions(gens) {
    allPokemonList = [];
    var seen = {};
    gens.forEach(function(gen) {
      gen.list.forEach(function(p) {
        if (seen[p.name]) return;
        seen[p.name] = true;
        allPokemonList.push({ id: p.id, name: p.name, display: formatName(p.name) });
      });
    });
    allPokemonList.sort(function(a, b) { return a.id - b.id; });
  }

  function render(gens) {
    gensContainer.innerHTML = '';
    totalCount = 0;
    gens.forEach(function(gen) {
      totalCount += gen.list.length;
      gensContainer.appendChild(buildSection(gen));
    });
    buildBinderGrid(gens);
    populatePokeSuggestions(gens);
    gensContainer.querySelectorAll('.gen-section').forEach(function(section) {
      updateSectionCount(section);
    });
    updateOverallCount();
    currentGenId = null;
    searchQuery = '';
    searchInput.value = '';
    shelfViewEl.hidden = false;
    detailViewEl.hidden = true;
    applyFilters();
    loadingEl.style.display = 'none';
    errorEl.style.display = 'none';
    updateShelfFit();
    // Si la Pokédex tarda en cargar (primera carga o refresco) y el usuario ya
    // estaba en la pestaña TCG con la vista vacía, refresca el listado de
    // "Te faltan en la Pokédex" ahora que los datos ya están disponibles.
    if (!tcgViewEl.hidden && tcgSearchInput.value.trim() === '' && tcgCollectionBackEl.hidden) {
      renderTcgMissingDexSection();
    }
    var nameToId = {};
    gens.forEach(function(gen) { gen.list.forEach(function(p) { nameToId[p.name] = p.id; }); });
    ensurePokemonTypesLoaded(nameToId);
  }

  function buildBinderSkeleton() {
    var binder = document.createElement('div');
    binder.className = 'binder is-skeleton';
    var spine = document.createElement('span');
    spine.className = 'binder-spine';
    var cover = document.createElement('span');
    cover.className = 'binder-cover';
    var roman = document.createElement('span');
    roman.className = 'skel-bar skel-pulse';
    roman.style.cssText = 'width:34px;height:26px;border-radius:6px;';
    var region = document.createElement('span');
    region.className = 'skel-bar skel-pulse';
    region.style.cssText = 'width:68%;height:12px;';
    var count = document.createElement('span');
    count.className = 'skel-bar skel-pulse';
    count.style.cssText = 'width:40%;height:10px;';
    cover.appendChild(roman);
    cover.appendChild(region);
    cover.appendChild(count);
    binder.appendChild(spine);
    binder.appendChild(cover);
    return binder;
  }

  function showShelfSkeleton() {
    loadingEl.innerHTML = '';
    for (var i = 0; i < 3; i++) {
      var row = document.createElement('div');
      row.className = 'shelf-row';
      for (var j = 0; j < 3; j++) row.appendChild(buildBinderSkeleton());
      loadingEl.appendChild(row);
    }
  }

  function showLoading() {
    loadingEl.style.display = 'block';
    errorEl.style.display = 'none';
    gensContainer.innerHTML = '';
    binderGridEl.innerHTML = '';
    showShelfSkeleton();
  }

  function showError() {
    loadingEl.style.display = 'none';
    errorEl.style.display = 'block';
  }

  // La lista de Pokémon se renueva sola: si la copia guardada tiene más de 7 días se vuelve a
  // descargar en segundo plano y solo se redibuja si ha cambiado algo (p. ej. un Pokémon nuevo).
  var GENS_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
  function cacheAgeMs() {
    try {
      var parsed = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      return parsed && parsed.at ? Date.now() - parsed.at : Infinity;
    } catch (e) { return Infinity; }
  }
  function refreshGensInBackground(current) {
    if (cacheAgeMs() < GENS_MAX_AGE_MS) return;
    fetchAllGenerations().then(function(gens) {
      if (!gens || !gens.length) return;
      var changed = JSON.stringify(gens) !== JSON.stringify(current);
      saveCache(gens);
      if (changed) render(gens);
    }).catch(function() {});
  }
  function init(forceRefresh) {
    var cached = forceRefresh ? null : loadCache();
    if (cached) {
      render(cached);
      refreshGensInBackground(cached);
      return;
    }
    showLoading();
    fetchAllGenerations().then(function(gens) {
      saveCache(gens);
      render(gens);
    }).catch(function() {
      showError();
    });
  }

  retryBtn.addEventListener('click', function() { init(false); });

  var LONG_PRESS_MS = 280;
  var MOVE_CANCEL_PX = 10;
  var AUTOSCROLL_EDGE = 70;
  var AUTOSCROLL_MAX_SPEED = 16;

  var touchState = {
    timer: null,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    painting: false,
    paintTarget: false,
    visibleCards: [],
    cardIndexMap: null,
    originalOwned: [],
    anchorIndex: -1,
    rangeStart: -1,
    rangeEnd: -1,
    autoScrollSpeed: 0,
    autoScrollRAF: null
  };

  function vibrate(ms) {
    if (navigator.vibrate) {
      try { navigator.vibrate(ms); } catch (e) {}
    }
  }

  // Applies paintTarget to every card in [newStart, newEnd] and reverts anything
  // outside that range (but inside the previous range) back to its pre-drag state.
  function applyRange(newStart, newEnd) {
    var hadRange = touchState.rangeStart !== -1;
    var unionStart = hadRange ? Math.min(touchState.rangeStart, newStart) : newStart;
    var unionEnd = hadRange ? Math.max(touchState.rangeEnd, newEnd) : newEnd;
    var touchedSections = new Set();
    for (var i = unionStart; i <= unionEnd; i++) {
      var card = touchState.visibleCards[i];
      if (!card) continue;
      var inRange = i >= newStart && i <= newEnd;
      var target = inRange ? touchState.paintTarget : touchState.originalOwned[i];
      if (setCardOwned(card, target)) touchedSections.add(card.closest('.gen-section'));
    }
    touchedSections.forEach(updateSectionCount);
    touchState.rangeStart = newStart;
    touchState.rangeEnd = newEnd;
  }

  function updateRangeAtPoint(x, y) {
    var el = document.elementFromPoint(x, y);
    var card = el && el.closest ? el.closest('.poke-card') : null;
    if (!card || !touchState.cardIndexMap.has(card)) return;
    var currentIndex = touchState.cardIndexMap.get(card);
    applyRange(Math.min(touchState.anchorIndex, currentIndex), Math.max(touchState.anchorIndex, currentIndex));
    saveOwned();
    updateOverallCount();
  }

  function stopAutoScroll() {
    if (touchState.autoScrollRAF) {
      cancelAnimationFrame(touchState.autoScrollRAF);
      touchState.autoScrollRAF = null;
    }
  }

  function autoScrollStep() {
    if (!touchState.painting || touchState.autoScrollSpeed === 0) {
      stopAutoScroll();
      return;
    }
    window.scrollBy(0, touchState.autoScrollSpeed);
    updateRangeAtPoint(touchState.lastX, touchState.lastY);
    touchState.autoScrollRAF = requestAnimationFrame(autoScrollStep);
  }

  function handleAutoScroll(clientY) {
    var vh = window.innerHeight;
    var speed = 0;
    if (clientY < AUTOSCROLL_EDGE) {
      speed = -AUTOSCROLL_MAX_SPEED * ((AUTOSCROLL_EDGE - clientY) / AUTOSCROLL_EDGE);
    } else if (clientY > vh - AUTOSCROLL_EDGE) {
      speed = AUTOSCROLL_MAX_SPEED * ((clientY - (vh - AUTOSCROLL_EDGE)) / AUTOSCROLL_EDGE);
    }
    touchState.autoScrollSpeed = speed;
    if (speed !== 0 && !touchState.autoScrollRAF) {
      touchState.autoScrollRAF = requestAnimationFrame(autoScrollStep);
    }
  }

  gensContainer.addEventListener('touchstart', function(e) {
    clearTimeout(touchState.timer);
    touchState.painting = false;
    touchState.rangeStart = -1;
    touchState.rangeEnd = -1;
    if (e.touches.length > 1) return;
    var anchorCard = e.target.closest ? e.target.closest('.poke-card') : null;
    if (!anchorCard) return;
    var touch = e.touches[0];
    touchState.startX = touch.clientX;
    touchState.startY = touch.clientY;
    touchState.timer = setTimeout(function() {
      var cards = Array.prototype.slice.call(gensContainer.querySelectorAll('.poke-card'))
        .filter(function(c) { return c.offsetParent !== null; });
      var map = new Map();
      var orig = new Array(cards.length);
      cards.forEach(function(c, idx) {
        map.set(c, idx);
        orig[idx] = c.classList.contains('owned');
      });
      var anchorIndex = map.has(anchorCard) ? map.get(anchorCard) : -1;
      if (anchorIndex === -1) return;

      touchState.painting = true;
      touchState.visibleCards = cards;
      touchState.cardIndexMap = map;
      touchState.originalOwned = orig;
      touchState.anchorIndex = anchorIndex;
      touchState.paintTarget = !orig[anchorIndex];
      applyRange(anchorIndex, anchorIndex);
      saveOwned();
      updateOverallCount();
      vibrate(8);
    }, LONG_PRESS_MS);
  }, { passive: true });

  gensContainer.addEventListener('touchmove', function(e) {
    if (e.touches.length > 1) { clearTimeout(touchState.timer); return; }
    var touch = e.touches[0];
    touchState.lastX = touch.clientX;
    touchState.lastY = touch.clientY;
    if (!touchState.painting) {
      var dx = Math.abs(touch.clientX - touchState.startX);
      var dy = Math.abs(touch.clientY - touchState.startY);
      if (dx > MOVE_CANCEL_PX || dy > MOVE_CANCEL_PX) clearTimeout(touchState.timer);
      return;
    }
    e.preventDefault();
    handleAutoScroll(touch.clientY);
    updateRangeAtPoint(touch.clientX, touch.clientY);
  }, { passive: false });

  function endPaint(e) {
    clearTimeout(touchState.timer);
    stopAutoScroll();
    touchState.autoScrollSpeed = 0;
    if (touchState.painting) {
      e.preventDefault();
      touchState.painting = false;
      if (missingOnly) applyFilters();
    }
  }
  gensContainer.addEventListener('touchend', endPaint);
  gensContainer.addEventListener('touchcancel', endPaint);

  // ---------- Sugerencias mientras se escribe ----------
  function getPokemonMatches(query) {
    var q = query.trim().toLowerCase();
    if (!q) return [];
    var starts = [];
    var contains = [];
    for (var i = 0; i < allPokemonList.length; i++) {
      var p = allPokemonList[i];
      var name = p.display.toLowerCase();
      var idx = name.indexOf(q);
      if (idx === 0) starts.push(p);
      else if (idx > 0) contains.push(p);
      if (starts.length >= 8) break;
    }
    return starts.concat(contains).slice(0, 8);
  }

  function highlightMatch(display, query) {
    var idx = display.toLowerCase().indexOf(query.toLowerCase());
    if (idx === -1) return display;
    var before = display.slice(0, idx);
    var mid = display.slice(idx, idx + query.length);
    var after = display.slice(idx + query.length);
    function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
    return esc(before) + '<mark>' + esc(mid) + '</mark>' + esc(after);
  }

  function renderSuggestions(dropdownEl, query, onSelect) {
    var matches = getPokemonMatches(query);
    dropdownEl.innerHTML = '';
    if (matches.length === 0) { dropdownEl.hidden = true; return; }
    matches.forEach(function(p) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'suggestion-item';

      var num = document.createElement('span');
      num.className = 'suggestion-item-num';
      num.textContent = formatNum(p.id);

      var nameEl = document.createElement('span');
      nameEl.className = 'suggestion-item-name';
      nameEl.innerHTML = highlightMatch(p.display, query);

      btn.appendChild(num);
      btn.appendChild(nameEl);
      btn.addEventListener('mousedown', function(e) { e.preventDefault(); }); // evita que el blur cierre el desplegable antes del click
      btn.addEventListener('click', function() { if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur(); onSelect(p); dropdownEl.hidden = true; });

      dropdownEl.appendChild(btn);
    });
    dropdownEl.hidden = false;
  }

  function hideSuggestionsSoon(dropdownEl) {
    setTimeout(function() { dropdownEl.hidden = true; }, 150);
  }

  function runDexSearch() {
    searchQuery = searchInput.value.trim().toLowerCase();
    if (currentGenId === null) {
      if (searchQuery !== '' && !shelfViewEl.hidden) {
        enterSearchMode();
        return;
      }
      if (searchQuery === '' && shelfViewEl.hidden) {
        exitToShelf();
        return;
      }
    } else {
      // Dentro de una generación concreta: mientras haya texto de búsqueda, mostramos
      // también el resto de generaciones (si no, un Pokémon de otra generación nunca
      // aparecería). Al borrar la búsqueda, currentGenId no ha cambiado, así que
      // volvemos a dejar visible solo la generación en la que estábamos.
      gensContainer.querySelectorAll('.gen-section').forEach(function(section) {
        section.classList.toggle('is-inactive', searchQuery === '' && Number(section.dataset.gen) !== currentGenId);
      });
    }
    applyFilters();
  }

  searchInput.addEventListener('input', function() {
    runDexSearch();
    renderSuggestions(searchSuggestionsEl, searchInput.value, function(p) {
      searchInput.value = p.display;
      runDexSearch();
    });
  });
  searchInput.addEventListener('focus', function() {
    if (searchInput.value.trim() !== '') renderSuggestions(searchSuggestionsEl, searchInput.value, function(p) {
      searchInput.value = p.display;
      runDexSearch();
    });
  });
  searchInput.addEventListener('blur', function() { hideSuggestionsSoon(searchSuggestionsEl); });

  missingToggle.addEventListener('change', function() {
    missingOnly = missingToggle.checked;
    applyFilters();
  });

  backBtn.addEventListener('click', function() {
    exitToShelf();
  });

  tabHomeBtn.addEventListener('click', function() { switchMode('home', 'right'); });
  (function() {
    var tb = document.querySelector('.title-block');
    if (tb) {
      tb.setAttribute('role', 'button');
      tb.setAttribute('aria-label', 'Ir al inicio');
      tb.addEventListener('click', function() { goHomeScreen(); });
    }
  })();
  tabDexBtn.addEventListener('click', function() { switchMode('dex'); });
  tabTcgBtn.addEventListener('click', function() {
    switchMode('tcg');
    if (tcgSearchInput.value.trim() === '' && tcgCollectionBackEl.hidden) showTcgEmptyState();
  });

  populateTcgLangSelect();

  // Una búsqueda manual (escribir, elegir sugerencia, pulsar Enter) siempre
  // deja de estar filtrada a "solo lo que tengo" (eso solo aplica al entrar
  // desde una casilla de "Tus colecciones").
  function runTcgSearchManual() {
    tcgViewingOwnedOnly = false;
    runTcgSearch();
  }

  tcgSearchInput.addEventListener('input', function() {
    tcgViewingOwnedOnly = false;
    clearTimeout(tcgSearchTimer);
    tcgSearchTimer = setTimeout(runTcgSearch, 450);
    renderSuggestions(tcgSearchSuggestionsEl, tcgSearchInput.value, function(p) {
      tcgSearchInput.value = p.display;
      clearTimeout(tcgSearchTimer);
      runTcgSearchManual();
    });
  });
  tcgSearchInput.addEventListener('focus', function() {
    if (tcgSearchInput.value.trim() !== '') renderSuggestions(tcgSearchSuggestionsEl, tcgSearchInput.value, function(p) {
      tcgSearchInput.value = p.display;
      clearTimeout(tcgSearchTimer);
      runTcgSearchManual();
    });
  });
  tcgSearchInput.addEventListener('blur', function() { hideSuggestionsSoon(tcgSearchSuggestionsEl); });
  tcgSearchInput.addEventListener('keydown', function(e) {
    if (e.key === 'Enter') {
      clearTimeout(tcgSearchTimer);
      runTcgSearchManual();
      tcgSearchSuggestionsEl.hidden = true;
    }
  });
  tcgLangBtn.addEventListener('click', function() {
    if (tcgLangPopup.classList.contains('is-open')) { closeTcgLangPopup(); } else { openTcgLangPopup(); }
  });
  tcgLangBackdrop.addEventListener('click', closeTcgLangPopup);
  tcgLangClose.addEventListener('click', closeTcgLangPopup);
  document.addEventListener('keydown', function(e) {
    if (e.key !== 'Escape') return;
    if (aiPopupOpen()) return closeAiPopup();
    if (tcgLangPopup.classList.contains('is-open')) closeTcgLangPopup();
    if (tcgFiltersPopup.classList.contains('is-open')) closeTcgFiltersPopup();
    if (!backupPopup.hidden) closeBackupPopup();
    searchSuggestionsEl.hidden = true;
    tcgSearchSuggestionsEl.hidden = true;
  });

  document.addEventListener('contextmenu', function(e) {
    if (e.target.closest && (e.target.closest('.poke-card') || e.target.closest('.tcg-card'))) {
      e.preventDefault();
    }
  });

  // ---------- Tienda: seguimiento diario de precios de Cardmarket ----------
  // Fuentes (en orden): precio de Cardmarket que trae TCGdex -> ficha de Cardmarket vía proxy
  // -> IA (Groq) con búsqueda web (solo si hay clave en Ajustes y para las que sigan sin precio).
  var SHOP_PRICES_KEY = 'pokecheck_shop_prices_v1';
  var SHOP_FOLLOW_KEY = 'pokecheck_shop_follow_v1';
  var SHOP_LAST_REFRESH_KEY = 'pokecheck_shop_last_refresh_v1';
  var SHOP_TTL_MS = 24 * 60 * 60 * 1000;
  var SHOP_HISTORY_MAX = 90;
  var SHOP_GROQ_BATCH = 8;
  var SHOP_GROQ_MAX = 24;
  var SHOP_ICON_CART = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>';
  var SHOP_ICON_BELL = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>';
  var SHOP_ICON_X = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>';

  function shopLoad(key, fallback) {
    try { var v = JSON.parse(localStorage.getItem(key) || 'null'); return (v && typeof v === 'object') ? v : fallback; } catch (e) { return fallback; }
  }
  var shopPrices = shopLoad(SHOP_PRICES_KEY, {});
  var shopFollow = shopLoad(SHOP_FOLLOW_KEY, {});
  // Precio objetivo por carta/producto (id -> euros) y último precio por el que ya se avisó.
  var SHOP_TARGETS_KEY = 'pokecheck_shop_targets_v1';
  var SHOP_ALERTED_KEY = 'pokecheck_shop_alerted_v1';
  var shopTargets = shopLoad(SHOP_TARGETS_KEY, {});
  var shopAlerted = shopLoad(SHOP_ALERTED_KEY, {});
  // Precio al que ya "viste" cada alerta (para el badge de la pestaña Tienda).
  var SHOP_ALERT_SEEN_KEY = 'pokecheck_shop_alert_seen_v1';
  var shopAlertSeen = shopLoad(SHOP_ALERT_SEEN_KEY, {});
  var shopFilter = 'all';
  var shopSort = 'change';
  var SHOP_SORT_REV_KEY = 'pokecheck_shop_sort_rev_v1';
  // Invertido por criterio: { change:true, price:false, name:false }. Por defecto: cambio y precio de mayor a menor, nombre A-Z.
  var shopSortRev = shopLoad(SHOP_SORT_REV_KEY, {});
  var shopRefreshing = false;
  var shopProgress = { done: 0, total: 0 };

  var shopViewEl = document.getElementById('shop-view');
  var tradeViewEl = document.getElementById('trade-view');
  var tabTradeBtn = document.getElementById('tab-trade');
  var vgcViewEl = document.getElementById('vgc-view');
  var tabVgcBtn = document.getElementById('tab-vgc');
  var aiViewEl = document.getElementById('ai-view');
  var tabShopBtn = document.getElementById('tab-shop');
  var shopTotalEl = document.getElementById('shop-total');
  var shopSubEl = document.getElementById('shop-sub');
  var shopStatsEl = document.getElementById('shop-stats');
  var shopNoteEl = document.getElementById('shop-note');
  var shopMoversEl = document.getElementById('shop-movers');
  var shopChipsEl = document.getElementById('shop-chips');
  var shopSortEl = document.getElementById('shop-sort');
  var shopSortDirEl = document.getElementById('shop-sort-dir');
  var shopListEl = document.getElementById('shop-list');
  var shopListSubEl = document.getElementById('shop-list-sub');
  var shopTabBadgeEl = document.getElementById('shop-tab-badge');
  var shopRefreshBtn = document.getElementById('shop-refresh-btn');
  var shopRefreshLabel = document.getElementById('shop-refresh-label');

  function shopSave() {
    try {
      localStorage.setItem(SHOP_PRICES_KEY, JSON.stringify(shopPrices));
      localStorage.setItem(SHOP_FOLLOW_KEY, JSON.stringify(shopFollow));
      localStorage.setItem(SHOP_TARGETS_KEY, JSON.stringify(shopTargets));
      localStorage.setItem(SHOP_ALERTED_KEY, JSON.stringify(shopAlerted));
      localStorage.setItem(SHOP_ALERT_SEEN_KEY, JSON.stringify(shopAlertSeen));
    } catch (e) {}
    if (typeof pushSyncSoon === 'function') pushSyncSoon();
  }

  function shopEl(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  // ¿Pertenece esta carta seguida a la sección (de las de la pestaña TCG)? Por set (prefijo del
  // id) o por nombre de especie, según cómo esté definida la sección.
  function shopInSection(def, item) {
    if (def.mode === 'set') return item.id.indexOf(def.setId + '-') === 0;
    if (def.mode === 'artist') return (customSectionCardsById[def.id] || []).some(function(c) { return c.id === item.id; });
    var lower = (item.englishName + ' ' + item.name).toLowerCase();
    return (def.names || []).some(function(n) { return lower.indexOf(String(n).toLowerCase()) !== -1; });
  }

  // Une las cartas guardadas (siempre se siguen) con las añadidas desde las sugerencias.
  function tcgInferCardLang(meta, cardId) {
    if (meta && meta.lang) return meta.lang;
    var n = String(meta && (meta.name || meta.displayName) || '');
    if (/[ぁ-んァ-ン]/.test(n)) return 'ja';
    if (/[가-힣]/.test(n)) return 'ko';
    if (/[一-龯]/.test(n)) return 'zh-tw';
    // Legacy owned metadata only stored the slug. Japanese expansions keep
    // their own TCGdex ids (SV2a, SM, S, M, PMCG, etc.).
    var id = String(cardId || '');
    if (/^(SV\d+[A-Za-z]*|SM\d+[A-Za-z]*|S\d+[A-Za-z]*|M\d+[A-Za-z]*|PMCG)/i.test(id)) return 'ja';
    return 'en';
  }

  function shopTrackedItems() {
    var items = {};
    function add(id, m, saved) {
      if (!m) return;
      var isCustom = id.indexOf('custom-') === 0 || id.indexOf('sealed-') === 0;
      var base = m.image || '';
      if (id.indexOf('30th-') === 0) base = base.replace('/en/', '/es/');
      var img = tcgImageOverrides[id] || (tcgImageBlocked[id] ? '' : (isCustom ? base : (base ? tcgCardImageUrl(base, 'low') : '')));
      var name = m.name || m.displayName || id;
      var english = m.englishName || (isCustom && m.slug ? formatName(m.slug) : name);
      items[id] = {
        id: id, name: name, englishName: english, imageBase: isCustom ? null : base, image: img,
        localId: m.localId || m.number || '', setName: m.setName || (m.set && m.set.name) || '', lang: tcgInferCardLang(m, id),
        cmUrl: isCustom ? (m.cardmarketUrl || '') : '', saved: saved,
        anniv: id.indexOf('30th-') === 0,
        sealed: id.indexOf('sealed-') === 0
      };
    }
    tcgSaved.forEach(function(id) { add(id, tcgSavedMeta[id] || tcgOwnedMeta[id] || tcgCustom[id], true); });
    Object.keys(shopFollow).forEach(function(id) { if (!items[id]) add(id, shopFollow[id], false); });
    return Object.keys(items).map(function(k) { return items[k]; });
  }

  function shopRecord(id, price, src, url) {
    var rec = shopPrices[id] || { history: [] };
    rec.at = Date.now();
    if (url) rec.url = url;
    if (typeof price === 'number' && price > 0) {
      rec.src = src;
      var today = new Date().toISOString().slice(0, 10);
      var last = rec.history[rec.history.length - 1];
      if (last && last.d === today) last.p = price;
      else rec.history.push({ d: today, p: price });
      if (rec.history.length > SHOP_HISTORY_MAX) rec.history = rec.history.slice(-SHOP_HISTORY_MAX);
    }
    shopPrices[id] = rec;
  }

  function shopInfo(id) {
    var rec = shopPrices[id];
    var h = (rec && rec.history) || [];
    var cur = h.length ? h[h.length - 1].p : null;
    var prev = h.length > 1 ? h[h.length - 2].p : null;
    var diff = (cur != null && prev != null) ? cur - prev : null;
    var pct = (diff != null && prev > 0) ? diff / prev : null;
    return { price: cur, prev: prev, diff: diff, pct: pct, history: h, src: rec && rec.src, url: rec && rec.url, at: rec && rec.at };
  }

  function shopCardmarketUrl(item) {
    var info = shopInfo(item.id);
    var url = info.url || item.cmUrl;
    if (url) return item.anniv && url.indexOf('/Products/Singles/') !== -1 && url.indexOf('language=') === -1 ? url + (url.indexOf('?') === -1 ? '?' : '&') + 'language=4' : url;
    if (item.sealed) return 'https://www.cardmarket.com/es/Pokemon/Products/Search?searchString=' + encodeURIComponent(item.name);
    return cardmarketCardSearchUrl(item.englishName, tcgCardLocalNumber({ id: item.id, localId: item.localId }), null);
  }

  // Precio sin IA: primero TCGdex (incluye Cardmarket), si no, la ficha de Cardmarket vía proxy.
  function shopFetchFree(item, force) {
    if (item.id.indexOf('custom-') === 0 || item.sealed) {
      if (!item.cmUrl) return Promise.resolve(null);
      return fetchManualCardmarketPrice(item.cmUrl).then(function(p) {
        var v = pickCardmarketPrice(p);
        return v != null ? { price: v, src: 'Cardmarket', url: item.cmUrl } : null;
      });
    }
    if (force) delete tcgCardDetailCache['en:' + item.id];
    return fetchTcgCardDetail(item.id, item.lang || 'en').then(function(detail) {
      var v = pickTcgCardmarketPrice(detail);
      if (v != null) return { price: v, src: 'Cardmarket' };
      var num = tcgCardLocalNumber({ id: item.id, localId: item.localId });
      return ensureSetInfo(tcgCardSetId({ id: item.id })).then(function(info) {
        return fetchCardmarketFallback(item.englishName, num, info && info.tcgOnline);
      }).then(function(fb) {
        var p = fb && pickCardmarketPrice(fb.price);
        return p != null ? { price: p, src: 'Cardmarket web', url: fb.url } : (fb && fb.url ? { price: null, url: fb.url } : null);
      });
    }).catch(function() { return null; });
  }

  function shopGroqLookup(batch) {
    var lines = batch.map(function(it) {
      return '- key=' + it.id + ' | ' + it.englishName + (it.name !== it.englishName ? ' (' + it.name + ')' : '') +
        ' | lang: ' + (it.lang || 'en') + ' | set: ' + (it.anniv ? '30th Celebration / 30 Aniversario' : (it.setName || '?')) +
        ' | n\u00ba ' + (it.localId || '?') + (it.anniv ? ' | edici\u00f3n en castellano' : '');
    }).join('\n');
    var prompt = 'Busca en cardmarket.com el precio actual en euros de estas cartas del TCG de Pok\u00e9mon. ' +
      'Usa el "Price Trend" (Tendencia) de la ficha; si la carta indica edici\u00f3n en castellano, prioriza el precio de las ofertas en espa\u00f1ol (desde). ' +
      'Responde \u00daNICAMENTE con un array JSON sin texto adicional ni backticks, con esta forma: ' +
      '[{"key":"la key indicada","price":n\u00famero o null,"url":"url de la ficha de Cardmarket o cadena vac\u00eda"}].\n\nCartas:\n' + lines;
    return fetch('https://pokedex-avisos.danicrevi95.workers.dev/ai', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: GROQ_AI_MODEL,
        max_tokens: 2000,
        tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 6 }],
        messages: [{ role: 'user', content: prompt }]
      })
    }).then(function(res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }).then(function(data) {
      var text = (data.content || []).filter(function(b) { return b.type === 'text'; }).map(function(b) { return b.text; }).join('');
      var s = text.indexOf('['), e = text.lastIndexOf(']');
      if (s === -1 || e <= s) return [];
      try { var arr = JSON.parse(text.slice(s, e + 1)); return Array.isArray(arr) ? arr : []; } catch (err) { return []; }
    }).catch(function() { return []; });
  }

  function shopRefresh(force) {
    if (shopRefreshing) return;
    var now = Date.now();
    var items = shopTrackedItems();
    var pending = items.filter(function(it) {
      var rec = shopPrices[it.id];
      return force || !rec || (now - (rec.at || 0)) > SHOP_TTL_MS;
    });
    if (pending.length === 0) { renderShop(); return; }
    shopRefreshing = true;
    shopProgress = { done: 0, total: pending.length };
    renderShopHead();
    var missing = [];
    var skipped = [];
    var i = 0;
    function next() {
      if (i >= pending.length) return Promise.resolve();
      var item = pending[i++];
      return shopFetchFree(item, force).then(function(r) {
        if (r && typeof r.price === 'number') shopRecord(item.id, r.price, r.src, r.url);
        else { if (r && r.url) shopRecord(item.id, null, null, r.url); missing.push(item); }
      }).catch(function() { missing.push(item); }).then(function() {
        shopProgress.done++;
        renderShopHead();
        return next();
      });
    }
    var workers = [];
    for (var w = 0; w < 3; w++) workers.push(next());
    Promise.all(workers).then(function() {
      if (!aiWorkerEnabled || missing.length === 0) return;
      var todo = missing.slice(0, SHOP_GROQ_MAX);
      skipped = missing.slice(SHOP_GROQ_MAX).map(function(it) { return it.id; });
      var batches = [];
      for (var b = 0; b < todo.length; b += SHOP_GROQ_BATCH) batches.push(todo.slice(b, b + SHOP_GROQ_BATCH));
      shopRefreshLabel.textContent = 'IA\u2026';
      return batches.reduce(function(chain, batch) {
        return chain.then(function() {
          return shopGroqLookup(batch).then(function(results) {
            results.forEach(function(r) {
              if (!r || !r.key) return;
              var price = typeof r.price === 'number' ? r.price : parseFloat(String(r.price || '').replace(',', '.'));
              var url = (typeof r.url === 'string' && r.url.indexOf('cardmarket.com') !== -1) ? r.url : null;
              if (!isNaN(price)) shopRecord(r.key, price, 'IA', url);
            });
          });
        });
      }, Promise.resolve());
    }).then(function() {
      // Las que no le tocaron a la IA en esta tanda se reintentan la próxima vez que se abra.
      pending.forEach(function(it) { if (skipped.indexOf(it.id) === -1) shopRecord(it.id, null); });
      shopRefreshing = false;
      try { localStorage.setItem(SHOP_LAST_REFRESH_KEY, String(Date.now())); } catch (e) {}
      shopSave();
      renderShop();
      shopCheckNewAlerts();
    });
  }

  function shopFmtChange(info) {
    if (info.diff == null) return { text: info.price != null ? 'primer registro' : '', cls: 'shop-flat' };
    if (Math.abs(info.diff) < 0.005) return { text: '= 0,00 \u20ac \u00b7 0%', cls: 'shop-flat' };
    var up = info.diff > 0;
    var pct = (info.pct * 100).toFixed(1).replace('.', ',');
    return { text: (up ? '\u25b2 +' : '\u25bc ') + formatEuro(info.diff) + ' \u00b7 ' + (up ? '+' : '') + pct + '%', cls: up ? 'shop-up' : 'shop-down' };
  }

  function shopSparkline(history) {
    var pts = history.slice(-30);
    var vals = pts.map(function(p) { return p.p; });
    var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals), range = max - min || 1;
    var w = 140, h = 18, step = (w - 4) / (pts.length - 1);
    var coords = vals.map(function(v, i) { return (2 + i * step).toFixed(1) + ',' + (h - 2 - ((v - min) / range) * (h - 4)).toFixed(1); });
    var color = vals[vals.length - 1] >= vals[0] ? '#5fa876' : '#c15a5a';
    return '<svg class="shop-row-spark" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none"><polyline points="' + coords.join(' ') +
      '" fill="none" stroke="' + color + '" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  function renderShopHead() {
    var items = shopTrackedItems().filter(function(it) { return !it.sealed; });
    var total = 0, known = 0, ups = 0, downs = 0;
    items.forEach(function(it) {
      var info = shopInfo(it.id);
      if (info.price != null) { total += info.price; known++; }
      if (info.diff != null && info.diff > 0.004) ups++;
      if (info.diff != null && info.diff < -0.004) downs++;
    });
    shopTotalEl.textContent = formatEuro(total) || '0,00 \u20ac';
    var last = parseInt(localStorage.getItem(SHOP_LAST_REFRESH_KEY) || '0', 10);
    var sub = items.length ? (known + ' / ' + items.length + ' cartas con precio') : 'A\u00fan no sigues ninguna carta.';
    if (last) sub += ' \u00b7 actualizado ' + huchaRelativeTime(last);
    shopSubEl.textContent = sub;
    shopStatsEl.innerHTML = '';
    if (known) {
      shopStatsEl.appendChild(shopEl('span', 'shop-up', '\u25b2 ' + ups + ' suben'));
      shopStatsEl.appendChild(shopEl('span', 'shop-down', '\u25bc ' + downs + ' bajan'));
    }
    shopNoteEl.textContent = 'Precios de Cardmarket (tendencia, EUR). Se refrescan solos cada 24 h al abrir la app.' +
      (aiWorkerEnabled ? ' Las cartas sin precio se buscan con la IA.' : ' Activa el servicio de IA en Ajustes para buscar las cartas sin precio.');
    shopRefreshBtn.disabled = shopRefreshing;
    shopRefreshBtn.classList.toggle('is-busy', shopRefreshing);
    if (shopRefreshing) {
      if (shopRefreshLabel.textContent !== 'IA\u2026' || shopProgress.done < shopProgress.total) shopRefreshLabel.textContent = shopProgress.done + '/' + shopProgress.total;
    } else shopRefreshLabel.textContent = 'Actualizar';
    renderHome();
  }

  function renderShopMovers(items) {
    var withChange = items.map(function(it) { return { it: it, info: shopInfo(it.id) }; })
      .filter(function(x) { return x.info.pct != null && Math.abs(x.info.diff) >= 0.005; });
    shopMoversEl.innerHTML = '';
    if (!withChange.length) { shopMoversEl.hidden = true; return; }
    shopMoversEl.hidden = false;
    [['Suben m\u00e1s', function(x) { return x.info.pct > 0; }, -1, 'shop-up'], ['Bajan m\u00e1s', function(x) { return x.info.pct < 0; }, 1, 'shop-down']].forEach(function(cfg) {
      var col = shopEl('section', 'shop-mover-col');
      col.appendChild(shopEl('p', 'shop-mover-title', cfg[0]));
      var listEl = shopEl('div', 'shop-mover-list');
      var list = withChange.filter(cfg[1]).sort(function(a, b) { return (a.info.pct - b.info.pct) * cfg[2]; }).slice(0, 3);
      if (!list.length) listEl.appendChild(shopEl('div', 'shop-mover-empty', 'Sin cambios'));
      list.forEach(function(x) {
        var row = shopEl('a', 'shop-mover');
        row.href = shopCardmarketUrl(x.it);
        row.target = '_blank';
        row.rel = 'noopener';
        row.title = 'Abrir ' + x.it.name + ' en Cardmarket';
        row.setAttribute('aria-label', 'Abrir ' + x.it.name + ' en Cardmarket. Precio actual ' + formatEuro(x.info.price) + '.');

        var img = shopEl('img', 'shop-mover-img');
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        img.alt = '';
        if (x.it.image) img.src = x.it.image;
        row.appendChild(img);

        var main = shopEl('span', 'shop-mover-main');
        main.appendChild(shopEl('span', 'shop-mover-name', x.it.name));
        var valueRow = shopEl('span', 'shop-mover-value-row');
        valueRow.appendChild(shopEl('strong', 'shop-mover-price', formatEuro(x.info.price)));
        valueRow.appendChild(shopEl('span', 'shop-mover-pct ' + cfg[3], (x.info.pct > 0 ? '+' : '') + (x.info.pct * 100).toFixed(1).replace('.', ',') + '%'));
        main.appendChild(valueRow);

        var foot = shopEl('span', 'shop-mover-foot');
        foot.appendChild(shopEl('span', 'shop-mover-prev', 'Antes ' + formatEuro(x.info.prev)));
        var cmLabel = shopEl('span', 'shop-mover-link', 'Cardmarket');
        cmLabel.insertAdjacentHTML('afterbegin', SHOP_ICON_CART);
        foot.appendChild(cmLabel);
        main.appendChild(foot);
        if (x.info.history.length > 1) main.insertAdjacentHTML('beforeend', shopSparkline(x.info.history));
        row.appendChild(main);
        listEl.appendChild(row);
      });
      col.appendChild(listEl);
      shopMoversEl.appendChild(col);
    });
  }

  function buildShopRow(item) {
    var info = shopInfo(item.id);
    var row = shopEl('div', 'shop-row');
    row.setAttribute('data-testid', 'shop-row-' + item.id);
    var img = shopEl('img', 'shop-row-img');
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    img.alt = item.name;
    if (item.image) img.src = item.image;
    img.addEventListener('click', function() {
      if (item.imageBase) openTcgLightbox(tcgImageOverrides[item.id] || tcgCardImageUrl(item.imageBase, 'high'), item.name, { id: item.id, image: item.imageBase, localId: item.localId }, item.englishName, item.setName, item.anniv ? 'es' : 'en');
      else if (item.image) window.open(item.image, '_blank', 'noopener');
    });
    var main = shopEl('div', 'shop-row-main');
    var nameEl = shopEl('div', 'shop-row-name', item.name);
    if (info.src === 'IA') nameEl.appendChild(shopEl('span', 'shop-tag', 'IA'));
    main.appendChild(nameEl);
    var target = shopTargetOf(item.id);
    var meta = [item.sealed ? 'Sellado' : (item.anniv ? '30 Aniversario \u00b7 ES' : item.setName), item.localId ? '#' + item.localId : '', item.sealed ? '' : (item.saved ? 'Guardada' : 'Seguida'), ''].filter(Boolean).join(' \u00b7 ');
    if (target != null && info.price != null && info.price <= target) row.classList.add('shop-row-alert');
    var metaEl = shopEl('div', 'shop-row-meta', meta);
    if (target != null) metaEl.insertAdjacentHTML('beforeend', (meta ? ' \u00b7 ' : '') + ICO.bell + ' \u2264 ' + formatEuro(target));
    main.appendChild(metaEl);
    if (info.history.length > 1) main.insertAdjacentHTML('beforeend', shopSparkline(info.history));
    else main.appendChild(shopEl('div', 'shop-row-spark-empty', info.history.length ? 'Hist\u00f3rico desde ' + info.history[0].d.split('-').reverse().join('/') : ''));
    var priceBox = shopEl('div', 'shop-row-price');
    var priceEl = shopEl('div', 'shop-row-value', info.price != null ? formatEuro(info.price) : (shopRefreshing ? '\u2026' : 'Sin precio'));
    priceEl.setAttribute('data-testid', 'shop-row-price-' + item.id);
    priceBox.appendChild(priceEl);
    var ch = shopFmtChange(info);
    var chEl = shopEl('div', 'shop-row-change ' + ch.cls, ch.text);
    chEl.setAttribute('data-testid', 'shop-row-change-' + item.id);
    priceBox.appendChild(chEl);
    var actions = shopEl('div', 'shop-row-actions');
    var cm = shopEl('a', 'shop-icon-btn');
    cm.href = shopCardmarketUrl(item);
    cm.target = '_blank';
    cm.rel = 'noopener';
    cm.title = 'Ver en Cardmarket';
    cm.innerHTML = SHOP_ICON_CART;
    cm.setAttribute('data-testid', 'shop-row-cardmarket-' + item.id);
    actions.appendChild(cm);
    var bell = shopEl('button', 'shop-icon-btn' + (target != null ? ' is-on' : ''));
    bell.type = 'button';
    bell.title = 'Alerta de precio';
    bell.innerHTML = SHOP_ICON_BELL;
    bell.setAttribute('data-testid', 'shop-row-alert-' + item.id);
    bell.addEventListener('click', function() { shopEditTarget(item); });
    actions.appendChild(bell);
    if (!item.saved) {
      var rm = shopEl('button', 'shop-icon-btn');
      rm.type = 'button';
      rm.title = 'Dejar de seguir';
      rm.innerHTML = SHOP_ICON_X;
      rm.setAttribute('data-testid', 'shop-row-unfollow-' + item.id);
      rm.addEventListener('click', function() {
        var prevFollow = shopFollow[item.id], prevTarget = shopTargets[item.id], prevAlerted = shopAlerted[item.id];
        delete shopFollow[item.id]; delete shopTargets[item.id]; delete shopAlerted[item.id]; shopSave(); renderShop();
        showUndoToast('Dejas de seguir ' + item.name + '.', function() {
          if (prevFollow !== undefined) shopFollow[item.id] = prevFollow;
          if (prevTarget !== undefined) shopTargets[item.id] = prevTarget;
          if (prevAlerted !== undefined) shopAlerted[item.id] = prevAlerted;
          shopSave(); renderShop();
        });
      });
      actions.appendChild(rm);
    }
    row.appendChild(img);
    row.appendChild(main);
    row.appendChild(priceBox);
    row.appendChild(actions);
    if (row.classList.contains('shop-row-alert')) {
      row.addEventListener('click', function(e) {
        if (e.target.closest && e.target.closest('a,button')) return;
        shopMarkAlertSeen(item.id, info.price);
        renderShopAlerts(shopTrackedItems());
      });
    }
    return row;
  }

  function renderShop() {
    if (!shopViewEl) return;
    renderShopHead();
    var items = shopTrackedItems();
    renderShopMovers(items);
    renderShopAlerts(items);
    shopListSubEl.textContent = items.length + (items.length === 1 ? ' carta seguida' : ' cartas seguidas');
    var counts = { all: items.length, saved: 0, sealed: 0, alert: 0 };
    var chips = [['all', 'Todas'], ['saved', 'Guardadas']];
    items.forEach(function(it) { if (it.saved) counts.saved++; if (it.sealed) counts.sealed++; if (shopTargetOf(it.id) != null) counts.alert++; });
    if (counts.sealed) chips.push(['sealed', 'Sellados']);
    if (counts.alert) chips.push(['alert', 'Con alerta']);
    customSections.forEach(function(def) {
      chips.push([def.id, def.label]);
      counts[def.id] = items.filter(function(it) { return shopInSection(def, it); }).length;
    });
    if (shopFilter !== 'all' && shopFilter !== 'saved' && !(shopFilter === 'sealed' && counts.sealed) && !(shopFilter === 'alert' && counts.alert) && !customSections.some(function(d) { return d.id === shopFilter; })) shopFilter = 'all';
    var activeDef = customSections.filter(function(d) { return d.id === shopFilter; })[0];
    shopChipsEl.innerHTML = '';
    chips.forEach(function(c) {
      var chip = shopEl('button', 'shop-chip' + (shopFilter === c[0] ? ' is-active' : ''), c[1] + ' ' + counts[c[0]]);
      chip.type = 'button';
      chip.setAttribute('data-testid', 'shop-filter-' + c[0]);
      chip.addEventListener('click', function() { shopFilter = c[0]; renderShop(); });
      shopChipsEl.appendChild(chip);
    });
    var list = items.filter(function(it) { return shopFilter === 'all' || (shopFilter === 'saved' ? it.saved : shopFilter === 'sealed' ? it.sealed : shopFilter === 'alert' ? shopTargetOf(it.id) != null : shopInSection(activeDef, it)); });
    list.sort(function(a, b) {
      var ia = shopInfo(a.id), ib = shopInfo(b.id), r;
      if (shopSort === 'name') r = a.name.localeCompare(b.name);
      else if (shopSort === 'price') r = (ib.price || 0) - (ia.price || 0);
      else r = Math.abs(ib.pct || 0) - Math.abs(ia.pct || 0) || (ib.price || 0) - (ia.price || 0);
      return shopSortRev[shopSort] ? -r : r;
    });
    if (shopSortDirEl) {
      var rev = !!shopSortRev[shopSort];
      var desc = shopSort === 'name' ? rev : !rev;
      shopSortDirEl.textContent = desc ? '\u2193' : '\u2191';
      shopSortDirEl.title = shopSort === 'name' ? (rev ? 'Z \u2192 A' : 'A \u2192 Z') : (rev ? 'De menor a mayor' : 'De mayor a menor');
      shopSortDirEl.setAttribute('aria-label', shopSortDirEl.title + '. Toca para invertir el orden');
    }
    shopListEl.innerHTML = '';
    if (!list.length) {
      var empty = shopEl('p', 'shop-empty', items.length ? 'No hay cartas en este filtro.' : 'Aún no sigues ninguna carta. En TCG, pulsa el icono de marcador de una carta para añadirla aquí.');
      empty.setAttribute('data-testid', 'shop-empty');
      shopListEl.appendChild(empty);
      return;
    }
    list.forEach(function(it) { shopListEl.appendChild(buildShopRow(it)); });
  }

  var shopAlertsEl = document.getElementById('shop-alerts');

  function shopTargetOf(id) {
    var t = shopTargets[id];
    return (typeof t === 'number' && t > 0) ? t : null;
  }
  // Cartas que están ahora mismo en o por debajo del precio objetivo.
  function shopAlertItems(items) {
    return (items || shopTrackedItems()).filter(function(it) {
      var t = shopTargetOf(it.id), pr = shopInfo(it.id).price;
      return t != null && pr != null && pr <= t;
    });
  }
  // Badge: solo las que el usuario aún no ha "visto" a este precio (o bajan más).
  function shopUnseenAlertItems(items) {
    return shopAlertItems(items).filter(function(it) {
      var pr = shopInfo(it.id).price;
      var seen = shopAlertSeen[it.id];
      return seen == null || (typeof pr === 'number' && pr < seen - 0.004);
    });
  }
  function shopMarkAlertSeen(id, price) {
    if (!id) return;
    var pr = typeof price === 'number' ? price : (shopInfo(id).price);
    if (typeof pr === 'number') shopAlertSeen[id] = pr;
    else shopAlertSeen[id] = shopAlertSeen[id] || 0;
    shopSave();
  }
  function shopScrollToItem(id) {
    if (!id || !shopListEl) return;
    var row = shopListEl.querySelector('[data-testid="shop-row-' + id + '"]');
    if (!row) {
      // Si el filtro actual la oculta, mostrar todas y re-render
      if (shopFilter !== 'all') {
        shopFilter = 'all';
        renderShop();
        row = shopListEl.querySelector('[data-testid="shop-row-' + id + '"]');
      }
    }
    if (!row) return;
    row.scrollIntoView({ behavior: 'smooth', block: 'center' });
    row.classList.add('shop-row-flash');
    setTimeout(function() { row.classList.remove('shop-row-flash'); }, 1600);
  }
  function renderShopAlerts(items) {
    var allItems = items || shopTrackedItems();
    var hits = shopAlertItems(allItems);
    var unseen = shopUnseenAlertItems(allItems);
    if (shopTabBadgeEl) {
      shopTabBadgeEl.hidden = !unseen.length;
      shopTabBadgeEl.textContent = String(unseen.length);
    }
    if (!shopAlertsEl) return;
    shopAlertsEl.innerHTML = '';
    shopAlertsEl.hidden = !hits.length;
    if (!hits.length) return;
    var nUnseen = unseen.length;
    var titleTxt = hits.length === 1
      ? '1 en tu precio'
      : hits.length + ' en tu precio';
    if (nUnseen && nUnseen < hits.length) titleTxt += ' · ' + nUnseen + ' sin ver';
    var alertsTitle = shopEl('p', 'shop-alerts-title', ' ' + titleTxt);
    alertsTitle.insertAdjacentHTML('afterbegin', ICO.bell);
    shopAlertsEl.appendChild(alertsTitle);
    hits.forEach(function(it) {
      var pr = shopInfo(it.id).price;
      var isUnseen = unseen.some(function(u) { return u.id === it.id; });
      var row = shopEl('button', 'shop-alert-row' + (isUnseen ? ' is-unseen' : ''));
      row.type = 'button';
      row.setAttribute('data-shop-alert-id', it.id);
      row.appendChild(shopEl('span', null, it.name));
      row.appendChild(shopEl('b', null, formatEuro(pr) + ' (\u2264 ' + formatEuro(shopTargetOf(it.id)) + ')'));
      row.addEventListener('click', function() {
        shopMarkAlertSeen(it.id, pr);
        // Si solo quedan vistas, el badge se limpia
        renderShopAlerts(shopTrackedItems());
        shopScrollToItem(it.id);
      });
      shopAlertsEl.appendChild(row);
    });
    // Atajo: mantener pulsado el título marca todas como vistas
    alertsTitle.style.cursor = 'pointer';
    alertsTitle.title = 'Toca para marcar todas como vistas';
    alertsTitle.addEventListener('click', function() {
      hits.forEach(function(it) { shopMarkAlertSeen(it.id, shopInfo(it.id).price); });
      renderShopAlerts(shopTrackedItems());
    });
  }
  // Avisa solo de lo nuevo: una carta ya avisada no vuelve a avisar salvo que baje aún más o
  // suba por encima del objetivo y vuelva a bajar.
  function shopCheckNewAlerts() {
    var items = shopTrackedItems(), fresh = [];
    items.forEach(function(it) {
      var t = shopTargetOf(it.id), pr = shopInfo(it.id).price;
      if (t != null && pr != null && pr <= t) {
        if (shopAlerted[it.id] == null || pr < shopAlerted[it.id]) { shopAlerted[it.id] = pr; fresh.push({ name: it.name, price: pr, target: t }); }
      } else {
        if (shopAlerted[it.id] != null) delete shopAlerted[it.id];
        if (shopAlertSeen[it.id] != null) delete shopAlertSeen[it.id];
      }
    });
    if (fresh.length) {
      shopSave();
      if (typeof priceAlertsEnabled !== 'undefined' && priceAlertsEnabled && 'Notification' in window && Notification.permission === 'granted') {
        var title = fresh.length === 1 ? fresh[0].name + ' ha llegado a tu precio' : fresh.length + ' cartas han llegado a tu precio';
        var body = fresh.slice(0, 5).map(function(f) { return f.name + ' ' + formatEuro(f.price); }).join(', ') + (fresh.length > 5 ? '\u2026' : '');
        try { new Notification(title, { body: body }); } catch (e) {}
      }
    }
    renderShopAlerts(items);
    renderHome();
  }
  function shopEditTarget(item) {
    var cur = shopTargetOf(item.id);
    var price = shopInfo(item.id).price;
    var msg = 'Avisarme cuando "' + item.name + '" baje de (€)' + (price != null ? '. Ahora: ' + formatEuro(price) : '') + '. Déjalo vacío para quitar la alerta.';
    var ans = window.prompt(msg, cur != null ? String(cur).replace('.', ',') : '');
    if (ans === null) return;
    var v = parseFloat(String(ans).replace(',', '.'));
    if (!ans.trim() || isNaN(v) || v <= 0) { delete shopTargets[item.id]; delete shopAlerted[item.id]; }
    else shopTargets[item.id] = v;
    shopSave();
    shopCheckNewAlerts();
    renderShop();
  }

  // ----- Productos sellados -----
  var shopSealedToggle = document.getElementById('shop-sealed-toggle');
  var shopSealedForm = document.getElementById('shop-sealed-form');
  var shopSealedStatus = document.getElementById('shop-sealed-status');
  function shopSealedCount() { return Object.keys(shopFollow).filter(function(id) { return id.indexOf('sealed-') === 0; }).length; }
  function updateShopSealedBadge() { document.getElementById('shop-sealed-badge').textContent = String(shopSealedCount()); }
  function shopSealedMsg(text, isError) {
    shopSealedStatus.hidden = !text;
    shopSealedStatus.textContent = text || '';
    shopSealedStatus.classList.toggle('is-error', !!isError);
  }
  shopSealedToggle.addEventListener('click', function() {
    var open = shopSealedForm.hidden;
    shopSealedForm.hidden = !open;
    shopSealedToggle.setAttribute('aria-expanded', String(open));
  });

  document.getElementById('shop-sealed-add').addEventListener('click', function() {
    var name = document.getElementById('shop-sealed-name').value.trim();
    var url = document.getElementById('shop-sealed-url').value.trim();
    var img = document.getElementById('shop-sealed-img').value.trim();
    var target = parseFloat(document.getElementById('shop-sealed-target').value.replace(',', '.'));
    if (!name) { shopSealedMsg('Ponle un nombre al producto.', true); return; }
    if (url && url.indexOf('cardmarket.com') === -1) { shopSealedMsg('El enlace tiene que ser de cardmarket.com (es de donde se lee el precio).', true); return; }
    var id = 'sealed-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
    shopFollow[id] = { name: name, englishName: name, image: img, setName: 'Producto sellado', cardmarketUrl: url, sealed: true };
    if (!isNaN(target) && target > 0) shopTargets[id] = target;
    shopSave();
    ['shop-sealed-name', 'shop-sealed-url', 'shop-sealed-img', 'shop-sealed-target'].forEach(function(f) { document.getElementById(f).value = ''; });
    shopSealedMsg('Añadido. Lo verás arriba, en el filtro «Sellados».', false);
    shopFilter = 'sealed';
    updateShopSealedBadge();
    renderShop();
    shopRefresh(false);
  });

  // ----- Calendario de lanzamientos -----
  // Lista de partida (webs de coleccionismo, oct 2026; fechas de EE. UU./Japón según el caso, en
  // España pueden variar), más las que añadas tú, más lo que la IA encuentre al pulsar
  // "Actualizar con IA" (sustituye a la lista de partida). Solo se muestran las futuras.
  var SHOP_RELEASES_USER_KEY = 'pokecheck_releases_user_v1';
  var SHOP_RELEASES_AUTO_KEY = 'pokecheck_releases_auto_v1';
  var SHOP_RELEASES_SEED = [
    { d: '2026-10-23', n: "Deck Crafter's Collection", k: 'Producto' },
    { d: '2026-10-30', n: '30th Celebration Battle Decks (Espeon ex y Umbreon ex)', k: 'Producto' },
    { d: '2026-11-06', n: '30th Celebration Premium: Ultra-Premium Day & Night, Ditto, Mew y Mewtwo', k: 'Producto' },
    { d: '2026-11-06', n: 'Mega Evolution: Delta Reign (prelanzamiento 24 oct \u2013 1 nov)', k: 'Expansión' },
    { d: '2026-11-27', n: 'ME7 Aura Seeker (Japón)', k: 'Expansión' }
  ];
  var shopReleasesUser = [];
  try { shopReleasesUser = JSON.parse(localStorage.getItem(SHOP_RELEASES_USER_KEY) || '[]') || []; } catch (e) { shopReleasesUser = []; }
  var shopReleasesAuto = null;
  try { shopReleasesAuto = JSON.parse(localStorage.getItem(SHOP_RELEASES_AUTO_KEY) || 'null'); } catch (e) { shopReleasesAuto = null; }
  var shopReleasesListEl = document.getElementById('shop-releases-list');
  var shopReleasesStatusEl = document.getElementById('shop-releases-status');

  function saveShopReleasesUser() { try { localStorage.setItem(SHOP_RELEASES_USER_KEY, JSON.stringify(shopReleasesUser)); } catch (e) {} }
  function shopReleasesMsg(text, isError) {
    shopReleasesStatusEl.hidden = !text;
    shopReleasesStatusEl.textContent = text || '';
    shopReleasesStatusEl.classList.toggle('is-error', !!isError);
  }
  function shopDaysUntil(d) {
    var t = new Date(); t.setHours(0, 0, 0, 0);
    var x = new Date(d + 'T00:00:00');
    return Math.round((x - t) / 86400000);
  }
  function shopReleasesAll() {
    var base = (shopReleasesAuto && Array.isArray(shopReleasesAuto.items) && shopReleasesAuto.items.length) ? shopReleasesAuto.items : SHOP_RELEASES_SEED;
    return base.map(function(r) { return { d: r.d, n: r.n, k: r.k, user: false }; })
      .concat(shopReleasesUser.map(function(r, i) { return { d: r.d, n: r.n, k: 'Mi recordatorio', user: true, idx: i }; }))
      .filter(function(r) { return /^\d{4}-\d{2}-\d{2}$/.test(r.d) && shopDaysUntil(r.d) >= 0; })
      .sort(function(a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; });
  }
  function renderShopReleases() {
    var all = shopReleasesAll();
    document.getElementById('shop-releases-badge').textContent = String(all.length);
    shopReleasesListEl.innerHTML = '';
    if (!all.length) shopReleasesListEl.appendChild(shopEl('p', 'tcg-missing-dex-empty', 'No hay lanzamientos próximos. Añade uno o pulsa «Actualizar con IA».'));
    all.forEach(function(r) {
      var days = shopDaysUntil(r.d);
      var dt = new Date(r.d + 'T00:00:00');
      var row = shopEl('div', 'shop-release');
      var dateEl = shopEl('div', 'shop-release-date');
      dateEl.appendChild(shopEl('b', null, String(dt.getDate())));
      dateEl.appendChild(document.createTextNode(dt.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')));
      var main = shopEl('div', 'shop-release-main');
      main.appendChild(shopEl('div', 'shop-release-name', r.n));
      var preCount = releasePreorderCount(r);
      main.appendChild(shopEl('div', 'shop-release-meta', [r.k, days === 0 ? 'hoy' : days === 1 ? 'mañana' : 'faltan ' + days + ' días', preCount ? 'preventa en ' + preCount + (preCount === 1 ? ' tienda' : ' tiendas') : ''].filter(Boolean).join(' \u00b7 ')));
      row.appendChild(dateEl);
      row.appendChild(main);
      row.classList.add('is-clickable');
      row.setAttribute('role', 'button');
      row.setAttribute('tabindex', '0');
      row.setAttribute('aria-label', 'Ver dónde reservar: ' + r.n);
      row.addEventListener('click', function() { openReleasePopup(r); });
      row.addEventListener('keydown', function(e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openReleasePopup(r); }
      });
      var go = shopEl('span', 'shop-release-go');
      go.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>';
      row.appendChild(go);
      if (r.user) {
        var rm = shopEl('button', 'shop-icon-btn');
        rm.type = 'button'; rm.title = 'Quitar'; rm.innerHTML = SHOP_ICON_X;
        rm.addEventListener('click', function(e) { e.stopPropagation(); shopReleasesUser.splice(r.idx, 1); saveShopReleasesUser(); renderShopReleases(); });
        row.appendChild(rm);
      }
      shopReleasesListEl.appendChild(row);
    });
    document.getElementById('shop-releases-note').textContent = (shopReleasesAuto && shopReleasesAuto.items && shopReleasesAuto.items.length)
      ? 'Actualizado con IA ' + huchaRelativeTime(shopReleasesAuto.ts) + '. Revisa siempre la fecha en la tienda donde compres.'
      : 'Lista de partida de webs de coleccionismo (oct 2026); las fechas pueden cambiar según el país. Pulsa «Actualizar con IA» para ponerla al día.';
    if (typeof pushSyncSoon === 'function') pushSyncSoon();
  }
  // <release-popup>
  // Popup de un lanzamiento: enlaces de búsqueda en comparadores y tiendas para encontrar dónde
  // reservarlo y comparar precios. La app no lee precios de esas webs (no lo permiten desde el
  // navegador): cada enlace abre la búsqueda en la propia tienda con el texto editable de arriba.
  var releasePopupEl = document.getElementById('release-popup');
  var releaseQueryEl = document.getElementById('release-query');
  var releaseLinksEl = document.getElementById('release-links');
  var releaseCurrent = null;

  // Nombre corto y buscable: sin paréntesis ni signos y con un máximo de 6 palabras.
  function releaseSearchText(name) {
    var t = String(name || '').replace(/\s*\([^)]*\)/g, ' ').replace(/[:,&]/g, ' ').replace(/\s+/g, ' ').trim();
    return t.split(' ').slice(0, 6).join(' ');
  }

  // ---- Preventas activas (buscadas con la IA) y tiendas propias ----
  var SHOP_PREORDERS_KEY = 'pokecheck_preorders_v1';
  var SHOP_STORES_CUSTOM_KEY = 'pokecheck_stores_custom_v1';
  var shopPreorders = {};
  try { shopPreorders = JSON.parse(localStorage.getItem(SHOP_PREORDERS_KEY) || '{}') || {}; } catch (e) { shopPreorders = {}; }
  var shopStoresCustom = [];
  function shopStoreValid(s) {
    return s && typeof s.name === 'string' && s.name && typeof s.url === 'string' && /^https?:\/\//i.test(s.url);
  }
  try { shopStoresCustom = (JSON.parse(localStorage.getItem(SHOP_STORES_CUSTOM_KEY) || '[]') || []).filter(shopStoreValid); } catch (e) { shopStoresCustom = []; }
  function saveShopStoresCustom() { try { localStorage.setItem(SHOP_STORES_CUSTOM_KEY, JSON.stringify(shopStoresCustom)); } catch (e) {} }
  function saveShopPreorders() { try { localStorage.setItem(SHOP_PREORDERS_KEY, JSON.stringify(shopPreorders)); } catch (e) {} }
  function releaseKey(r) { return r.d + '|' + r.n; }
  function releasePreorderCount(r) {
    var p = shopPreorders[releaseKey(r)];
    return (p && Array.isArray(p.items)) ? p.items.length : 0;
  }
  var RELEASE_STORES = [
    { group: 'Comparadores de precios', name: 'Google Shopping', url: function(q) { return 'https://www.google.com/search?tbm=shop&q=' + encodeURIComponent(q); } },
    { group: 'Comparadores de precios', name: 'idealo', url: function(q) { return 'https://www.idealo.es/resultados.html?q=' + encodeURIComponent(q); } },
    { group: 'Tiendas', name: 'Cardmarket (de más barato a más caro)', short: true, url: function(q) { return 'https://www.cardmarket.com/en/Pokemon/Products/Search?searchMode=v2&idCategory=0&idExpansion=0&searchString=' + encodeURIComponent(q) + '&idRarity=0&sortBy=price_asc'; } },
    { group: 'Tiendas', name: 'Amazon.es', url: function(q) { return 'https://www.amazon.es/s?k=' + encodeURIComponent(q); } },
    { group: 'Tiendas', name: 'eBay.es', url: function(q) { return 'https://www.ebay.es/sch/i.html?_nkw=' + encodeURIComponent(q); } },
    { group: 'Tiendas', name: 'PcComponentes', url: function(q) { return 'https://www.pccomponentes.com/buscar/?query=' + encodeURIComponent(q); } },
    { group: 'Tiendas', name: 'Fnac', url: function(q) { return 'https://www.fnac.es/SearchResult/ResultList.aspx?Search=' + encodeURIComponent(q); } },
    { group: 'Tiendas', name: 'El Corte Inglés', url: function(q) { return 'https://www.elcorteingles.es/search-nwx/1/?s=' + encodeURIComponent(q); } }
  ];
  function releaseStoreLinks(text) {
    var base = String(text || '').trim();
    var full = /pok[eé]mon/i.test(base) ? base : ('Pokémon TCG ' + base).trim();
    var links = RELEASE_STORES.map(function(st) {
      return { group: st.group, name: st.name, href: st.url(st.short ? base : full) };
    });
    shopStoresCustom.forEach(function(st) {
      var href = st.url.indexOf('{q}') !== -1 ? st.url.split('{q}').join(encodeURIComponent(full)) : st.url;
      links.push({ group: 'Mis tiendas', name: st.name, href: href });
    });
    return links;
  }
  function renderReleaseLinks() {
    releaseLinksEl.innerHTML = '';
    var text = releaseQueryEl.value.trim();
    if (!text) {
      releaseLinksEl.appendChild(shopEl('p', 'stats-empty', 'Escribe qué quieres buscar.'));
      return;
    }
    var lastGroup = null;
    releaseStoreLinks(text).forEach(function(l) {
      if (l.group !== lastGroup) { releaseLinksEl.appendChild(shopEl('div', 'release-group', l.group)); lastGroup = l.group; }
      var a = shopEl('a', 'cardmarket-row');
      a.href = l.href;
      a.target = '_blank';
      a.rel = 'noopener';
      a.appendChild(shopEl('span', 'cardmarket-row-name', l.name));
      var icon = shopEl('span', 'cardmarket-row-icon');
      icon.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M8 7h9v9"/></svg>';
      a.appendChild(icon);
      releaseLinksEl.appendChild(a);
    });
  }
  function openReleasePopup(r) {
    releaseCurrent = r;
    var days = shopDaysUntil(r.d);
    var dt = new Date(r.d + 'T00:00:00');
    document.getElementById('release-popup-title').textContent = r.n;
    document.getElementById('release-popup-sub').textContent =
      dt.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) + ' \u00b7 ' +
      (days === 0 ? 'hoy' : days === 1 ? 'mañana' : 'faltan ' + days + ' días');
    document.getElementById('release-popup-jp').hidden = !/jap[oó]n|japan/i.test(r.n);
    releaseQueryEl.value = releaseSearchText(r.n);
    renderReleaseLinks();
    releasePreorderMsg('', false);
    renderReleasePreorders();
    releasePopupEl.hidden = false;
    requestAnimationFrame(function() { releasePopupEl.classList.add('is-open'); });
  }
  function closeReleasePopup() {
    releasePopupEl.classList.remove('is-open');
    setTimeout(function() { releasePopupEl.hidden = true; }, 250);
  }

  var releasePreordersEl = document.getElementById('release-preorders');
  var releasePreorderStatusEl = document.getElementById('release-preorder-status');
  var releasePreorderBtn = document.getElementById('release-preorder-btn');
  function releasePreorderMsg(text, isError) {
    releasePreorderStatusEl.hidden = !text;
    releasePreorderStatusEl.textContent = text || '';
    releasePreorderStatusEl.classList.toggle('is-error', !!isError);
  }
  function renderReleasePreorders() {
    releasePreordersEl.innerHTML = '';
    var r = releaseCurrent;
    var p = r ? shopPreorders[releaseKey(r)] : null;
    if (!p) { releasePreorderBtn.textContent = 'Buscar preventas con IA'; return; }
    releasePreorderBtn.textContent = 'Volver a buscar';
    if (!p.items.length) {
      releasePreordersEl.appendChild(shopEl('p', 'stats-empty', 'No encontré preventas activas ' + huchaRelativeTime(p.ts) + '. Puede que aún no hayan abierto reservas.'));
      return;
    }
    p.items.forEach(function(it) {
      var a = shopEl('a', 'cardmarket-row');
      a.href = it.u; a.target = '_blank'; a.rel = 'noopener noreferrer';
      var name = shopEl('span', 'cardmarket-row-name');
      name.appendChild(shopEl('span', 'preorder-badge', it.s));
      var sub = [it.p, it.e].filter(Boolean).join(' \u00b7 ');
      if (sub) name.appendChild(shopEl('span', 'preorder-sub', sub));
      a.appendChild(name);
      var icon = shopEl('span', 'cardmarket-row-icon');
      icon.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M8 7h9v9"/></svg>';
      a.appendChild(icon);
      releasePreordersEl.appendChild(a);
    });
    releasePreordersEl.appendChild(shopEl('p', 'backup-desc', 'Buscado con IA ' + huchaRelativeTime(p.ts) + '. Las reservas cambian rápido: confirma precio y disponibilidad en la tienda.'));
  }
  function searchReleasePreorders() {
    var r = releaseCurrent;
    if (!r) return;
    if (!aiWorkerEnabled) { releasePreorderMsg('El servicio de IA no está activado. Revisa Ajustes.', true); return; }
    releasePreorderBtn.disabled = true;
    releasePreorderMsg('Buscando preventas\u2026', false);
    var today = new Date().toISOString().slice(0, 10);
    var what = releaseQueryEl.value.trim() || releaseSearchText(r.n);
    var prompt = 'Hoy es ' + today + '. Busca en la web tiendas que tengan AHORA una preventa o reserva activa de este producto del TCG de Pok\u00e9mon: "' + r.n + '" (b\u00fasqueda sugerida: "' + what + '", fecha de lanzamiento ' + r.d + '). ' +
      'Prioriza tiendas que env\u00eden a Espa\u00f1a (espa\u00f1olas, europeas y marketplaces), e incluye tambi\u00e9n tiendas peque\u00f1as o especializadas aunque no sean las m\u00e1s conocidas. ' +
      'Incluye solo tiendas cuya p\u00e1gina del producto hayas visto con reserva o preventa disponible; no inventes tiendas, enlaces ni precios (si no consta el precio o la entrega, pon cadena vac\u00eda). ' +
      'Responde \u00daNICAMENTE con un array JSON sin texto adicional ni backticks, m\u00e1ximo 10 elementos: [{"s":"nombre de la tienda","u":"URL https directa a la p\u00e1gina del producto","p":"precio con moneda","e":"fecha de entrega o env\u00edo"}]. Si no encuentras ninguna, responde [].';
    var key = releaseKey(r);
    fetch('https://pokedex-avisos.danicrevi95.workers.dev/ai', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: GROQ_AI_MODEL, max_tokens: 3000, thinking: { type: 'disabled' },
        tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 6 }],
        messages: [{ role: 'user', content: prompt }]
      })
    }).then(function(res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }).then(function(data) {
      var text = (data.content || []).filter(function(b) { return b.type === 'text'; }).map(function(b) { return b.text; }).join('');
      var a = text.indexOf('['), e = text.lastIndexOf(']');
      var arr = (a !== -1 && e > a) ? JSON.parse(text.slice(a, e + 1)) : [];
      var seen = {};
      var items = (Array.isArray(arr) ? arr : []).filter(function(it) {
        if (!it || typeof it.s !== 'string' || !it.s || typeof it.u !== 'string' || !/^https?:\/\//i.test(it.u)) return false;
        try { new URL(it.u); } catch (err) { return false; }
        var k = it.s.toLowerCase();
        if (seen[k]) return false;
        seen[k] = true;
        return true;
      }).slice(0, 10).map(function(it) {
        return { s: it.s.slice(0, 60), u: it.u, p: typeof it.p === 'string' ? it.p.slice(0, 40) : '', e: typeof it.e === 'string' ? it.e.slice(0, 60) : '' };
      });
      shopPreorders[key] = { ts: Date.now(), items: items };
      saveShopPreorders();
      releasePreorderMsg('', false);
      if (releaseCurrent && releaseKey(releaseCurrent) === key) renderReleasePreorders();
      renderShopReleases();
    }).catch(function(err) {
      releasePreorderMsg('No se pudo consultar a la IA (' + (err && err.message ? err.message : 'error') + ').', true);
    }).then(function() { releasePreorderBtn.disabled = false; });
  }
  releasePreorderBtn.addEventListener('click', searchReleasePreorders);

  var releaseCustomListEl = document.getElementById('release-custom-list');
  function renderReleaseCustom() {
    releaseCustomListEl.innerHTML = '';
    if (!shopStoresCustom.length) {
      releaseCustomListEl.appendChild(shopEl('span', 'stats-empty', 'Aún no has añadido ninguna.'));
    }
    shopStoresCustom.forEach(function(st, i) {
      var chip = shopEl('button', 'shop-chip', st.name + ' ');
      chip.type = 'button';
      chip.title = 'Quitar';
      var x = shopEl('span');
      x.innerHTML = SHOP_ICON_X;
      chip.appendChild(x);
      chip.addEventListener('click', function() {
        shopStoresCustom.splice(i, 1);
        saveShopStoresCustom();
        renderReleaseCustom();
        renderReleaseLinks();
      });
      releaseCustomListEl.appendChild(chip);
    });
  }
  document.getElementById('release-custom-toggle').addEventListener('click', function() {
    var f = document.getElementById('release-custom-form');
    f.hidden = !f.hidden;
  });
  document.getElementById('release-custom-add').addEventListener('click', function() {
    var nameEl = document.getElementById('release-custom-name');
    var urlEl = document.getElementById('release-custom-url');
    var url = urlEl.value.trim();
    if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
    var st = { name: nameEl.value.trim().slice(0, 40), url: url };
    if (!shopStoreValid(st)) return;
    shopStoresCustom.push(st);
    saveShopStoresCustom();
    nameEl.value = ''; urlEl.value = '';
    document.getElementById('release-custom-form').hidden = true;
    renderReleaseCustom();
    renderReleaseLinks();
  });
  renderReleaseCustom();
  releaseQueryEl.addEventListener('input', renderReleaseLinks);
  document.getElementById('release-backdrop').addEventListener('click', closeReleasePopup);
  document.getElementById('release-close').addEventListener('click', closeReleasePopup);
  // </release-popup>

  document.getElementById('shop-releases-toggle').addEventListener('click', function() {
    var box = document.getElementById('shop-releases-box');
    box.hidden = !box.hidden;
    this.setAttribute('aria-expanded', String(!box.hidden));
  });
  document.getElementById('shop-releases-add-toggle').addEventListener('click', function() {
    var f = document.getElementById('shop-releases-form');
    f.hidden = !f.hidden;
  });
  document.getElementById('shop-releases-add').addEventListener('click', function() {
    var n = document.getElementById('shop-releases-name').value.trim();
    var d = document.getElementById('shop-releases-date').value;
    if (!n || !/^\d{4}-\d{2}-\d{2}$/.test(d)) { shopReleasesMsg('Pon un nombre y una fecha.', true); return; }
    shopReleasesUser.push({ d: d, n: n });
    saveShopReleasesUser();
    document.getElementById('shop-releases-name').value = '';
    document.getElementById('shop-releases-date').value = '';
    document.getElementById('shop-releases-form').hidden = true;
    shopReleasesMsg('', false);
    renderShopReleases();
  });
  document.getElementById('shop-releases-ai').addEventListener('click', function() {
    var btn = this;
    if (!aiWorkerEnabled) { shopReleasesMsg('El servicio de IA no está activado. Revisa Ajustes.', true); return; }
    btn.disabled = true;
    shopReleasesMsg('Buscando lanzamientos…', false);
    var today = new Date().toISOString().slice(0, 10);
    var prompt = 'Hoy es ' + today + '. Busca en la web los próximos lanzamientos del TCG de Pokémon (expansiones y productos importantes como Elite Trainer Box, colecciones premium o mazos) con fecha confirmada en los próximos 6 meses para España/Europa; si solo hay fecha de EE. UU. o Japón, úsala. ' +
      'Responde ÚNICAMENTE con un array JSON sin texto adicional ni backticks, con máximo 15 elementos ordenados por fecha: [{"d":"AAAA-MM-DD","n":"nombre del lanzamiento","k":"Expansión" o "Producto"}].';
    fetch('https://pokedex-avisos.danicrevi95.workers.dev/ai', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: GROQ_AI_MODEL, max_tokens: 3000, thinking: { type: 'disabled' },
        tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 5 }],
        messages: [{ role: 'user', content: prompt }]
      })
    }).then(function(res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }).then(function(data) {
      var text = (data.content || []).filter(function(b) { return b.type === 'text'; }).map(function(b) { return b.text; }).join('');
      var a = text.indexOf('['), e = text.lastIndexOf(']');
      var arr = (a !== -1 && e > a) ? JSON.parse(text.slice(a, e + 1)) : [];
      var items = (Array.isArray(arr) ? arr : []).filter(function(r) { return r && /^\d{4}-\d{2}-\d{2}$/.test(r.d) && typeof r.n === 'string' && r.n; })
        .map(function(r) { return { d: r.d, n: r.n.slice(0, 120), k: r.k === 'Expansión' ? 'Expansión' : 'Producto' }; });
      if (!items.length) throw new Error('empty');
      shopReleasesAuto = { ts: Date.now(), items: items };
      try { localStorage.setItem(SHOP_RELEASES_AUTO_KEY, JSON.stringify(shopReleasesAuto)); } catch (err) {}
      shopReleasesMsg('', false);
      renderShopReleases();
    }).catch(function(err) {
      shopReleasesMsg(err && err.message === 'empty' ? 'La IA no encontró lanzamientos con fecha. Inténtalo más tarde.' : 'No se pudo consultar a la IA (' + (err && err.message ? err.message : 'error') + ').', true);
    }).then(function() { btn.disabled = false; });
  });
  updateShopSealedBadge();
  renderShopReleases();

  // ----- Avisos por Telegram (Worker propio) -----
  // La app solo manda al Worker lo necesario para vigilar: tus precios objetivo (id, nombre, objetivo y,
  // en sellados, el enlace de Cardmarket) y las fechas del calendario. La clave va en una cabecera y
  // se guarda solo en este dispositivo. Se sincroniza sola (con retardo y solo si algo cambió).
  var PUSH_CFG_KEY = 'pokecheck_push_cfg_v1';
  var PUSH_DEFAULT_URL = 'https://pokedex-avisos.danicrevi95.workers.dev';
  var pushCfg = { url: PUSH_DEFAULT_URL, key: '', releases: true, telegram: true };
  try {
    var pushStored = JSON.parse(localStorage.getItem(PUSH_CFG_KEY) || 'null');
    if (pushStored && typeof pushStored === 'object') pushCfg = { url: String(pushStored.url || PUSH_DEFAULT_URL), key: String(pushStored.key || ''), releases: pushStored.releases !== false, telegram: pushStored.telegram !== false };
  } catch (e) {}
  var pushUrlInput = document.getElementById('settings-push-url');
  var pushKeyInput = document.getElementById('settings-push-key');
  var pushReleasesInput = document.getElementById('settings-push-releases');
  var pushTelegramInput = document.getElementById('settings-push-telegram');
  var pushStatusEl = document.getElementById('push-status');
  var pushLastSent = '';
  var pushTimer = null;
  pushUrlInput.value = pushCfg.url;
  pushKeyInput.value = pushCfg.key;
  pushReleasesInput.checked = pushCfg.releases;
  pushTelegramInput.checked = pushCfg.telegram;

  function pushConfigured() { return !!(pushCfg && pushCfg.url && pushCfg.key); }
  function pushBase() { return pushCfg.url.replace(/\/+$/, ''); }
  function pushMsg(text, isError) {
    setTextWithCheck(pushStatusEl, text);
    pushStatusEl.classList.toggle('is-error', !!isError);
    pushStatusEl.hidden = !text;
  }
  function pushPayload() {
    var items = shopTrackedItems().map(function(it) {
      return {
        id: it.id, name: String(it.name).slice(0, 120), target: shopTargetOf(it.id),
        url: (it.sealed || it.id.indexOf('custom-') === 0) ? (shopInfo(it.id).url || it.cmUrl || '') : ''
      };
    });
    var releases = pushCfg.releases ? shopReleasesAll().map(function(r) { return { d: r.d, n: r.n }; }) : [];
    var portfolio = null;
    try {
      var pStats = computeHuchaTotal();
      portfolio = { total: Math.round((pStats.total || 0) * 100) / 100, cards: pStats.ownedCount || 0 };
      var todayStr = new Date().toISOString().slice(0, 10);
      for (var hi = huchaHistory.length - 1; hi >= 0; hi--) {
        if (huchaHistory[hi] && huchaHistory[hi].date !== todayStr && typeof huchaHistory[hi].total === 'number') {
          portfolio.prevTotal = huchaHistory[hi].total;
          break;
        }
      }
    } catch (e) {}
    return JSON.stringify({ items: items, releases: releases, portfolio: portfolio });
  }
  function pushRequest(path, method, body) {
    return fetch(pushBase() + path, {
      method: method,
      headers: { 'content-type': 'application/json', 'x-sync-key': pushCfg.key },
      body: body
    }).then(function(res) {
      return res.json().catch(function() { return {}; }).then(function(data) {
        if (res.status === 401) throw new Error('La clave no coincide con la del Worker.');
        if (!res.ok) throw new Error(data && data.error ? data.error : 'Error ' + res.status);
        return data;
      });
    });
  }
  function pushSync(manual) {
    if (!pushConfigured()) return Promise.resolve();
    var body = pushPayload();
    if (!manual && body === pushLastSent) return Promise.resolve();
    return pushRequest('/sync', 'POST', body).then(function(data) {
      pushLastSent = body;
      if (manual) {
        pushMsg('Sincronizado: ' + data.items + ' alerta(s) y ' + data.releases + ' lanzamiento(s). ' +
          (data.push ? 'Push activo en ' + data.push + ' dispositivo(s). ' : '') +
          (data.linked ? 'Telegram vinculado \u2705' : (data.push ? '' : 'Aún no hay ningún canal: activa las notificaciones push o vincula Telegram (envía /start seguido de tu clave a tu bot).')), false);
      }
    }).catch(function(err) {
      if (manual) pushMsg(err && err.message && err.message.indexOf('Failed to fetch') === -1 ? err.message : 'No se pudo conectar con el Worker. Revisa la URL.', true);
    });
  }
  function pushSyncSoon() {
    if (!pushConfigured() || typeof pushPayload !== 'function') return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(function() { pushSync(false); }, 3000);
  }
  function pushReadForm() {
    pushCfg = { url: pushUrlInput.value.trim(), key: pushKeyInput.value.trim(), releases: pushReleasesInput.checked, telegram: pushTelegramInput.checked };
    try { localStorage.setItem(PUSH_CFG_KEY, JSON.stringify(pushCfg)); } catch (e) {}
  }
  document.getElementById('push-sync-btn').addEventListener('click', function() {
    pushReadForm();
    if (!/^https:\/\//.test(pushCfg.url) || !pushCfg.key) { pushMsg('Pon la URL del Worker (https://…) y la clave.', true); return; }
    pushMsg('Sincronizando…', false);
    pushSync(true);
  });
  document.getElementById('push-test-btn').addEventListener('click', function() {
    pushReadForm();
    if (!pushCfg || !pushCfg.url) { pushMsg('No se ha podido localizar el servicio de notificaciones.', true); return; }
    pushMsg('Enviando prueba…', false);
    pushRequest('/test', 'POST', '{}').then(function(d) {
      if (!d || !d.ok) throw new Error((d && d.error) || 'No se pudo entregar el aviso.');
      pushMsg('Prueba enviada: mira tus notificaciones.', false);
    })
      .catch(function(err) { pushMsg(err && err.message && err.message.indexOf('Failed to fetch') === -1 ? err.message : 'No se pudo conectar con el Worker. Revisa la URL.', true); });
  });
  pushReleasesInput.addEventListener('change', function() { pushReadForm(); pushSyncSoon(); });
  pushTelegramInput.addEventListener('change', function() { pushReadForm(); pushSyncSoon(); });

  // ----- Notificaciones push de la propia app (Web Push) -----
  // Registra sw.js (tiene que estar junto al HTML), pide permiso y suscribe este móvil con la clave
  // pública VAPID de tu Worker. Después es el Worker quien manda los avisos aunque la app esté cerrada.
  var pushWebBtn = document.getElementById('push-webpush-btn');
  var pushWebLabel = document.getElementById('push-webpush-label');

  function webPushSupported() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }
  function pushB64ToBytes(b64) {
    var str = atob((b64 + '='.repeat((4 - b64.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
    var out = new Uint8Array(str.length);
    for (var i = 0; i < str.length; i++) out[i] = str.charCodeAt(i);
    return out;
  }
  function pushSetWebLabel(state) {
    setTextWithCheck(pushWebLabel, 'Notificaciones push en este m\u00f3vil: ' + state);
  }
  function pushCurrentSub() {
    if (!webPushSupported()) return Promise.resolve(null);
    return navigator.serviceWorker.getRegistration().then(function(reg) { return reg ? reg.pushManager.getSubscription() : null; });
  }
  function pushRefreshWebLabel() {
    if (!webPushSupported()) { pushSetWebLabel('no disponibles aqu\u00ed'); return; }
    if (Notification.permission !== 'granted') { pushSetWebLabel('desactivadas'); return; }
    pushCurrentSub().then(function(sub) { pushSetWebLabel(sub ? 'activadas \u2705' : 'desactivadas'); }).catch(function() { pushSetWebLabel('desactivadas'); });
  }
  function pushNetErr(err) {
    return err && err.message && err.message.indexOf('Failed to fetch') === -1 ? err.message : 'No se pudo conectar con el Worker. Revisa la URL.';
  }
  function pushEnableWeb() {
    return Notification.requestPermission().then(function(perm) {
      if (perm !== 'granted') throw new Error('No se concedi\u00f3 el permiso de notificaciones.');
      return navigator.serviceWorker.register('sw.js');
    }).then(function() {
      return navigator.serviceWorker.ready;
    }).then(function(reg) {
      return pushRequest('/push-key', 'GET').then(function(d) {
        if (!d || !d.key) throw new Error('El Worker no tiene push configurado.');
        return window.pokeSharedPushSub(reg, pushB64ToBytes(d.key));
      });
    }).then(function(sub) {
      return pushRequest('/subscribe', 'POST', JSON.stringify({ subscription: sub.toJSON() })).then(function(r) {
        if (typeof window.pokeTradeSyncSub === 'function') window.pokeTradeSyncSub(sub).catch(function() {});
        return r;
      });
    });
  }
  function pushDisableWeb() {
    return pushCurrentSub().then(function(sub) {
      if (!sub) return null;
      var endpoint = sub.endpoint;
      return sub.unsubscribe().then(function() {
        // Al quitar la suscripción del móvil deja de valer para los dos Workers: avisa también al de intercambios.
        try { if (typeof tradeRegistered === 'function' && tradeRegistered()) tradeApi('/push-unsubscribe', 'POST', { endpoint: endpoint }).catch(function() {}); } catch (e) {}
        return pushRequest('/unsubscribe', 'POST', JSON.stringify({ endpoint: endpoint }));
      });
    });
  }
  pushWebBtn.addEventListener('click', function() {
    pushReadForm();
    if (!webPushSupported()) { pushMsg('Este navegador no admite notificaciones push. En iPhone, a\u00f1ade antes la app a la pantalla de inicio.', true); return; }
    if (!pushCfg || !pushCfg.url) { pushMsg('No se ha podido localizar el servicio de notificaciones.', true); return; }
    pushCurrentSub().then(function(sub) {
      if (sub) {
        pushMsg('Desactivando\u2026', false);
        return pushDisableWeb().then(function() { pushMsg('Notificaciones push desactivadas en este m\u00f3vil.', false); });
      }
      pushMsg('Activando\u2026', false);
      return pushEnableWeb().then(function() {
        pushMsg('Notificaciones push activadas. Pulsa \u00abEnviar aviso de prueba\u00bb para comprobarlo.', false);
        pushSync(false);
      });
    }).catch(function(err) { pushMsg(pushNetErr(err), true); })
      .then(pushRefreshWebLabel);
  });
  window.pokeAvisosSyncSub = function(sub) {
    if (!sub || !pushConfigured()) return Promise.resolve();
    return pushRequest('/subscribe', 'POST', JSON.stringify({ subscription: sub.toJSON() }));
  };
  pushRefreshWebLabel();
  setTimeout(function() { pushSync(false); }, 8000);

  shopSortEl.addEventListener('change', function() { shopSort = shopSortEl.value; renderShop(); });
  if (shopSortDirEl) shopSortDirEl.addEventListener('click', function() {
    shopSortRev[shopSort] = !shopSortRev[shopSort];
    try { localStorage.setItem(SHOP_SORT_REV_KEY, JSON.stringify(shopSortRev)); } catch (e) {}
    renderShop();
  });
  shopRefreshBtn.addEventListener('click', function() { shopRefresh(true); });
  tabShopBtn.addEventListener('click', function() { switchMode('shop'); });
  if (tabTradeBtn) tabTradeBtn.addEventListener('click', function() { switchMode('trade'); });

  // ---------- Pantalla de inicio: Mi colecci\u00f3n ----------
  function renderHome() {
    if (!homeViewEl || homeViewEl.hidden) return;
    var esc = shareEscapeHtml;
    var stats = computeHuchaTotal();
    var hist = huchaHistory || [];
    var short = function(d) { var x = String(d).split('-'); return x[2] + '/' + x[1]; };

    var deltaHtml = '', chartHtml = '';
    if (hist.length > 1) {
      var ref = hist[0], cutoff = Date.now() - 7 * 864e5, sevenDays = false;
      for (var i = hist.length - 2; i >= 0; i--) {
        if (new Date(hist[i].date).getTime() <= cutoff) { ref = hist[i]; sevenDays = true; break; }
      }
      var delta = stats.total - ref.total;
      var pctD = ref.total > 0 ? Math.round(delta / ref.total * 1000) / 10 : 0;
      var cls = delta > 0.004 ? 'up' : (delta < -0.004 ? 'down' : 'flat');
      deltaHtml = '<div class="home-delta ' + cls + '">' + (delta > 0 ? '\u25b2 +' : (delta < 0 ? '\u25bc ' : '')) + formatEuro(delta) +
        ' (' + (pctD > 0 ? '+' : '') + pctD + '%) ' + (sevenDays ? 'en 7 d\u00edas' : 'desde el ' + short(ref.date)) + '</div>';
      var pts = hist.slice(-30), vals = pts.map(function(p) { return p.total; });
      var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals), rg = (mx - mn) || 1;
      var w = 300, h = 64, pad = 3, st = (w - pad * 2) / (pts.length - 1);
      var co = vals.map(function(v, k) { return (pad + k * st).toFixed(1) + ',' + (h - pad - ((v - mn) / rg) * (h - pad * 2)).toFixed(1); });
      var col = vals[vals.length - 1] >= vals[0] ? '#2f9e5b' : '#d9485f';
      chartHtml = '<div class="home-chart"><svg viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none">' +
        '<polygon points="' + pad + ',' + h + ' ' + co.join(' ') + ' ' + (w - pad) + ',' + h + '" fill="' + col + '" fill-opacity=".14"/>' +
        '<polyline points="' + co.join(' ') + '" fill="none" stroke="' + col + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg></div>';
    }
    var sub;
    if (!stats.ownedCount) sub = 'Sin cartas TCG a\u00fan.';
    else {
      sub = stats.known + ' / ' + stats.ownedCount + ' cartas con precio';
      var rel = huchaRelativeTime(huchaOldestCacheAt());
      if (rel) sub += ' \u00b7 actualizado ' + rel;
    }
    var html = '<section class="home-hero" id="home-hero"><p class="home-label">Valor de tu colecci\u00f3n</p>' +
      '<div class="home-value">' + (formatEuro(stats.total) || '0,00 \u20ac') + '</div>' + deltaHtml + chartHtml +
      '<p class="home-sub">' + sub + '</p>' +
      (stats.invested > 0 && stats.gainKnown > 0 ? '<p class="home-sub">Invertido ' + formatEuro(stats.invested) + ' \u00b7 ' + (stats.gain >= 0 ? '+' : '') + formatEuro(stats.gain) + '</p>' : '') +
      '' +
      '<button type="button" class="home-refresh" id="home-refresh">Actualizar precios</button></section>';

    // cartas por valor
    function homeCardImage(id) {
      if (tcgImageOverrides[id]) return tcgImageOverrides[id];
      var cu = tcgCustom[id]; if (cu && cu.image) return cu.image;
      var oc = tcgOwnedCardsCache[id]; if (oc && oc.image) return oc.image;
      var sm = tcgSavedMeta[id]; if (sm && sm.image) return sm.image;
      var om = tcgOwnedMeta[id], base = (om && typeof om === 'object' && om.image) || '';
      if (!base) return '';
      if (id.indexOf('30th-') === 0) base = base.replace('/en/', '/es/');
      return (id.indexOf('custom-') === 0 || id.indexOf('sealed-') === 0) ? base : tcgCardImageUrl(base, 'low');
    }
    var priced = [];
    tcgOwned.forEach(function(id) {
      var c = huchaPriceCache[id];
      if (c && typeof c.price === 'number') {
        var meta = tcgOwnedMeta[id] || tcgSavedMeta[id] || {};
        var oc = tcgOwnedCardsCache[id];
        var cu = tcgCustom[id];
        var nm = (oc && oc.name) || (cu && (cu.displayName || cu.name)) || (meta.slug ? formatName(meta.slug) : '') || id;
        priced.push({ id: id, name: nm, price: c.price, image: homeCardImage(id), prevPrice: c.prevPrice });
      }
    });
    priced.sort(function(a, b) { return b.price - a.price; });

    // seguidas de la tienda
    var ups = 0, downs = 0, followed = 0;
    try {
      var items = shopTrackedItems();
      followed = items.length;
      items.forEach(function(it) {
        var inf = shopInfo(it.id);
        if (inf.diff != null && inf.diff > 0.004) ups++;
        if (inf.diff != null && inf.diff < -0.004) downs++;
      });
    } catch (e) {}

    var tile = function(go, big, label) { return '<button type="button" class="home-tile" data-go="' + go + '"><span>' + label + '</span><b>' + big + '</b></button>'; };
    html += '<div class="home-grid">' +
      tile('dex', esc(overallCountEl.textContent || '-'), 'Pok\u00e9mon en tu Pok\u00e9dex') +
      tile('tcg', stats.ownedCount, 'cartas en tu colecci\u00f3n') +
      tile('tcg', priced.length ? formatEuro(stats.total / priced.length) : '\u2014', 'valor medio por carta') +
      tile('shop', followed, 'seguidas \u00b7 \u25b2' + ups + ' \u25bc' + downs) + '</div>';
      '<div class="home-row"><span>Pokémon registrados</span><span>' + esc(overallCountEl.textContent || '-') + '</span></div>' +
      '<div class="home-row"><span>Cartas en colección</span><span>' + stats.ownedCount + '</span></div>' +
      '<div class="home-row"><span>Valor estimado</span><span>' + (formatEuro(stats.total) || '0,00 €') + '</span></div>' +
      '<div class="home-row"><span>Cartas seguidas</span><span>' + followed + '</span></div></section>';

    var row = function(name, right, cls) { return '<div class="home-row"><span>' + esc(name) + '</span><span class="' + (cls || '') + '">' + right + '</span></div>'; };
    try {
      var hitItems = shopAlertItems(shopTrackedItems());
      if (hitItems.length) html += '<section class="home-card"><h3>' + ICO.bell + ' En tu precio</h3>' +
        hitItems.slice(0, 5).map(function(it) { return '<button type="button" class="home-row is-link home-buy-row" data-buy-card="' + esc(it.id) + '"><span>' + esc(it.name) + '</span><span class="down">' + formatEuro(shopInfo(it.id).price) + ' (≤ ' + formatEuro(shopTargetOf(it.id)) + ') ↗</span></button>'; }).join('') + '</section>';
    } catch (e) {}
    if (priced.length) html += '<section class="home-card"><h3>Tus cartas más valiosas</h3>' + priced.slice(0, 5).map(function(p) { return '<button type="button" class="home-valuable-row" data-home-card="' + esc(p.id) + '">' + (p.image ? '<img class="home-valuable-thumb" src="' + esc(p.image) + '" loading="lazy" alt="">' : '<span class="home-valuable-thumb"></span>') + '<span class="home-valuable-main"><span class="home-valuable-name">' + esc(p.name) + '</span><span class="home-valuable-meta">' + formatEuro(p.price) + '</span></span></button>'; }).join('') + '</section>';
    homeViewEl.innerHTML = html;
    try {
      Array.prototype.forEach.call(homeViewEl.querySelectorAll('[data-home-card]'), function(btn) {
        btn.addEventListener('click', function(ev) {
          ev.preventDefault();
          ev.stopPropagation();
          var cid = btn.getAttribute('data-home-card');
          if (cid && typeof openHomeCardDetail === 'function') openHomeCardDetail(cid);
        });
      });
    } catch (eBind) {}
    var topMissing = priced.slice(0, 5).filter(function(p) { return !p.image; }).map(function(p) { return p.id; });
    if (topMissing.length && !renderHome._valuableImagesPending && typeof fetchOwnedCardInfo === 'function') {
      renderHome._valuableImagesPending = true;
      Promise.all(topMissing.map(fetchOwnedCardInfo)).then(function() { renderHome._valuableImagesPending = false; renderHome(); }).catch(function() { renderHome._valuableImagesPending = false; });
    }
    if (typeof renderValueBreakdown === 'function' && valuePopupEl && !valuePopupEl.hidden) renderValueBreakdown();
  }
  homeViewEl.addEventListener('click', function(e) {
    var go = e.target.closest && e.target.closest('[data-go]');
    if (go) { switchMode(go.getAttribute('data-go')); return; }
    var buy=e.target.closest&&e.target.closest('[data-buy-card]');if(buy){var item=shopTrackedItems().find(function(x){return x.id===buy.getAttribute('data-buy-card');});if(item)window.open(item.cardmarketUrl||cardmarketCardSearchUrl(item.englishName||item.name,item.localId||'',null),'_blank','noopener');return;}
    var hv = e.target.closest && e.target.closest('[data-home-card]');
    if (hv) { openHomeCardDetail(hv.getAttribute('data-home-card')); return; }
    if (e.target.closest && e.target.closest('#home-refresh')) { huchaRefreshBtn.click(); shopRefresh(false); return; }
    if (e.target.closest && e.target.closest('#home-hero') && tcgOwned.size > 0) openValuePopup();
  });

  function homeCardDisplayName(id) {
    var oc = tcgOwnedCardsCache[id];
    if (oc && oc.name) return oc.name;
    var cu = tcgCustom[id];
    if (cu && (cu.displayName || cu.name)) return cu.displayName || cu.name;
    var meta = tcgOwnedMeta[id] || tcgSavedMeta[id] || {};
    if (meta.slug) return formatName(meta.slug);
    return id;
  }
  function homeCardChartSvg(history) {
    var vals = (history || []).map(function(x) { return typeof x.p === 'number' ? x.p : null; }).filter(function(v) { return v != null; });
    if (vals.length < 2) return '';
    vals = vals.slice(-30);
    var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals), rg = (mx - mn) || 1;
    var w = 300, ht = 72, pad = 3, st = (w - pad * 2) / (vals.length - 1);
    var co = vals.map(function(v, k) { return (pad + k * st).toFixed(1) + ',' + (ht - pad - ((v - mn) / rg) * (ht - pad * 2)).toFixed(1); });
    var col = vals[vals.length - 1] >= vals[0] ? '#2f9e5b' : '#d9485f';
    return '<svg viewBox="0 0 ' + w + ' ' + ht + '" preserveAspectRatio="none"><polygon points="' + pad + ',' + ht + ' ' + co.join(' ') + ' ' + (w - pad) + ',' + ht + '" fill="' + col + '" fill-opacity=".14"/><polyline points="' + co.join(' ') + '" fill="none" stroke="' + col + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>';
  }
  function openHomeCardDetail(id) {
    if (!id) return;
    var popup = document.getElementById('home-card-popup');
    var body = document.getElementById('home-card-body');
    if (!popup || !body) return;
    var meta = tcgOwnedMeta[id] || tcgSavedMeta[id] || {};
    var oc = tcgOwnedCardsCache[id] || {};
    var name = homeCardDisplayName(id);
    var setName = meta.setName || (oc.set && oc.set.name) || '';
    var number = meta.number || oc.localId || '';
    var img = '';
    try {
      if (tcgImageOverrides[id]) img = tcgImageOverrides[id];
      else if (tcgCustom[id] && tcgCustom[id].image) img = tcgCustom[id].image;
      else if (oc.image) img = tcgCardImageUrl(oc.image, 'low');
      else if (typeof homeCardImage === 'function') img = '';
    } catch (e) {}
    // recompute image like home
    if (!img) {
      if (tcgImageOverrides[id]) img = tcgImageOverrides[id];
      else if (tcgCustom[id] && tcgCustom[id].image) img = tcgCustom[id].image;
      else if (oc.image) img = (id.indexOf('custom-') === 0 || id.indexOf('sealed-') === 0) ? oc.image : tcgCardImageUrl(oc.image, 'low');
    }
    var cached = huchaPriceCache[id] || {};
    var price = typeof cached.price === 'number' ? cached.price : null;
    var prev = typeof cached.prevPrice === 'number' ? cached.prevPrice : null;
    var shop = {};
    try { shop = shopInfo(id) || {}; } catch (e) { shop = {}; }
    if (price == null && typeof shop.price === 'number') price = shop.price;
    if (prev == null && typeof shop.prev === 'number') prev = shop.prev;
    var qty = 1;
    try {
      if (typeof tcgQuantityOf === 'function') qty = tcgQuantityOf(id) || 1;
      else if (tcgQuantities && tcgQuantities[id]) qty = tcgQuantities[id];
    } catch (eQ) { qty = 1; }
    var paid = null;
    try { if (tcgPricePaid && typeof tcgPricePaid[id] === 'number') paid = tcgPricePaid[id]; } catch (eP) {}
    var changeHtml = '';
    if (price != null && prev != null && prev > 0) {
      var d = price - prev;
      var pct = Math.round(d / prev * 1000) / 10;
      var cls = d > 0.004 ? 'up' : (d < -0.004 ? 'down' : '');
      changeHtml = '<div class="hcd-change ' + cls + '">' + (d > 0 ? '+' : '') + formatEuro(d) + ' (' + (pct > 0 ? '+' : '') + pct + '%)</div>';
    }
    var hist = (shop.history && shop.history.length) ? shop.history : [];
    var chartSvg = homeCardChartSvg(hist);
    var chartBlock = chartSvg
      ? ('<div class="hcd-chart"><p class="hcd-chart-title">Precio en el tiempo</p>' + chartSvg + '</div>')
      : '<p class="hcd-chart-empty">Aún no hay histórico suficiente para graficar.</p>';
    var cmUrl = '';
    try {
      cmUrl = (shop.url) || cardmarketCardSearchUrl(name, number, null);
    } catch (e) { cmUrl = ''; }
    body.innerHTML =
      '<div class="hcd-head">' +
        (img ? '<img class="hcd-img" src="' + shareEscapeHtml(img) + '" alt="">' : '<span class="hcd-img-ph"></span>') +
        '<div><p class="hcd-title">' + shareEscapeHtml(name) + '</p>' +
        '<p class="hcd-meta">' + shareEscapeHtml([setName, number ? '#' + number : ''].filter(Boolean).join(' · ')) + '</p>' +
        '<div class="hcd-price">' + (price != null ? formatEuro(price) : '—') + '</div>' +
        changeHtml + '</div></div>' +
      '<div class="hcd-grid">' +
        '<div class="hcd-cell"><span class="hcd-cell-label">Copias</span><span class="hcd-cell-value">' + qty + '</span></div>' +
        '<div class="hcd-cell"><span class="hcd-cell-label">Pagado</span><span class="hcd-cell-value">' + (paid != null ? formatEuro(paid) : '—') + '</span></div>' +
        '<div class="hcd-cell"><span class="hcd-cell-label">Valor total</span><span class="hcd-cell-value">' + (price != null ? formatEuro(price * qty) : '—') + '</span></div>' +
        '<div class="hcd-cell"><span class="hcd-cell-label">Idioma</span><span class="hcd-cell-value">' + shareEscapeHtml(meta.lang || oc._matchLang || '—') + '</span></div>' +
      '</div>' +
      chartBlock +
      '<div class="hcd-actions">' +
        (cmUrl ? '<a class="backup-action" href="' + shareEscapeHtml(cmUrl) + '" target="_blank" rel="noopener">Ver en Cardmarket</a>' : '') +
      '</div>';
    popup.hidden = false;
    popup.removeAttribute('hidden');
    popup.style.display = 'block';
    popup.classList.add('is-open');
    requestAnimationFrame(function() { popup.classList.add('is-open'); });
  }
  function closeHomeCardDetail() {
    var popup = document.getElementById('home-card-popup');
    if (!popup) return;
    popup.classList.remove('is-open');
    setTimeout(function() {
      popup.hidden = true;
      popup.setAttribute('hidden', '');
      popup.style.display = '';
    }, 250);
  }
  window.openHomeCardDetail = openHomeCardDetail;
  (function() {
    var popup = document.getElementById('home-card-popup');
    if (!popup) return;
    var bd = document.getElementById('home-card-backdrop');
    var cl = document.getElementById('home-card-close');
    if (bd) bd.addEventListener('click', closeHomeCardDetail);
    if (cl) cl.addEventListener('click', closeHomeCardDetail);
    document.addEventListener('keydown', function(e) {
      if (e.key === 'Escape' && popup && !popup.hidden) closeHomeCardDetail();
    });
  })();

  // Popup detalle carta (inicio → más valiosas) — captura global por si el listener de home falla
  document.addEventListener('click', function(e) {
    var hv = e.target && e.target.closest && e.target.closest('[data-home-card]');
    if (!hv) return;
    // solo filas de la home
    if (!hv.closest || !hv.closest('#home-view')) return;
    e.preventDefault();
    e.stopPropagation();
    try { openHomeCardDetail(hv.getAttribute('data-home-card')); }
    catch (err) { console.error('openHomeCardDetail', err); }
  }, true);


  // ---------- Desglose del valor de la colección ----------
  // Se abre al tocar el banner de valor. Por defecto: carta de más valor arriba y bajando.
  // Las cartas sin dato para el criterio elegido (sin precio, sin precio pagado...) van
  // siempre al final, sea cual sea el sentido del orden.
  var valuePopupEl = document.getElementById('value-popup');
  var valueListEl = document.getElementById('value-list');
  var valueChipsEl = document.getElementById('value-chips');
  var valueDirBtn = document.getElementById('value-dir');
  var valueSummaryEl = document.getElementById('value-summary');
  var VALUE_SORTS = [['price', 'Valor'], ['total', 'Valor total'], ['gain', 'Ganancia'], ['change', 'Variaci\u00f3n'], ['name', 'Nombre'], ['set', 'Set']];
  var VALUE_DEFAULT_DIR = { price: 'desc', total: 'desc', gain: 'desc', change: 'desc', name: 'asc', set: 'asc' };
  var valueSortKey = 'price', valueSortDir = 'desc';

  function collectValueRows() {
    var rows = [];
    tcgOwned.forEach(function(id) {
      var c = huchaPriceCache[id];
      var price = (c && typeof c.price === 'number') ? c.price : null;
      var qty = tcgQuantityOf(id);
      var meta = tcgOwnedMeta[id];
      var custom = id.indexOf('custom-') === 0 ? tcgCustom[id] : null;
      var name = (custom && custom.displayName) ? custom.displayName : (meta ? formatName(tcgMetaSlug(meta) || '') : '');
      if (!name) name = id;
      var setName = tcgMetaSetName(meta) || (custom && custom.setName) || '';
      var number = (meta && typeof meta === 'object' && meta.number) || (custom && custom.number) || '';
      var paid = tcgPricePaid[id];
      rows.push({
        id: id, name: name, setName: setName, number: number, qty: qty, price: price,
        total: price !== null ? price * qty : null,
        gain: (price !== null && typeof paid === 'number') ? (price - paid) * qty : null,
        change: (price !== null && c && typeof c.prevPrice === 'number' && c.prevPrice > 0) ? (price - c.prevPrice) / c.prevPrice : null
      });
    });
    return rows;
  }

  function valueSortedRows() {
    var rows = collectValueRows(), key = valueSortKey, dir = valueSortDir === 'asc' ? 1 : -1;
    var has = function(r) {
      if (key === 'name' || key === 'set') return true;
      return r[key] !== null;
    };
    var withData = rows.filter(has), without = rows.filter(function(r) { return !has(r); });
    var byPrice = function(a, b) { return (b.price || 0) - (a.price || 0); };
    withData.sort(function(a, b) {
      var r;
      if (key === 'name') r = a.name.localeCompare(b.name, 'es');
      else if (key === 'set') r = (a.setName || '\uffff').localeCompare(b.setName || '\uffff', 'es') || (parseInt(a.number, 10) || 0) - (parseInt(b.number, 10) || 0);
      else r = a[key] - b[key];
      return r * dir || byPrice(a, b);
    });
    without.sort(byPrice);
    return withData.concat(without);
  }

  function renderValueBreakdown() {
    var stats = computeHuchaTotal();
    valueSummaryEl.textContent = stats.ownedCount + ' cartas \u00b7 ' + (formatEuro(stats.total) || '0,00 \u20ac') + ' en total' +
      (stats.known < stats.ownedCount ? ' \u00b7 ' + (stats.ownedCount - stats.known) + ' sin precio' : '');
    valueChipsEl.innerHTML = VALUE_SORTS.map(function(o) {
      return '<button type="button" class="shop-chip' + (o[0] === valueSortKey ? ' is-active' : '') + '" data-sort="' + o[0] + '">' + o[1] + '</button>';
    }).join('');
    var textSort = valueSortKey === 'name' || valueSortKey === 'set';
    var asc = valueSortDir === 'asc';
    valueDirBtn.textContent = textSort ? (asc ? '\u2191 A \u2192 Z' : '\u2193 Z \u2192 A') : (asc ? '\u2191 De menor a mayor' : '\u2193 De mayor a menor');

    var signed = function(n) { return (n > 0 ? '+' : '') + formatEuro(n); };
    var html = valueSortedRows().map(function(r, i) {
      var main, sub = '', cls = '';
      var unit = r.price !== null ? formatEuro(r.price) : '\u2014';
      if (r.price === null) { main = '\u2014'; sub = 'Sin precio'; }
      else if (valueSortKey === 'total') { main = formatEuro(r.total); sub = r.qty > 1 ? unit + ' ud. \u00d7 ' + r.qty : ''; }
      else if (valueSortKey === 'gain') {
        if (r.gain === null) { main = unit; sub = 'Sin precio pagado'; }
        else { main = signed(r.gain); cls = r.gain > 0.004 ? ' up' : (r.gain < -0.004 ? ' down' : ''); sub = 'valor ' + unit; }
      }
      else if (valueSortKey === 'change') {
        if (r.change === null) { main = unit; sub = 'Sin cambios a\u00fan'; }
        else { main = (r.change > 0 ? '+' : '') + (r.change * 100).toFixed(1).replace('.', ',') + '%'; cls = r.change > 0 ? ' up' : (r.change < 0 ? ' down' : ''); sub = unit; }
      }
      else { main = unit; sub = r.qty > 1 ? '\u00d7' + r.qty + ' = ' + formatEuro(r.total) : ''; }
      var meta = [r.setName, r.number ? '#' + r.number : '', r.qty > 1 && valueSortKey !== 'total' && valueSortKey !== 'price' && valueSortKey !== 'name' && valueSortKey !== 'set' ? '\u00d7' + r.qty : ''].filter(Boolean).join(' \u00b7 ');
      return '<div class="vb-row"><span class="vb-rank">' + (i + 1) + '</span>' +
        '<div class="vb-info"><div class="vb-name">' + shareEscapeHtml(r.name) + '</div><div class="vb-meta">' + shareEscapeHtml(meta) + '</div></div>' +
        '<div class="vb-val"><div class="vb-main' + cls + '">' + main + '</div><div class="vb-sub">' + sub + '</div></div></div>';
    }).join('');
    valueListEl.innerHTML = html || '<p class="home-sub">A\u00fan no tienes cartas marcadas.</p>';
  }

  function openValuePopup() {
    renderValueBreakdown();
    valuePopupEl.hidden = false;
    requestAnimationFrame(function() { valuePopupEl.classList.add('is-open'); });
  }
  function closeValuePopup() {
    valuePopupEl.classList.remove('is-open');
    setTimeout(function() { valuePopupEl.hidden = true; }, 250);
  }
  document.getElementById('value-backdrop').addEventListener('click', closeValuePopup);
  document.getElementById('value-close').addEventListener('click', closeValuePopup);
  valueChipsEl.addEventListener('click', function(e) {
    var chip = e.target.closest && e.target.closest('[data-sort]');
    if (!chip) return;
    valueSortKey = chip.getAttribute('data-sort');
    valueSortDir = VALUE_DEFAULT_DIR[valueSortKey];
    renderValueBreakdown();
  });
  valueDirBtn.addEventListener('click', function() {
    valueSortDir = valueSortDir === 'asc' ? 'desc' : 'asc';
    renderValueBreakdown();
  });

  // ---------- Ficha de Pok\u00e9mon (+) ----------
  var DD_TYPES_ES = { normal:'Normal', fire:'Fuego', water:'Agua', electric:'El\u00e9ctrico', grass:'Planta', ice:'Hielo', fighting:'Lucha', poison:'Veneno', ground:'Tierra', flying:'Volador', psychic:'Ps\u00edquico', bug:'Bicho', rock:'Roca', ghost:'Fantasma', dragon:'Drag\u00f3n', dark:'Siniestro', steel:'Acero', fairy:'Hada' };
  var DD_STATS_ES = { hp:'PS', attack:'Ataque', defense:'Defensa', 'special-attack':'At. esp.', 'special-defense':'Def. esp.', speed:'Velocidad' };
  var ddPopup = document.getElementById('dex-detail-popup');
  var ddBody = document.getElementById('dex-detail-body');
  var ddTitle = document.getElementById('dex-detail-title');
  var ddCache = {}, ddTypeCache = {}, ddToken = 0;

  function ddCap(t) { return String(t).replace(/-/g, ' ').replace(/\b\w/g, function(c) { return c.toUpperCase(); }); }
  function ddFormLabel(name, base) {
    if (name === base) return 'Normal';
    var rest = name.slice(base.length + 1);
    var m = { alola:'Alola', galar:'Galar', hisui:'Hisui', paldea:'Paldea', mega:'Mega', 'mega-x':'Mega X', 'mega-y':'Mega Y', gmax:'Gigamax' };
    return m[rest] || ddCap(rest);
  }
  function ddTypeRel(t) {
    if (!ddTypeCache[t]) ddTypeCache[t] = tcgFetchJson('https://pokeapi.co/api/v2/type/' + t).then(function(d) { return d.damage_relations; });
    return ddTypeCache[t];
  }
  function ddLoad(id) {
    if (!ddCache[id]) {
      ddCache[id] = tcgFetchJson('https://pokeapi.co/api/v2/pokemon-species/' + id).then(function(sp) {
        return Promise.all(sp.varieties.map(function(v) { return tcgFetchJson(v.pokemon.url).catch(function() { return null; }); })).then(function(forms) {
          return { sp: sp, forms: forms.filter(Boolean) };
        });
      });
      ddCache[id].catch(function() { delete ddCache[id]; });
    }
    return ddCache[id];
  }
  function ddEffect(types, rels) {
    var mult = {};
    Object.keys(DD_TYPES_ES).forEach(function(a) { mult[a] = 1; });
    rels.forEach(function(r) {
      r.double_damage_from.forEach(function(x) { mult[x.name] *= 2; });
      r.half_damage_from.forEach(function(x) { mult[x.name] *= 0.5; });
      r.no_damage_from.forEach(function(x) { mult[x.name] *= 0; });
    });
    return mult;
  }
  var DD_VERSIONS_ES = { red:'Rojo', blue:'Azul', yellow:'Amarillo', gold:'Oro', silver:'Plata', crystal:'Cristal', ruby:'Rub\u00ed', sapphire:'Zafiro', emerald:'Esmeralda', firered:'Rojo Fuego', leafgreen:'Verde Hoja', diamond:'Diamante', pearl:'Perla', platinum:'Platino', heartgold:'Oro HeartGold', soulsilver:'Plata SoulSilver', black:'Negro', white:'Blanco', 'black-2':'Negro 2', 'white-2':'Blanco 2', x:'X', y:'Y', 'omega-ruby':'Rub\u00ed Omega', 'alpha-sapphire':'Zafiro Alfa', sun:'Sol', moon:'Luna', 'ultra-sun':'Ultrasol', 'ultra-moon':'Ultraluna', 'lets-go-pikachu':'Let\u2019s Go, Pikachu', 'lets-go-eevee':'Let\u2019s Go, Eevee', sword:'Espada', shield:'Escudo', 'brilliant-diamond':'Diamante Brillante', 'shining-pearl':'Perla Reluciente', 'legends-arceus':'Leyendas Pok\u00e9mon: Arceus', scarlet:'Escarlata', violet:'P\u00farpura', 'legends-z-a':'Leyendas Pok\u00e9mon: Z-A' };
  // Entradas de la Pok\u00e9dex (textos oficiales de cada juego), de la m\u00e1s reciente a la m\u00e1s antigua y sin
  // repetir textos id\u00e9nticos. Si el Pok\u00e9mon no tiene ninguna en espa\u00f1ol se usan las inglesas.
  function ddDexEntries(sp) {
    var all = sp.flavor_text_entries || [];
    var pick = function(lang) { return all.filter(function(e) { return e.language && e.language.name === lang; }); };
    var list = pick('es'), isEs = true;
    if (!list.length) { list = pick('en'); isEs = false; }
    var seen = {}, out = [];
    list.slice().reverse().forEach(function(e) {
      var txt = String(e.flavor_text || '').replace(/[\n\f\r\u00ad]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (!txt || seen[txt]) return;
      seen[txt] = 1;
      var v = e.version && e.version.name;
      out.push({ text: txt, version: DD_VERSIONS_ES[v] || ddCap(v || ''), es: isEs });
    });
    return out;
  }
  function ddTypeChip(t) { return '<span class="dd-type" style="background:' + (POKE_TYPE_COLORS[t] || '#888') + '">' + (DD_TYPES_ES[t] || t) + '</span>'; }

  function openDexDetail(id) {
    var token = ++ddToken;
    ddTitle.textContent = formatNum(id);
    ddBody.innerHTML = '<p class="home-sub">Cargando ficha\u2026</p>';
    ddPopup.hidden = false;
    requestAnimationFrame(function() { ddPopup.classList.add('is-open'); });
    ddLoad(id).then(function(data) {
      if (token !== ddToken) return;
      var sp = data.sp, forms = data.forms, cur = 0, shiny = false, fi = 0;
      var dexEntries = ddDexEntries(sp);
      var esName = (sp.names.filter(function(n) { return n.language.name === 'es'; })[0] || {}).name || ddCap(sp.name);
      var genus = (sp.genera.filter(function(n) { return n.language.name === 'es'; })[0] || {}).genus || '';
      forms.sort(function(a, b) { return (b.is_default ? 1 : 0) - (a.is_default ? 1 : 0); });
      function paint() {
        var p = forms[cur];
        var art = (p.sprites.other && p.sprites.other['official-artwork']) || {};
        var img = (shiny ? (art.front_shiny || p.sprites.front_shiny) : (art.front_default || p.sprites.front_default)) || p.sprites.front_default || '';
        var types = p.types.map(function(t) { return t.type.name; });
        Promise.all(types.map(ddTypeRel)).then(function(rels) {
          if (token !== ddToken) return;
          var mult = ddEffect(types, rels);
          var bst = 0, spe = 0;
          var stats = p.stats.map(function(x) {
            bst += x.base_stat; if (x.stat.name === 'speed') spe = x.base_stat;
            var pct = Math.min(100, Math.round(x.base_stat / 200 * 100));
            var col = x.base_stat >= 130 ? '#2f9e5b' : (x.base_stat >= 90 ? '#7cc04a' : (x.base_stat >= 60 ? '#e0b030' : '#e06a4f'));
            return '<div class="dd-stat"><span>' + (DD_STATS_ES[x.stat.name] || x.stat.name) + '</span><b>' + x.base_stat + '</b><span class="dd-bar"><i style="width:' + pct + '%;background:' + col + '"></i></span></div>';
          }).join('');
          var groups = [['x4', 4], ['x2', 2], ['x\u00bd', 0.5], ['x\u00bc', 0.25], ['x0', 0]].map(function(g) {
            var list = Object.keys(mult).filter(function(k) { return mult[k] === g[1]; });
            return list.length ? '<div class="dd-mult"><span class="dd-mult-label">' + g[0] + '</span>' + list.map(ddTypeChip).join('') + '</div>' : '';
          }).join('');
          var abil = p.abilities.map(function(a) { return '<span class="dd-chip dd-chip-static">' + ddCap(a.ability.name) + (a.is_hidden ? ' \u00b7 oculta' : '') + '</span>'; }).join('');
          var formChips = forms.length > 1 ? forms.map(function(f, i) { return '<button type="button" class="dd-chip' + (i === cur ? ' is-active' : '') + '" data-form="' + i + '">' + esc2(ddFormLabel(f.name, sp.name)) + '</button>'; }).join('') : '';
          ddBody.innerHTML =
            '<div class="dd-hero"><img class="dd-sprite" src="' + img + '" alt="' + esc2(esName) + '" referrerpolicy="no-referrer">' +
            '<div><span class="dd-num">' + formatNum(sp.id) + '</span><h2 class="dd-name">' + esc2(esName) + '</h2><div class="dd-types">' + types.map(ddTypeChip).join('') + '</div>' +
            '<p class="dd-genus">' + esc2(genus) + '</p></div></div>' +
            '<div class="dd-forms">' + formChips + '<button type="button" class="dd-chip' + (shiny ? ' is-active' : '') + '" data-shiny="1">' + ICO.sparkle + ' Shiny</button></div>' +
            (dexEntries.length ? '<h4 class="dd-h">Entrada de la Pok\u00e9dex</h4><div class="dd-quote"><p>\u201c' + esc2(dexEntries[fi % dexEntries.length].text) + '\u201d</p>' +
              '<div class="dd-quote-foot"><span class="dd-quote-ver">Pok\u00e9mon ' + esc2(dexEntries[fi % dexEntries.length].version) + (dexEntries[fi % dexEntries.length].es ? '' : ' \u00b7 en ingl\u00e9s') + '</span>' +
              (dexEntries.length > 1 ? '<button type="button" class="dd-chip" data-fact="1">Otra entrada \u203a</button>' : '') + '</div></div>' : '') +
            '<h4 class="dd-h">Estad\u00edsticas base</h4>' + stats +
            '<div class="dd-facts"><div class="dd-fact">Altura<b>' + (p.height / 10).toFixed(1).replace('.', ',') + ' m</b></div><div class="dd-fact">Peso<b>' + (p.weight / 10).toFixed(1).replace('.', ',') + ' kg</b></div></div>' +
            '<h4 class="dd-h">Habilidades</h4><div class="dd-forms">' + abil + '</div>' +
            '<h4 class="dd-h">Da\u00f1o recibido</h4>' + groups;
          ddTitle.textContent = esName;
        }).catch(function() { ddBody.innerHTML = '<p class="home-sub">No se pudo cargar la ficha. Comprueba tu conexi\u00f3n.</p>'; });
      }
      ddBody.onclick = function(e) {
        var b = e.target.closest && e.target.closest('button');
        if (!b) return;
        if (b.getAttribute('data-fact')) fi = (fi + 1) % dexEntries.length;
        else if (b.getAttribute('data-shiny')) shiny = !shiny;
        else if (b.getAttribute('data-form') !== null) cur = parseInt(b.getAttribute('data-form'), 10);
        else return;
        paint();
      };
      paint();
    }).catch(function() {
      if (token === ddToken) ddBody.innerHTML = '<p class="home-sub">No se pudo cargar la ficha. Comprueba tu conexi\u00f3n.</p>';
    });
  }
  function esc2(t) { return shareEscapeHtml(String(t)); }
  function closeDexDetail() {
    ddToken++;
    ddPopup.classList.remove('is-open');
    setTimeout(function() { ddPopup.hidden = true; }, 250);
  }
  document.getElementById('dex-detail-close').addEventListener('click', closeDexDetail);
  document.getElementById('dex-detail-backdrop').addEventListener('click', closeDexDetail);
  renderHome();


  loadPokemonTypesCache();
  loadCustomSections();
  seedDefaultCustomSections();
  // ================= VGC · Pokémon Champions =================
  // Datos: Pikalytics (páginas markdown /ai/pokedex/<formato>/<Pokémon>), vía fetch directo o proxies CORS.
  // Para una regulación nueva basta añadir una línea a VGC_REGS (si no, se intenta detectar sola).
  var VGC_REGS = [{ code: 'M-C', id: 'gen9championsvgc2026regmc', from: '2026-09-09', to: '2026-12-02' }];
  var VGC_BASE = 'https://www.pikalytics.com/ai/pokedex/';
  var VGC_PFX = 'vgcmeta_v1:';
  var VGC_TTL = 6 * 3600 * 1000;
  var VGC_TYPES = { Normal: 'Normal', Fire: 'Fuego', Water: 'Agua', Electric: 'Eléctrico', Grass: 'Planta', Ice: 'Hielo', Fighting: 'Lucha', Poison: 'Veneno', Ground: 'Tierra', Flying: 'Volador', Psychic: 'Psíquico', Bug: 'Bicho', Rock: 'Roca', Ghost: 'Fantasma', Dragon: 'Dragón', Dark: 'Siniestro', Steel: 'Acero', Fairy: 'Hada' };
  var VGC_SPEED = ['Tailwind', 'Trick Room', 'Icy Wind', 'Electroweb', 'Thunder Wave', 'Scary Face', 'String Shot', 'Sticky Web', 'Glare', 'Cotton Spore'];
  var VGC_SPREAD = ['Heat Wave', 'Earthquake', 'Rock Slide', 'Dazzling Gleam', 'Make It Rain', 'Muddy Water', 'Hyper Voice', 'Blizzard', 'Surf', 'Discharge', 'Snarl', 'Breaking Swipe', 'Eruption', 'Water Spout', 'Origin Pulse', 'Precipice Blades', 'Sludge Wave', 'Lava Plume', 'Boomburst', 'Bulldoze', 'Icy Wind', 'Electroweb'];
  var VGC_FIELD = ['Drought', 'Drizzle', 'Sand Stream', 'Snow Warning', 'Electric Surge', 'Grassy Surge', 'Psychic Surge', 'Misty Surge', 'Orichalcum Pulse', 'Hadron Engine'];
  var VGC_STATS = ['PS', 'Ataque', 'Defensa', 'At. Esp.', 'Def. Esp.', 'Velocidad'];
  var VGC_STATS_S = ['PS', 'Atq', 'Def', 'AtE', 'DfE', 'Vel'];
  var VGC_NAT = { Hardy: 'Fuerte', Lonely: 'Huraña', Brave: 'Audaz', Adamant: 'Firme', Naughty: 'Pícara', Bold: 'Osada', Docile: 'Dócil', Relaxed: 'Plácida', Impish: 'Agitada', Lax: 'Floja', Timid: 'Miedosa', Hasty: 'Activa', Serious: 'Seria', Jolly: 'Alegre', Naive: 'Ingenua', Modest: 'Modesta', Mild: 'Afable', Quiet: 'Mansa', Bashful: 'Tímida', Rash: 'Alocada', Calm: 'Serena', Gentle: 'Amable', Sassy: 'Grosera', Careful: 'Cauta', Quirky: 'Rara' };
  var VGC_ES_PFX = 'vgcmeta_es_v1:';
  var vgcEsMem = {}, vgcEsMiss = {};
  var vgc = { reg: null, index: null, ready: null, token: 0, mons: {}, dexMap: null, dexN: -1, entered: false, last: null, picks: [], baseMsg: '' };
  var vgcEls = {
    name: document.getElementById('vgc-reg-name'), sub: document.getElementById('vgc-reg-sub'),
    search: document.getElementById('vgc-search'), sugg: document.getElementById('vgc-suggestions'),
    chips: document.getElementById('vgc-chips'), result: document.getElementById('vgc-result'),
    refresh: document.getElementById('vgc-refresh')
  };

  function vgcEsc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function vgcFmt(n, d) { return n == null ? '–' : n.toLocaleString('es-ES', { maximumFractionDigits: d == null ? 1 : d }); }
  function vgcAvg(a) { return a.length ? a.reduce(function(x, y) { return x + y; }, 0) / a.length : 0; }
  function vgcClamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
  function vgcBase(n) { return String(n).replace(/-Mega(-[XYZ])?$/, ''); }
  function vgcSpecies(n) { return vgcBase(n).split('-')[0].toLowerCase(); }
  function vgcIsMega(n) { return /ite( [XYZ])?$/.test(n) && n !== 'Eviolite'; }

  // ---------- Red + caché ----------
  function vgcCacheGet(k) { try { var r = localStorage.getItem(VGC_PFX + k); return r ? JSON.parse(r) : null; } catch (e) { return null; } }
  function vgcCacheSet(k, v) {
    try { localStorage.setItem(VGC_PFX + k, JSON.stringify({ t: Date.now(), v: v })); }
    catch (e) { vgcCacheClear(); }
  }
  function vgcCacheClear() {
    try { Object.keys(localStorage).forEach(function(x) { if (x.indexOf(VGC_PFX) === 0) localStorage.removeItem(x); }); } catch (e) {}
  }
  function vgcValid(t, mark) { return typeof t === 'string' && t.length > 200 && t.indexOf(mark || 'Pikalytics') !== -1; }
  function vgcFetchText(url, mark) {
    return fetch(url, { signal: AbortSignal.timeout ? AbortSignal.timeout(6000) : undefined })
      .then(function(res) {
        if (res.status === 404) { var e = new Error('404'); e.notFound = true; throw e; }
        if (!res.ok) throw new Error('http');
        return res.text();
      })
      .then(function(t) { if (!vgcValid(t, mark)) throw new Error('invalid'); return t; })
      .catch(function(err) {
        if (err && err.notFound) throw err;
        return fetchViaProxies(url).then(function(res) { return res.text(); }).then(function(t) {
          if (!vgcValid(t, mark)) throw new Error('invalid');
          return t;
        });
      });
  }
  // Devuelve el texto (de caché si es reciente; si la red falla, aunque esté caducado).
  function vgcGetText(url, key) {
    var c = vgcCacheGet(key);
    if (c && Date.now() - c.t < VGC_TTL) return Promise.resolve(c.v);
    return vgcFetchText(url).then(function(t) { vgcCacheSet(key, t); return t; }, function(err) {
      if (c) return c.v;
      throw err;
    });
  }

  // ---------- Parseo del markdown de Pikalytics ----------
  function vgcList(md, title) {
    var i = md.indexOf('## ' + title);
    if (i < 0) return [];
    var rest = md.slice(i + 3 + title.length), j = rest.search(/\n## |\n---/);
    var block = j < 0 ? rest : rest.slice(0, j), out = [], re = /-\s*\*\*(.+?)\*\*:\s*([\d.]+)%/g, m;
    while ((m = re.exec(block))) out.push({ name: m[1], pct: parseFloat(m[2]) });
    return out;
  }
  function vgcDef(md, label) {
    var m = md.match(new RegExp('\\*\\*' + label + '\\*\\*\\s*\\|\\s*([^|\\n]+)\\|')), out = {}, re = /([A-Za-z]+) \(([\d/]+)x\)/g, x;
    if (!m) return out;
    while ((x = re.exec(m[1]))) { var p = x[2].split('/'); out[x[1]] = p.length === 2 ? Number(p[0]) / Number(p[1]) : Number(p[0]); }
    return out;
  }
  function vgcParsePage(md) {
    function g(re) { var m = md.match(re); return m ? m[1] : null; }
    var rec = md.match(/\*\*Record\*\*\s*\|\s*(\d+)-(\d+)/), u = g(/\*\*Usage\*\*\s*\|\s*([\d.]+)%/), w = g(/\*\*Win Rate\*\*\s*\|\s*([\d.]+)%/), mult = {};
    ['Weak To', 'Resists', 'Immune To'].forEach(function(l) { var d = vgcDef(md, l); for (var k in d) mult[k] = d[k]; });
    return {
      usage: u == null ? null : parseFloat(u), wr: w == null ? null : parseFloat(w),
      wins: rec ? +rec[1] : 0, losses: rec ? +rec[2] : 0, date: g(/\*\*Data Date\*\*\s*\|\s*([0-9-]+)/) || '',
      moves: vgcList(md, 'Common Moves'), abilities: vgcList(md, 'Common Abilities'),
      items: vgcList(md, 'Common Items'), mates: vgcList(md, 'Common Teammates'), mult: mult
    };
  }
  function vgcParseIndex(md) {
    var top = [], m, re = /\|\s*(\d+)\s*\|\s*\*\*([^*|]+)\*\*\s*\|\s*([\d.]+)%\s*\|\s*([\d.]+)%\s*\|\s*(\d+)-(\d+)\s*\|/g;
    while ((m = re.exec(md))) top.push({ name: m[2].trim(), usage: parseFloat(m[3]), wr: parseFloat(m[4]), wins: +m[5], losses: +m[6] });
    var groups = [], a = md.indexOf('## Common Team Cores'), b = md.indexOf('## Recent Top Teams');
    if (a >= 0) {
      var cs = md.slice(a, b > a ? b : undefined), cre = /\|\s*\d+\s*\|\s*([^|]+,[^|]+)\|\s*\d+\s*\|\s*[\d.]+%\s*\|/g;
      while ((m = cre.exec(cs))) groups.push(m[1].split(',').map(function(s) { return s.trim(); }));
    }
    if (b >= 0) {
      var ts = md.slice(b), e = ts.indexOf('\n## ', 5), tre = /\|\s*\d+\s*\|[^|]+\|[^|]+\|[^|]+\|\s*([^|]+)\|/g;
      if (e > 0) ts = ts.slice(0, e);
      while ((m = tre.exec(ts))) groups.push(m[1].split(',').map(function(s) { return s.trim(); }));
    }
    return { top: top, groups: groups, teams: vgcParseTeams(md), date: (md.match(/\*\*Data Date\*\*:\s*([0-9-]+)/) || [])[1] || '' };
  }

  function vgcParseTeams(md) {
    var b = md.indexOf('## Recent Top Teams'), teams = [];
    if (b < 0) return teams;
    var ts = md.slice(b), e = ts.indexOf('\n## ', 5);
    if (e > 0) ts = ts.slice(0, e);
    ts.split('\n').forEach(function(line) {
      if (line.charAt(0) !== '|') return;
      var cells = line.split('|').slice(1, -1).map(function(c) { return c.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*\*/g, '').trim(); });
      if (cells.length < 3 || !/^\d+$/.test(cells[0])) return;
      var ti = -1, i;
      for (i = 1; i < cells.length; i++) { if ((cells[i].match(/,/g) || []).length >= 4) { ti = i; break; } }
      if (ti < 0) return;
      var mons = cells[ti].split(',').map(function(x) { return x.trim(); }).filter(Boolean), rec = '', rest = [];
      cells.forEach(function(c, j) {
        if (j === 0 || j === ti || !c) return;
        if (/^\d+\s*-\s*\d+(\s*-\s*\d+)?$/.test(c)) rec = c;
        else if (!/^#?\d+$/.test(c)) rest.push(c);
      });
      rest.sort(function(x, y) { return y.length - x.length; });
      teams.push({ mons: mons.slice(0, 6), record: rec, event: rest[0] || '', player: rest[1] || '' });
    });
    return teams;
  }

  // ---------- Regulación vigente ----------
  function vgcRegFromId(id) {
    var m = id.match(/reg([a-z0-9]+)$/), raw = m ? m[1] : id;
    return { code: /^m[a-z]$/.test(raw) ? 'M-' + raw.charAt(1).toUpperCase() : raw.toUpperCase(), id: id, from: null, to: null, outdated: false };
  }
  function vgcDiscoverReg() {
    return vgcGetText('https://www.pikalytics.com/', '__home').then(function(html) {
      var found = (html.match(/gen9championsvgc\d{4}reg[a-z0-9]+/g) || []).filter(function(x, i, a) { return a.indexOf(x) === i; }).sort().reverse();
      function next(i) {
        if (i >= found.length || i >= 3) return Promise.resolve(null);
        return vgcGetText(VGC_BASE + found[i], found[i] + ':__index').then(function(md) {
          return vgcParseIndex(md).top.length >= 5 ? vgcRegFromId(found[i]) : next(i + 1);
        }, function() { return next(i + 1); });
      }
      return next(0);
    });
  }
  function vgcResolveReg() {
    var now = Date.now(), i;
    for (i = 0; i < VGC_REGS.length; i++) {
      var r = VGC_REGS[i];
      if (now >= Date.parse(r.from + 'T02:00:00Z') && now < Date.parse(r.to + 'T02:00:00Z')) return Promise.resolve({ code: r.code, id: r.id, from: r.from, to: r.to, outdated: false });
    }
    var last = VGC_REGS[0], stale = { code: last.code, id: last.id, from: last.from, to: last.to, outdated: true };
    return vgcDiscoverReg().then(function(f) { return f || stale; }, function() { return stale; });
  }
  function vgcEnsureReady() {
    if (vgc.ready) return vgc.ready;
    vgc.ready = vgcResolveReg().then(function(reg) {
      vgc.reg = reg;
      return vgcGetText(VGC_BASE + reg.id, reg.id + ':__index').then(function(md) {
        var idx = vgcParseIndex(md);
        if (idx.top.length < 5) throw new Error('index');
        vgc.index = idx;
        return idx;
      });
    });
    vgc.ready.catch(function() { vgc.ready = null; });
    return vgc.ready;
  }
  function vgcDate(s) { return new Date(s + 'T12:00:00Z').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }); }
  function vgcRenderReg() {
    var r = vgc.reg;
    if (!r) return;
    vgcEls.name.textContent = 'Regulación ' + r.code;
    var s = r.from ? 'Del ' + vgcDate(r.from) + ' al ' + vgcDate(r.to) + '. ' : 'Detectada automáticamente. ';
    s += 'Datos de Pikalytics (ladder y torneos).';
    vgcEls.sub.className = 'vgc-sub';
    vgcEls.sub.textContent = s;
    if (r.outdated) {
      vgcEls.sub.className = 'vgc-sub vgc-warn';
      vgcEls.sub.textContent = 'Esta regulación ya habría terminado y no he podido detectar la nueva: los datos pueden estar desfasados.';
    }
  }

  // ---------- Pokémon: id de Pokédex y sprites ----------
  function vgcDexId(name) {
    if (!vgc.dexMap || vgc.dexN !== allPokemonList.length) {
      vgc.dexMap = {}; vgc.dexN = allPokemonList.length;
      allPokemonList.forEach(function(p) { vgc.dexMap[p.name] = p.id; });
    }
    var n = vgcBase(name).toLowerCase();
    while (n) {
      if (vgc.dexMap[n]) return vgc.dexMap[n];
      var i = n.lastIndexOf('-');
      if (i < 0) break;
      n = n.slice(0, i);
    }
    return null;
  }
  function vgcSprite(name, big) {
    var id = vgcDexId(name);
    if (!id) return '<span class="vgc-noimg"></span>';
    return '<img class="' + (big ? 'vgc-art' : 'vgc-spr') + '" src="' + (big ? officialArtUrl(id) : basicSpriteUrl(id)) + '" alt="" loading="lazy" onerror="this.style.visibility=\'hidden\'">';
  }
  function vgcFromDex(p) { return p.name.split('-').map(function(w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join('-'); }

  // ---------- Carga de Pokémon ----------
  function vgcLoadMon(name) {
    if (vgc.mons[name] !== undefined) return Promise.resolve(vgc.mons[name]);
    return vgcGetText(VGC_BASE + vgc.reg.id + '/' + encodeURIComponent(name), vgc.reg.id + ':' + name).then(function(md) {
      var m = vgcParsePage(md);
      m.name = name;
      if (!m.moves.length && m.usage == null) m = null;
      vgc.mons[name] = m;
      return m;
    }, function() { return null; });
  }
  function vgcLoadMonFallback(name) {
    return vgcLoadMon(name).then(function(m) {
      if (m || name.indexOf('-') !== -1) return m;
      return Promise.all(['Hisui', 'Alola', 'Galar', 'Paldea'].map(function(f) { return vgcLoadMon(name + '-' + f); })).then(function(r) {
        for (var i = 0; i < r.length; i++) if (r[i]) return r[i];
        return null;
      });
    });
  }
  function vgcLoadMany(names, limit, tick) {
    var out = new Array(names.length), next = 0;
    function worker() {
      if (next >= names.length) return Promise.resolve();
      var i = next++;
      return vgcLoadMon(names[i]).then(function(m) { out[i] = m; tick(); return worker(); });
    }
    var ws = [], k;
    for (k = 0; k < Math.min(limit, names.length); k++) ws.push(worker());
    return Promise.all(ws).then(function() { return out; });
  }

  // ---------- Candidatos, sets y puntuación ----------
  function vgcPool(mains) {
    var idx = vgc.index, keys = mains.map(function(m) { return vgcSpecies(m.name); }), w = {};
    function add(n, x) { n = vgcBase(n); if (keys.indexOf(vgcSpecies(n)) < 0) w[n] = (w[n] || 0) + x; }
    mains.forEach(function(main) {
      var key = vgcSpecies(main.name);
      main.mates.forEach(function(m) { add(m.name, m.pct / 50); });
      idx.groups.forEach(function(g) {
        if (g.some(function(n) { return vgcSpecies(n) === key; })) g.forEach(function(n) { add(n, 0.3); });
      });
    });
    var cap = 8 + mains.length;
    var list = Object.keys(w).sort(function(a, b) { return w[b] - w[a]; }).slice(0, cap);
    idx.top.slice(0, 14).forEach(function(t) { if (list.length < cap && list.indexOf(t.name) < 0 && keys.indexOf(vgcSpecies(t.name)) < 0) list.push(t.name); });
    return list;
  }
  function vgcBuildSets(mons, nm) {
    nm = nm || 1;
    var used = {}, mega = false, conflicts = 0, sets = [];
    mons.map(function(m, i) { return i; }).sort(function(a, b) {
      var fa = a < nm, fb = b < nm;
      if (fa !== fb) return fa ? -1 : 1;
      if (fa) return a - b;
      return (mons[b].usage || 0) - (mons[a].usage || 0);
    }).forEach(function(i) {
      var m = mons[i], item = null, k;
      for (k = 0; k < m.items.length; k++) {
        var it = m.items[k];
        if (used[it.name] || (vgcIsMega(it.name) && mega)) continue;
        item = it; break;
      }
      if (m.items.length && m.items[0].pct >= 50 && (!item || item.name !== m.items[0].name)) conflicts++;
      if (item) { used[item.name] = 1; if (vgcIsMega(item.name)) mega = true; }
      sets[i] = { mon: m, item: item, ability: m.abilities[0] || null, moves: m.moves.slice(0, 4) };
    });
    return { sets: sets, conflicts: conflicts };
  }
  function vgcRoles(sets) {
    var r = { fake: 0, speed: 0, redir: 0, intim: 0, spread: 0, field: 0, mega: 0 };
    sets.forEach(function(s) {
      var mv = s.moves.map(function(x) { return x.name; }), ab = s.ability ? s.ability.name : '';
      if (mv.indexOf('Fake Out') >= 0) r.fake++;
      if (mv.some(function(x) { return VGC_SPEED.indexOf(x) >= 0; })) r.speed++;
      if (mv.indexOf('Follow Me') >= 0 || mv.indexOf('Rage Powder') >= 0) r.redir++;
      if (ab === 'Intimidate') r.intim++;
      if (mv.some(function(x) { return VGC_SPREAD.indexOf(x) >= 0; })) r.spread++;
      if (VGC_FIELD.indexOf(ab) >= 0) r.field++;
      if (s.item && vgcIsMega(s.item.name)) r.mega++;
    });
    return r;
  }
  function vgcDefense(sets) {
    var pen = 0, gaps = [];
    Object.keys(VGC_TYPES).forEach(function(t) {
      var w = 0, r = 0;
      sets.forEach(function(s) {
        var x = s.mon.mult[t];
        if (x == null) return;
        if (x > 1) w += x >= 4 ? 1.5 : 1; else if (x < 1) r += x === 0 ? 1.5 : 1;
      });
      if (w >= 3 && w - r >= 2) { pen += 2.5 + (w - 3) * 1.5; gaps.push({ t: t, n: Math.round(w) }); }
      else if (w >= 2 && w - r >= 2) { pen += 1; gaps.push({ t: t, n: Math.round(w) }); }
    });
    return { pts: Math.max(0, 20 - pen), gaps: gaps };
  }
  function vgcScoreTeam(mons, nm) {
    var b = vgcBuildSets(mons, nm), sets = b.sets;
    var wr = vgcAvg(mons.map(function(m) { return (m.wins + 50) / (m.wins + m.losses + 100) * 100; }));
    var perf = vgcClamp((wr - 47) / 6, 0, 1) * 30;
    var pres = vgcAvg(mons.map(function(m) { return Math.min(1, Math.log(1 + (m.usage || 0)) / Math.log(26)); })) * 15;
    var names = mons.map(function(m) { return vgcBase(m.name); }), links = 0;
    mons.forEach(function(m, i) {
      m.mates.forEach(function(x) { var n = vgcBase(x.name); if (n !== names[i] && names.indexOf(n) >= 0) links++; });
    });
    var syn = Math.min(1, links / 12) * 15, def = vgcDefense(sets), roles = vgcRoles(sets);
    var rp = (roles.fake ? 4 : 0) + (roles.speed >= 2 ? 5 : roles.speed ? 3.5 : 0) + (roles.redir || roles.intim ? 3 : 0) +
      (roles.spread >= 2 ? 3 : roles.spread ? 1.5 : 0) + (roles.field ? 2 : 0) + (roles.mega ? 3 : 0);
    var pen = b.conflicts * 6, games = vgcAvg(mons.map(function(m) { return m.wins + m.losses; }));
    return {
      score: Math.round(vgcClamp(perf + pres + syn + def.pts + rp - pen, 0, 100)), nm: nm || 1, sets: sets, roles: roles, gaps: def.gaps, wr: wr, games: games,
      parts: [['Rendimiento (win rate)', perf, 30], ['Presencia en el meta', pres, 15], ['Sinergia entre miembros', syn, 15], ['Equilibrio defensivo', def.pts, 20], ['Roles del equipo', rp, 20]],
      pen: pen
    };
  }
  function vgcBestTeam(mains, cands) {
    var best = null, need = Math.min(6 - mains.length, cands.length);
    var mk = mains.map(function(m) { return vgcSpecies(m.name); });
    function rec(start, chosen) {
      if (chosen.length === need) {
        var t = vgcScoreTeam(mains.concat(chosen), mains.length);
        if (!best || t.score > best.score) best = t;
        return;
      }
      for (var i = start; i < cands.length; i++) {
        var key = vgcSpecies(cands[i].name);
        if (mk.indexOf(key) >= 0) continue;
        if (chosen.some(function(c) { return vgcSpecies(c.name) === key; })) continue;
        chosen.push(cands[i]); rec(i + 1, chosen); chosen.pop();
      }
    }
    rec(0, []);
    return best;
  }

  // ---------- Nombres en castellano (PokéAPI, caché permanente) ----------
  function vgcSlug(n) { return String(n).toLowerCase().replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function vgcEsGet(kind, name) {
    var k = kind + ':' + vgcSlug(name);
    if (vgcEsMem[k]) return vgcEsMem[k];
    try { var v = localStorage.getItem(VGC_ES_PFX + k); if (v) { vgcEsMem[k] = v; return v; } } catch (e) {}
    return null;
  }
  function vgcEs(kind, name) { return vgcEsGet(kind, name) || name; }
  function vgcEsFetch(kind, name) {
    var k = kind + ':' + vgcSlug(name);
    if (vgcEsGet(kind, name) || vgcEsMiss[k]) return Promise.resolve();
    return fetch('https://pokeapi.co/api/v2/' + kind + '/' + vgcSlug(name) + '/', { signal: AbortSignal.timeout ? AbortSignal.timeout(6000) : undefined })
      .then(function(r) { return r.ok ? r.json() : null; })
      .then(function(j) {
        var n = j && (j.names || []).filter(function(x) { return x.language && x.language.name === 'es'; })[0];
        if (!n) { vgcEsMiss[k] = 1; return; }
        vgcEsMem[k] = n.name;
        try { localStorage.setItem(VGC_ES_PFX + k, n.name); } catch (e) {}
      })
      .catch(function() { vgcEsMiss[k] = 1; });
  }
  function vgcEsPrefetch(sets) {
    var jobs = [], seen = {};
    function add(kind, name) { var k = kind + name; if (name && !seen[k]) { seen[k] = 1; jobs.push([kind, name]); } }
    sets.forEach(function(s) {
      s.moves.forEach(function(m) { add('move', m.name); });
      if (s.ability) add('ability', s.ability.name);
      if (s.item) add('item', s.item.name);
    });
    var next = 0;
    function worker() {
      if (next >= jobs.length) return Promise.resolve();
      var j = jobs[next++];
      return vgcEsFetch(j[0], j[1]).then(worker);
    }
    return Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
  }
  function vgcNat(n) { return VGC_NAT[n] || n; }

  // ---------- Puntos de estadística (ladder de dobles de Pokémon Zone) ----------
  function vgcPzSlugs(name) {
    var parts = vgcBase(name).split('-'), sp = parts[0].toLowerCase(), form = parts.slice(1).join('-').toLowerCase(), out = [];
    var map = { hisui: 'hisuian-form', alola: 'alolan-form', galar: 'galarian-form', paldea: 'paldean-form', f: 'female', m: 'male' };
    if (!form) return [sp];
    if (sp === 'rotom') out.push('rotom-' + form + '-rotom');
    if (map[form]) out.push(sp + '-' + map[form]);
    out.push(sp + '-' + form);
    out.push(sp);
    return out;
  }
  function vgcParseSpread(html) {
    var doc = new DOMParser().parseFromString(html, 'text/html'), rows = [], tables = doc.querySelectorAll('table'), i, j;
    for (i = 0; i < tables.length; i++) {
      var head = tables[i].querySelector('tr'), h = head ? head.textContent.replace(/\s+/g, ' ') : '';
      if (/HP/.test(h) && /Atk/.test(h) && /Spe/.test(h) && /Use/i.test(h)) {
        var trs = tables[i].querySelectorAll('tr');
        for (j = 1; j < trs.length; j++) {
          var td = trs[j].querySelectorAll('td');
          if (td.length < 7) continue;
          var v = Array.prototype.map.call(td, function(c) { return c.textContent.trim(); });
          var sp = v.slice(1, 7).map(function(x) { var n = parseInt(x, 10); return isNaN(n) ? 0 : Math.min(32, n); });
          if (sp.reduce(function(a, b) { return a + b; }, 0) > 0) rows.push({ pct: parseFloat(v[0]) || 0, sp: sp });
        }
        break;
      }
    }
    var nm = (doc.body ? doc.body.textContent : '').match(/Stat Alignment:\s*\d+%\s*([A-Za-z]+)/);
    return { rows: rows.slice(0, 3), nature: nm ? nm[1] : null };
  }
  function vgcLoadSpread(name) {
    var key = 'sp:' + name, c = vgcCacheGet(key);
    if (c && Date.now() - c.t < VGC_TTL) return Promise.resolve(c.v);
    var cands = vgcPzSlugs(name);
    function tryAt(i) {
      if (i >= cands.length) return Promise.resolve(null);
      return vgcFetchText('https://www.pokemon-zone.com/champions/pokemon/' + cands[i] + '/', 'Zone').then(function(html) {
        var d = vgcParseSpread(html);
        return d.rows.length ? d : tryAt(i + 1);
      }, function() { return tryAt(i + 1); });
    }
    return tryAt(0).then(function(d) { if (d) vgcCacheSet(key, d); return d || (c ? c.v : null); });
  }
  function vgcLoadSpreads(names) {
    var out = {}, next = 0;
    function worker() {
      if (next >= names.length) return Promise.resolve();
      var n = names[next++];
      return vgcLoadSpread(n).then(function(d) { out[n] = d; return worker(); });
    }
    return Promise.all([worker(), worker(), worker()]).then(function() { return out; });
  }

  // ---------- Pintado ----------
  function vgcSay(html) { vgcEls.result.innerHTML = '<div class="vgc-card vgc-say">' + html + '</div>'; }
  function vgcRenderChips() {
    vgcEls.chips.innerHTML = vgc.index.top.slice(0, 14).map(function(t) {
      return '<button type="button" class="vgc-chip" data-vgc-pick="' + vgcEsc(t.name) + '">' + vgcSprite(t.name) + vgcEsc(t.name) + ' <small>' + vgcFmt(t.usage, 0) + '%</small></button>';
    }).join('');
    vgcRenderTop(!vgc.last);
  }
  function vgcRenderTop(open) {
    var el = document.getElementById('vgc-top');
    if (!el || !vgc.index) return;
    var allTeams = vgc.index.teams || [];
    if (!allTeams.length) { el.innerHTML = ''; return; }
    var off = vgc.teamOff || 0;
    if (off >= allTeams.length) off = 0;
    var teams = allTeams.slice(off, off + 5);
    var h = '<details class="vgc-card vgc-top-card"' + (open ? ' open' : '') + '><summary><p class="vgc-h3">Equipos del meta</p></summary>' +
      '<p class="vgc-sub" style="margin:8px 0 4px">Equipos reales de torneos recientes, ordenados por resultados (puestos ' + (off + 1) + '\u2013' + (off + teams.length) + ' de ' + allTeams.length + '). Toca un Pokémon para ver su set y un equipo recomendado.</p>';
    teams.forEach(function(t, k) {
      var i = off + k;
      var who = t.player || t.event || 'Equipo de torneo';
      var meta = [t.record ? 'Récord ' + t.record : '', t.player ? t.event : ''].filter(Boolean).join(' · ');
      h += '<div class="vgc-team"><div class="vgc-team-head"><span class="vgc-team-rank">' + (i + 1) + '</span><div><p class="vgc-team-who">' + vgcEsc(who) + '</p>' +
        (meta ? '<p class="vgc-team-meta">' + vgcEsc(meta) + '</p>' : '') + '</div></div><div class="vgc-team-mons">' +
        t.mons.map(function(n) {
          return '<button type="button" class="vgc-chip" data-vgc-pick="' + vgcEsc(n) + '">' + vgcSprite(n) + vgcEsc(vgcBase(n)) + (/-Mega/.test(n) ? ' <small>Mega</small>' : '') + '</button>';
        }).join('') + '</div>' +
        '<button type="button" class="vgc-ai-btn is-ghost" data-vgc-sets="' + i + '">' + (vgc.teamHtml && vgc.teamHtml[i] ? 'Ocultar sets completos' : 'Ver sets completos (ataques y puntos)') + '</button>' +
        '<div id="vgc-team-sets-' + i + '">' + ((vgc.teamHtml && vgc.teamHtml[i]) || '') + '</div></div>';
    });
    if (allTeams.length > 5) h += '<button type="button" class="vgc-ai-btn" data-vgc-more="1">Ver otros equipos (' + (Math.floor(off / 5) + 1) + '/' + Math.ceil(allTeams.length / 5) + ')</button>';
    h += '<p class="vgc-note">Datos de Pikalytics (resultados de torneos). Úsalo como referencia de lo que se lleva ahora, no como receta cerrada.</p></details>';
    el.innerHTML = h;
  }

  // ---------- Sets completos de un equipo del Top 5 ----------
  // Pikalytics solo publica qué Pokémon llevó cada jugador, no su set exacto. Se reconstruye con
  // el set MÁS USADO de cada Pokémon (objeto, habilidad, ataques) y el reparto de puntos más usado.
  function vgcTeamBuildSets(names, mons) {
    var used = {};
    return mons.map(function(m, i) {
      if (!m) return null;
      var wantMega = /-Mega/.test(names[i]), item = null, k;
      for (k = 0; k < m.items.length; k++) {
        var it = m.items[k];
        if (wantMega ? !vgcIsMega(it.name) : (vgcIsMega(it.name) || used[it.name])) continue;
        item = it; break;
      }
      if (!item && !wantMega) item = m.items.filter(function(x) { return !used[x.name]; })[0] || null;
      if (item) used[item.name] = 1;
      return { mon: m, item: item, ability: m.abilities[0] || null, moves: m.moves.slice(0, 4), mega: wantMega };
    });
  }
  function vgcTeamSetsHtml(names, sets, spr) {
    var html = '';
    sets.forEach(function(s, i) {
      var shown = vgcBase(names[i]);
      if (!s) {
        html += '<div class="vgc-kv"><span>' + vgcEsc(shown) + '</span><span>Sin datos en esta regulación</span></div>';
        return;
      }
      var d = spr[vgcBase(names[i])], r = d && d.rows.length ? d.rows[0] : null;
      var item = s.item ? vgcEs('item', s.item.name) : 'sin datos', ab = s.ability ? vgcEs('ability', s.ability.name) : 'sin datos';
      var moves = s.moves.map(function(m) { return vgcEs('move', m.name); });
      var pts = r ? vgcSpLine(r.sp) : 'sin datos', nat = d && d.nature ? vgcNat(d.nature) : '';
      html += '<div class="vgc-kv" style="align-items:center"><span style="display:flex;align-items:center;gap:6px;color:var(--text)">' + vgcSprite(names[i]) + '<b>' + vgcEsc(shown) + '</b>' + (s.mega ? '<span class="vgc-mega">MEGA</span>' : '') + '</span>' +
        '<span>' + vgcEsc(item) + '</span></div>' +
        '<div class="vgc-kv"><span>Habilidad</span><span>' + vgcEsc(ab) + '</span></div>' +
        '<div class="vgc-moves">' + moves.map(function(m) { return '<div class="vgc-move"><span>' + vgcEsc(m) + '</span></div>'; }).join('') + '</div>' +
        '<p class="vgc-note"><span class="vgc-pts">Puntos: ' + vgcEsc(pts) + '</span>' + (nat ? ' · ' + vgcEsc(nat) : '') + '</p>';
    });
    return { html: html };
  }
  function vgcTeamSetsToggle(i) {
    var box = document.getElementById('vgc-team-sets-' + i), btn = document.querySelector('[data-vgc-sets="' + i + '"]');
    var team = vgc.index && vgc.index.teams[i];
    if (!box || !team) return;
    vgc.teamHtml = vgc.teamHtml || {};
    if (vgc.teamHtml[i]) { delete vgc.teamHtml[i]; box.innerHTML = ''; btn.textContent = 'Ver sets completos (ataques y puntos)'; return; }
    var names = team.mons.slice(0, 6), base = names.map(vgcBase);
    btn.disabled = true;
    box.innerHTML = '<p class="vgc-say"><span class="vgc-spin"></span>Cargando sets del equipo…</p>';
    Promise.all(base.map(function(n) { return vgcLoadMonFallback(n); })).then(function(mons) {
      var sets = vgcTeamBuildSets(names, mons);
      return Promise.all([vgcLoadSpreads(base), vgcEsPrefetch(sets.filter(Boolean))]).then(function(res) {
        var out = vgcTeamSetsHtml(names, sets, res[0]);
        vgc.teamHtml[i] = out.html +
          '<p class="vgc-note">Ojo: es el set <b>más usado</b> de cada Pokémon (Pikalytics y Pokémon Zone), no el set exacto que llevó el jugador. Para probarlo, usa estos datos como punto de partida.</p>';
        box.innerHTML = vgc.teamHtml[i];
        btn.textContent = 'Ocultar sets completos';
        btn.disabled = false;
      });
    }).catch(function() {
      box.innerHTML = '<p class="vgc-sub vgc-warn">No he podido cargar los sets. Comprueba la conexión e inténtalo de nuevo.</p>';
      btn.disabled = false;
    });
  }
  function vgcVerdict(s) {
    return s >= 80 ? ['Élite', '#30b36b'] : s >= 66 ? ['Muy competitivo', '#30b36b'] : s >= 52 ? ['Competitivo', '#e0a526'] : s >= 38 ? ['Jugable, con riesgos', '#e8782a'] : ['Poco competitivo', '#e5484d'];
  }
  function vgcRoleTags(r) {
    function t(ok, txt) { return '<span class="vgc-tag ' + (ok ? 'ok' : 'bad') + '">' + (ok ? ICO.tick : ICO.cross) + ' ' + txt + '</span>'; }
    return t(r.fake, 'Fake Out') + t(r.speed, 'Control de velocidad') + t(r.redir || r.intim, 'Redirección / Intimidación') + t(r.spread, 'Daño en área') + t(r.field, 'Clima / terreno') + t(r.mega, 'Mega Evolución');
  }
  function vgcSpLine(sp) { return sp.map(function(x, i) { return x ? x + ' ' + VGC_STATS_S[i] : ''; }).filter(Boolean).join(' · '); }
  function vgcSpHtml(d) {
    if (!d || !d.rows.length) return '<p class="vgc-note">Reparto de puntos: sin datos para este Pokémon.</p>';
    var r = d.rows[0], tot = r.sp.reduce(function(x, y) { return x + y; }, 0);
    var o = '<p class="vgc-label" style="margin-top:14px">Puntos de estadística · reparto más usado (' + vgcFmt(r.pct) + ' %)</p><div class="vgc-sp">';
    r.sp.forEach(function(x, i) { o += '<div class="vgc-sp-row"><span>' + VGC_STATS[i] + '</span><div class="vgc-bar"><i style="width:' + (x / 32 * 100).toFixed(0) + '%"></i></div><b>' + x + '</b></div>'; });
    o += '</div><div class="vgc-kv"><span>Total</span><span>' + tot + ' / 66 (máx. 32 por stat)</span></div>';
    if (d.nature) o += '<div class="vgc-kv"><span>Alineación (naturaleza)</span><span>' + vgcEsc(vgcNat(d.nature)) + '</span></div>';
    if (d.rows.length > 1) o += '<p class="vgc-note">Otros repartos frecuentes: ' + d.rows.slice(1).map(function(x) { return vgcSpLine(x.sp) + ' (' + vgcFmt(x.pct) + ' %)'; }).join(' · ') + '</p>';
    return o;
  }
  function vgcRender(mains, team, spr) {
    var main = mains[0], v = vgcVerdict(team.score), C = 2 * Math.PI * 38, h = '';
    function mv(m) { return vgcEsc(vgcEs('move', m.name)); }
    function setCard(s0, title, note) {
      return '<div class="vgc-card"><p class="vgc-h3">' + title + '</p>' +
        '<div class="vgc-kv"><span>Habilidad</span><span>' + (s0.ability ? vgcEsc(vgcEs('ability', s0.ability.name)) + ' (' + vgcFmt(s0.ability.pct, 0) + '%)' : '–') + '</span></div>' +
        '<div class="vgc-kv"><span>Objeto</span><span>' + (s0.item ? vgcEsc(vgcEs('item', s0.item.name)) + ' (' + vgcFmt(s0.item.pct, 0) + '%)' : '–') + '</span></div>' +
        '<div class="vgc-moves">' + s0.moves.map(function(m) { return '<div class="vgc-move"><span>' + mv(m) + '</span><small>' + vgcFmt(m.pct, 0) + '%</small></div>'; }).join('') + '</div>' +
        vgcSpHtml(spr[s0.mon.name]) +
        (note ? '<p class="vgc-note">Movimientos, objeto y habilidad: los más usados en la regulación actual (Pikalytics). Puntos y alineación: ladder de dobles y torneos de Pokémon Zone.</p>' : '') + '</div>';
    }
    if (mains.length === 1) {
      var forms = vgc.index.top.filter(function(t) { return vgcSpecies(t.name) === vgcSpecies(main.name) && t.name !== main.name; });
      h += '<div class="vgc-card"><div class="vgc-hero">' + vgcSprite(main.name, true) + '<div><h2>' + vgcEsc(vgcBase(main.name)) + '</h2>' +
        '<p class="vgc-sub">Uso ' + vgcFmt(main.usage) + ' % · Win rate ' + vgcFmt(main.wr) + ' %<br>' + vgcFmt(main.wins + main.losses, 0) + ' partidas registradas</p></div></div>';
      if (forms.length) h += '<div class="vgc-chips">' + forms.map(function(f) { return '<button type="button" class="vgc-chip" data-vgc-pick="' + vgcEsc(f.name) + '">' + vgcEsc(f.name) + '</button>'; }).join('') + '</div>';
      h += '</div>';
      h += setCard(team.sets[0], 'Set recomendado', true);
    } else {
      h += '<div class="vgc-card"><p class="vgc-h3">Tu base</p>' + mains.map(function(m) {
        return '<div class="vgc-kv"><span style="display:flex;align-items:center;gap:6px">' + vgcSprite(m.name) + vgcEsc(vgcBase(m.name)) + '</span><span>Uso ' + vgcFmt(m.usage) + ' % · WR ' + vgcFmt(m.wr) + ' %</span></div>';
      }).join('') + '</div>';
      mains.forEach(function(m, i) { h += setCard(team.sets[i], 'Set recomendado · ' + vgcEsc(vgcBase(m.name)), i === mains.length - 1); });
    }
    h += '<div class="vgc-card"><p class="vgc-h3">Equipo recomendado</p><div class="vgc-score">' +
      '<svg class="vgc-ring" viewBox="0 0 92 92"><circle cx="46" cy="46" r="38" fill="none" stroke="var(--seg-bg)" stroke-width="9"/>' +
      '<circle cx="46" cy="46" r="38" fill="none" stroke="' + v[1] + '" stroke-width="9" stroke-linecap="round" stroke-dasharray="' + (C * team.score / 100).toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 46 46)"/>' +
      '<text x="46" y="53" text-anchor="middle" font-size="24">' + team.score + '</text></svg>' +
      '<div><p class="vgc-verdict" style="color:' + v[1] + '">' + v[0] + '</p><p class="vgc-sub">Puntuación de 0 a 100 según rendimiento, presencia en el meta, sinergia, defensa y roles.</p></div></div>';
    h += '<div class="vgc-bars">' + team.parts.map(function(p) {
      return '<div><div class="vgc-bar-top"><span>' + p[0] + '</span><span>' + vgcFmt(p[1], 1) + ' / ' + p[2] + '</span></div><div class="vgc-bar"><i style="width:' + (p[1] / p[2] * 100).toFixed(0) + '%"></i></div></div>';
    }).join('') + '</div>';
    h += '<div class="vgc-tags">' + vgcRoleTags(team.roles) + '</div>';
    if (team.gaps.length) h += '<div class="vgc-tags">' + team.gaps.map(function(g) { return '<span class="vgc-tag bad">Débil a ' + VGC_TYPES[g.t] + ' (×' + g.n + ')</span>'; }).join('') + '</div>';
    if (team.pen) h += '<p class="vgc-note">Penalización de ' + team.pen + ' puntos: dos miembros dependen del mismo objeto o de una Mega Piedra.</p>';
    h += '<div style="margin-top:8px">' + team.sets.map(function(s, i) {
      var mega = s.item && vgcIsMega(s.item.name), d = spr[s.mon.name], pts;
      pts = d && d.rows.length ? vgcSpLine(d.rows[0].sp) + (d.nature ? ' · ' + vgcEsc(vgcNat(d.nature)) : '') : 'sin datos de reparto';
      return '<button type="button" class="vgc-member" data-vgc-pick="' + vgcEsc(vgcBase(s.mon.name)) + '">' + vgcSprite(s.mon.name) + '<div><b>' + vgcEsc(vgcBase(s.mon.name)) + '</b>' + (mega ? '<span class="vgc-mega">MEGA</span>' : '') +
        '<p>' + (s.item ? vgcEsc(vgcEs('item', s.item.name)) : 'Objeto sin datos') + (s.ability ? ' · ' + vgcEsc(vgcEs('ability', s.ability.name)) : '') + '<br>' + s.moves.map(mv).join(' · ') + '<br><span class="vgc-pts">Puntos: ' + pts + '</span></p></div>' +
        '<div class="vgc-stat">' + (i < team.nm ? 'Fijo' : 'Uso ' + vgcFmt(s.mon.usage, 0) + '%') + '<br>WR ' + vgcFmt(s.mon.wr, 1) + '%</div></button>';
    }).join('') + '</div>';
    var rel = team.games >= 3000 ? 'alta' : team.games >= 800 ? 'media' : 'baja';
    h += '<p class="vgc-note">Fiabilidad de los datos: <b>' + rel + '</b> (media de ' + vgcFmt(team.games, 0) + ' partidas por Pokémon). Es una estimación orientativa basada en estadísticas públicas, no una garantía de resultados. Los nombres salen en castellano cuando PokéAPI los tiene. ' +
      '<a href="https://www.pikalytics.com/pokedex/' + vgc.reg.id + '/' + encodeURIComponent(vgcBase(main.name)) + '" target="_blank" rel="noopener">Ver en Pikalytics</a></p></div>';
    h += '<div class="vgc-card"><p class="vgc-h3">Cómo jugar este equipo</p><p class="vgc-sub" style="margin:0 0 12px">Explicación con IA: sinergia, orden de salida y qué vigilar, para que sepas cómo arrancar.</p><div id="vgc-ai-out"></div></div>';
    vgc.ctx = { mains: mains, team: team, spr: spr };
    vgcEls.result.innerHTML = h;
    vgcAiInit();
  }

  // ---------- Explicación del equipo con IA ----------
  var GROQ_VGC_MODEL = GROQ_AI_MODEL;
  var VGC_AI_PFX = 'vgcai_v1:';
  var VGC_AI_SYSTEM = 'Eres un entrenador veterano de VGC (Pokémon dobles) que enseña a un jugador que está empezando. Respondes siempre en español, con tono cercano y claro, sin jerga innecesaria (si usas un término como "lead", "pivot" o "Trick Room", explícalo en pocas palabras). ' +
    'Basa tu análisis SOLO en los datos del equipo que te paso: no inventes movimientos, objetos ni estadísticas que no aparezcan, y si algo no se puede saber con esos datos, dilo. Formato: usa encabezados con "## " y listas con "- ", frases cortas, nada de tablas, máximo unas 350 palabras. Se juega en dobles: cada jugador lleva 6 Pokémon y elige 4 para cada combate, con 2 en el campo a la vez.';
  function vgcAiKey() {
    var c = vgc.ctx;
    if (!c || !vgc.reg) return '';
    return VGC_AI_PFX + vgc.reg.code + ':' + c.team.sets.map(function(x) { return vgcBase(x.mon.name); }).join('|');
  }
  function vgcAiData(c) {
    var t = c.team, r = t.roles, o = 'Regulación: ' + vgc.reg.code + ' (Pokémon Champions, dobles).\nEquipo (los marcados como "fijo" los eligió el jugador y deben ir sí o sí; el resto los completó la app con datos del meta):\n';
    t.sets.forEach(function(x, i) {
      var d = c.spr[x.mon.name], sp = d && d.rows.length ? vgcSpLine(d.rows[0].sp) + (d.nature ? ' · naturaleza ' + vgcNat(d.nature) : '') : 'sin datos';
      o += (i + 1) + '. ' + vgcBase(x.mon.name) + (i < t.nm ? ' (fijo)' : '') + (x.item && vgcIsMega(x.item.name) ? ' (Mega)' : '') +
        ' | objeto: ' + (x.item ? vgcEs('item', x.item.name) : 'sin datos') +
        ' | habilidad: ' + (x.ability ? vgcEs('ability', x.ability.name) : 'sin datos') +
        ' | movimientos: ' + x.moves.map(function(m) { return vgcEs('move', m.name); }).join(', ') +
        ' | puntos: ' + sp + ' | uso ' + vgcFmt(x.mon.usage, 0) + '% y win rate ' + vgcFmt(x.mon.wr, 1) + '%\n';
    });
    function yn(v) { return v ? 'sí' : 'no'; }
    o += 'Roles detectados: Fake Out ' + yn(r.fake) + ', control de velocidad ' + yn(r.speed) + ', redirección/Intimidación ' + yn(r.redir || r.intim) + ', daño en área ' + yn(r.spread) + ', clima/terreno ' + yn(r.field) + ', Mega ' + yn(r.mega) + '.\n';
    o += 'Debilidades de tipo acumuladas: ' + (t.gaps.length ? t.gaps.map(function(g) { return VGC_TYPES[g.t] + ' (×' + g.n + ')'; }).join(', ') : 'ninguna importante') + '.\n\n';
    o += 'Explícame en este orden:\n## La idea del equipo\n(2-3 frases: qué intenta hacer y por qué sus miembros encajan)\n## Orden de salida\n(qué 2 Pokémon sacar primero, cuáles dejar atrás y por qué; alguna alternativa según el rival)\n## Sinergias clave\n(2-4 combinaciones concretas entre miembros)\n## Qué vigilar\n(debilidades y amenazas más importantes)\n## Cómo arrancar\n(3 pasos sencillos para el primer turno de un combate)';
    return o;
  }
  function vgcMd(t) {
    var out = '', list = false;
    function inl(x) { return vgcEsc(x).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); }
    function close() { if (list) { out += '</ul>'; list = false; } }
    t.split('\n').forEach(function(l) {
      var m;
      l = l.replace(/\s+$/, '');
      if ((m = l.match(/^#{1,4}\s+(.*)$/))) { close(); out += '<p class="vgc-h3 vgc-ai-h">' + inl(m[1]) + '</p>'; }
      else if ((m = l.match(/^\s*[-*•]\s+(.*)$/)) || (m = l.match(/^\s*\d+[.)]\s+(.*)$/))) { if (!list) { out += '<ul class="vgc-ai-ul">'; list = true; } out += '<li>' + inl(m[1]) + '</li>'; }
      else if (!l.trim()) { close(); }
      else { close(); out += '<p class="vgc-say">' + inl(l) + '</p>'; }
    });
    close();
    return out;
  }
  function vgcAiOut(html) { var el = document.getElementById('vgc-ai-out'); if (el) el.innerHTML = html; }
  function vgcAiShow(text) {
    vgcAiOut(vgcMd(text) + 
      '<button type="button" class="vgc-ai-btn is-ghost" data-vgc-ai="1">Volver a generar</button>');
  }
  function vgcAiInit() {
    var k = vgcAiKey(), cached = null;
    try { cached = k ? localStorage.getItem(k) : null; } catch (e) {}
    if (cached) { vgcAiShow(cached); return; }
    if (!aiWorkerEnabled) {
      vgcAiOut('<p class="vgc-sub" style="margin:0 0 10px">Esta función necesita que el servicio de IA esté activado en Ajustes.</p><button type="button" class="vgc-ai-btn" data-vgc-settings="1">Revisar Ajustes</button>');
      return;
    }
    vgcAiOut('<button type="button" class="vgc-ai-btn" data-vgc-ai="1">Explicar este equipo con IA</button>');
  }
  function vgcAiRun() {
    var c = vgc.ctx, k = vgcAiKey();
    if (!c) return;
    if (!aiWorkerEnabled) { vgcAiInit(); return; }
    vgcAiOut('<p class="vgc-say"><span class="vgc-spin"></span>La IA está analizando el equipo…</p>');
    fetch('https://pokedex-avisos.danicrevi95.workers.dev/ai', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
      },
      body: JSON.stringify({ model: GROQ_VGC_MODEL, max_tokens: 4000, thinking: { type: 'disabled' }, system: VGC_AI_SYSTEM, messages: [{ role: 'user', content: vgcAiData(c) }] })
    }).then(function(res) {
      if (!res.ok) {
        return res.text().then(function(t) {
          var e = new Error('HTTP ' + res.status); e.status = res.status;
          try { e.apiMsg = (JSON.parse(t).error || {}).message || ''; } catch (x) {}
          throw e;
        });
      }
      return res.json();
    }).then(function(data) {
      if (vgc.ctx !== c) return;
      var text = (data.content || []).map(function(b) { return b.text || ''; }).join('').trim();
      if (!text) throw new Error('empty');
      var cut = data.stop_reason === 'max_tokens';
      if (!cut) { try { if (k) localStorage.setItem(k, text); } catch (e) {} }
      vgcAiShow(cut ? text + '\n\nLa respuesta se ha cortado por longitud. Pulsa "Volver a generar".' : text);
    }).catch(function(err) {
      if (vgc.ctx !== c) return;
      var msg = err && err.status === 401 ? 'El servicio de IA no acepta la petición. Revisa la configuración de Groq.' :
        err && err.status === 429 ? 'Demasiadas peticiones seguidas. Espera un momento e inténtalo otra vez.' :
        err && err.status === 400 ? 'La cuenta de la clave no tiene saldo o no puede usar este modelo (error 400).' :
        err && err.status ? 'La IA ha respondido con un error (HTTP ' + err.status + (err.apiMsg ? ': ' + vgcEsc(err.apiMsg) : '') + ').' :
        err && err.message === 'empty' ? 'La IA no ha devuelto texto. Pulsa Reintentar.' :
        'No he podido conectar con la IA. Comprueba la conexión e inténtalo de nuevo.';
      vgcAiOut('<p class="vgc-sub vgc-warn" style="margin:0 0 10px">' + msg + '</p><button type="button" class="vgc-ai-btn" data-vgc-ai="1">Reintentar</button>');
    });
  }

  // ---------- Flujo principal ----------
  function vgcRenderBase() {
    var el = document.getElementById('vgc-base');
    if (!el) return;
    if (!vgc.picks.length) { el.innerHTML = ''; return; }
    el.innerHTML = '<div class="vgc-card"><div class="vgc-top"><div><p class="vgc-label">Tu equipo base · ' + vgc.picks.length + '/5</p><div class="vgc-team-mons" style="margin-top:6px">' +
      vgc.picks.map(function(n) {
        return '<span class="vgc-chip">' + vgcSprite(n) + vgcEsc(vgcBase(n)) + '<button type="button" class="vgc-x" data-vgc-rm="' + vgcEsc(n) + '" aria-label="Quitar ' + vgcEsc(vgcBase(n)) + '">×</button></span>';
      }).join('') + '</div></div><button type="button" class="vgc-ai-btn is-ghost" style="width:auto;margin:0" data-vgc-clear="1">Limpiar</button></div>' +
      '<p class="vgc-sub">Estos Pokémon irán sí o sí en el equipo. Añade más desde el buscador o tocando cualquier Pokémon, y completo el resto con los datos del meta.</p>' +
      (vgc.baseMsg ? '<p class="vgc-sub vgc-warn">' + vgcEsc(vgc.baseMsg) + '</p>' : '') + '</div>';
  }
  function vgcClearAll() {
    vgc.picks = []; vgc.token++; vgc.last = null; vgc.ctx = null; vgc.baseMsg = '';
    vgcRenderBase();
    vgcSay("Elige uno o varios Pokémon que quieras llevar sí o sí (por ejemplo Torkoal y Farigiraf) y completo el resto del equipo con los datos del meta, con una puntuación de 0 a 100.");
    if (vgc.index) vgcRenderTop(true);
  }
  function vgcAnalyze() {
    var token = ++vgc.token, picks = vgc.picks.slice();
    vgc.last = picks.join('|');
    vgcRenderBase();
    vgcSay('<span class="vgc-spin"></span>Cargando datos de ' + vgcEsc(picks.map(vgcBase).join(' + ')) + '…');
    vgcEnsureReady().then(function() {
      if (token !== vgc.token) return;
      vgcRenderReg(); vgcRenderChips();
      return Promise.all(picks.map(function(n) { return vgcLoadMonFallback(n); })).then(function(mains) {
        if (token !== vgc.token) return;
        var bad = picks.filter(function(n, i) { return !mains[i]; });
        if (bad.length) {
          vgcSay('No hay datos de <b>' + vgcEsc(bad.map(vgcBase).join(', ')) + '</b> en la regulación ' + vgcEsc(vgc.reg.code) + '. Es probable que no sea legal o que casi no se use. Quítalo de tu base con la × o prueba con otro.');
          return;
        }
        var pool = vgcPool(mains), done = 0;
        vgcSay('<span class="vgc-spin"></span>Analizando compañeros… 0/' + pool.length);
        return vgcLoadMany(pool, 4, function() {
          done++;
          if (token === vgc.token) vgcSay('<span class="vgc-spin"></span>Analizando compañeros… ' + done + '/' + pool.length);
        }).then(function(mons) {
          if (token !== vgc.token) return;
          var team = vgcBestTeam(mains, mons.filter(Boolean));
          if (!team) { vgcSay('No he encontrado datos suficientes de compañeros para ' + vgcEsc(picks.map(vgcBase).join(' + ')) + '.'); return; }
          vgcSay('<span class="vgc-spin"></span>Buscando repartos de puntos y traduciendo…');
          return Promise.all([vgcLoadSpreads(team.sets.map(function(s) { return s.mon.name; })), vgcEsPrefetch(team.sets)]).then(function(res) {
            if (token !== vgc.token) return;
            vgcRender(mains, team, res[0]);
          });
        });
      });
    }).catch(function() {
      if (token === vgc.token) vgcSay('No he podido cargar los datos online. Comprueba la conexión y pulsa el botón de actualizar.');
    });
  }
  function vgcPick(name) {
    var sp = vgcSpecies(name), i;
    vgc.baseMsg = '';
    for (i = 0; i < vgc.picks.length; i++) { if (vgcSpecies(vgc.picks[i]) === sp) { vgc.picks[i] = name; break; } }
    if (i === vgc.picks.length) {
      if (vgc.picks.length >= 5) { vgc.baseMsg = 'Ya tienes 5 Pokémon fijos. Quita uno con la × para añadir otro.'; vgcRenderBase(); return; }
      vgc.picks.push(name);
    }
    vgcEls.search.value = '';
    vgcEls.sugg.hidden = true;
    vgcAnalyze();
  }
  function vgcOnEnter() {
    if (vgc.entered) return;
    vgc.entered = true;
    vgcEnsureReady().then(function() { vgcRenderReg(); vgcRenderChips(); }, function() {
      vgc.entered = false;
      vgcSay('No he podido cargar los datos online. Comprueba la conexión y pulsa el botón de actualizar.');
    });
  }

  tabVgcBtn.addEventListener('click', function() { switchMode('vgc'); });
  var aiBtnEl = document.getElementById('ai-btn');
  var aiCloseBtnEl = document.getElementById('ai-close');
  var aiBackdropEl = document.getElementById('ai-popup-backdrop');
  if (aiBtnEl) aiBtnEl.addEventListener('click', function() { openAiPopup(); });
  if (aiCloseBtnEl) aiCloseBtnEl.addEventListener('click', function() { closeAiPopup(); });
  if (aiBackdropEl) aiBackdropEl.addEventListener('click', function() { closeAiPopup(); });
  vgcEls.search.addEventListener('input', function() {
    var q = vgcEls.search.value.trim();
    if (!q) { vgcEls.sugg.hidden = true; return; }
    renderSuggestions(vgcEls.sugg, q, function(p) { vgcPick(vgcFromDex(p)); });
  });
  vgcEls.search.addEventListener('blur', function() { hideSuggestionsSoon(vgcEls.sugg); });
  vgcViewEl.addEventListener('click', function(e) {
    var rm = e.target.closest ? e.target.closest('[data-vgc-rm]') : null;
    if (rm) {
      var rn = rm.getAttribute('data-vgc-rm');
      vgc.picks = vgc.picks.filter(function(x) { return x !== rn; });
      vgc.baseMsg = '';
      if (vgc.picks.length) vgcAnalyze(); else vgcClearAll();
      return;
    }
    if (e.target.closest && e.target.closest('[data-vgc-clear]')) { vgcClearAll(); return; }
    var more = e.target.closest ? e.target.closest('[data-vgc-more]') : null;
    if (more) { var n = (vgc.index && vgc.index.teams || []).length; vgc.teamOff = ((vgc.teamOff || 0) + 5 >= n) ? 0 : (vgc.teamOff || 0) + 5; vgcRenderTop(true); return; }
    var ts = e.target.closest ? e.target.closest('[data-vgc-sets]') : null;
    if (ts) { vgcTeamSetsToggle(parseInt(ts.getAttribute('data-vgc-sets'), 10)); return; }
    var b = e.target.closest ? e.target.closest('[data-vgc-pick]') : null;
    if (b) { vgcPick(b.getAttribute('data-vgc-pick')); window.scrollTo(0, 0); return; }
    var ai = e.target.closest ? e.target.closest('[data-vgc-ai]') : null;
    if (ai) { var kk = vgcAiKey(); try { if (kk && ai.textContent.indexOf('generar') >= 0) localStorage.removeItem(kk); } catch (x) {} vgcAiRun(); return; }
    if (e.target.closest && e.target.closest('[data-vgc-settings]')) settingsBtn.click();
  });
  vgcEls.refresh.addEventListener('click', function() {
    vgcCacheClear();
    vgc.ready = null; vgc.mons = {}; vgc.index = null; vgc.entered = false; vgc.teamHtml = {}; vgc.teamOff = 0;
    vgcEls.name.textContent = 'Cargando regulación…';
    vgcEls.sub.textContent = '';
    vgcEls.refresh.classList.add('spinning');
    vgcEnsureReady().then(function() {
      vgc.entered = true; vgcRenderReg(); vgcRenderChips();
      if (vgc.picks.length) vgcAnalyze();
    }, function() { vgcSay('No he podido cargar los datos online. Comprueba la conexión.'); })
      .then(function() { vgcEls.refresh.classList.remove('spinning'); });
  });


  // ========== Mejoras v6: lista de compra, menú largo, export VGC, plantillas ==========
  var TCG_WISHLIST_KEY = 'pokecheck_tcg_wishlist_v1';
  var tcgWishlist = new Set();
  try {
    var _wl = JSON.parse(localStorage.getItem(TCG_WISHLIST_KEY) || '[]');
    if (Array.isArray(_wl)) _wl.forEach(function(id) { tcgWishlist.add(id); });
  } catch (e) {}
  function saveTcgWishlist() {
    try { localStorage.setItem(TCG_WISHLIST_KEY, JSON.stringify(Array.from(tcgWishlist))); } catch (e) {}
  }


  // ---------- Corregir la imagen de una carta ----------
  (function bindTcgImageFix() {
    var panel = document.getElementById('tcg-imgfix');
    var subEl = document.getElementById('tcg-imgfix-sub');
    var urlEl = document.getElementById('tcg-imgfix-url');
    var statusEl = document.getElementById('tcg-imgfix-status');
    var restoreBtn = document.getElementById('tcg-imgfix-restore');
    var openBtn = document.getElementById('tcg-lightbox-fiximg');
    if (!panel || !openBtn) return;
    function status(text, bad) { statusEl.hidden = !text; statusEl.textContent = text || ''; statusEl.classList.toggle('is-error', !!bad); }
    function close() { panel.hidden = true; status(''); }
    function cardOf() { return tcgFixCtx && tcgFixCtx.card; }
    function refreshViews(id, url) {
      var el = document.querySelector('.tcg-card[data-card-id="' + String(id).replace(/"/g, '') + '"]');
      if (el && el._setImage) el._setImage(url);
      try { if (typeof renderShop === 'function') renderShop(); } catch (e) {}
      try { if (typeof renderHome === 'function') renderHome(); } catch (e) {}
    }
    openBtn.addEventListener('click', function() {
      var c = cardOf();
      if (!c) return;
      subEl.textContent = [tcgFixCtx.englishName || tcgFixCtx.alt || c.name, tcgFixCtx.setLabel, c.localId ? '#' + c.localId : ''].filter(Boolean).join(' \u00b7 ');
      urlEl.value = tcgImageOverrides[c.id] || '';
      restoreBtn.hidden = !(tcgImageOverrides[c.id] || tcgImageBlocked[c.id]);
      status('');
      panel.hidden = false;
    });
    document.getElementById('tcg-imgfix-close').addEventListener('click', close);
    panel.addEventListener('click', function(e) { if (e.target === panel) close(); });
    document.getElementById('tcg-imgfix-search').addEventListener('click', function() {
      var c = cardOf();
      if (!c) return;
      var num = tcgCardLocalNumber(c);
      var q = [tcgFixCtx.englishName || tcgFixCtx.alt || c.name, tcgFixCtx.setLabel, num ? '#' + num : '', 'pokemon card'].filter(Boolean).join(' ');
      window.open('https://www.google.com/search?tbm=isch&q=' + encodeURIComponent(q), '_blank', 'noopener');
    });
    document.getElementById('tcg-imgfix-save').addEventListener('click', function() {
      var c = cardOf();
      var url = String(urlEl.value || '').trim();
      if (!c) return;
      if (!/^https?:\/\//i.test(url)) { status('Pega un enlace que empiece por https://', true); return; }
      tcgImageOverrides[c.id] = url;
      delete tcgImageBlocked[c.id];
      delete tcgExternalImageCache[c.id];
      saveTcgImageOverrides(); saveTcgImageBlocked(); saveTcgExternalImageCache();
      publishTcgSharedImage(c.id, url);
      tcgLightboxImg.src = url;
      refreshViews(c.id, url);
      close();
    });
    document.getElementById('tcg-imgfix-remove').addEventListener('click', function() {
      var c = cardOf();
      if (!c) return;
      delete tcgImageOverrides[c.id];
      delete tcgExternalImageCache[c.id];
      tcgImageBlocked[c.id] = true;
      saveTcgImageOverrides(); saveTcgImageBlocked(); saveTcgExternalImageCache();
      refreshViews(c.id, '');
      restoreBtn.hidden = false;
      urlEl.value = '';
      status('Imagen quitada. La carta mostrar\u00e1 \u00abSin imagen a\u00fan\u00bb y podr\u00e1s a\u00f1adir la correcta.');
    });
    restoreBtn.addEventListener('click', function() {
      var c = cardOf();
      if (!c) return;
      delete tcgImageOverrides[c.id];
      delete tcgExternalImageCache[c.id];
      delete tcgImageBlocked[c.id];
      saveTcgImageOverrides(); saveTcgImageBlocked(); saveTcgExternalImageCache();
      var orig = c.image ? tcgCardImageUrl(c.image, 'low') : '';
      refreshViews(c.id, orig);
      if (orig) tcgLightboxImg.src = tcgCardImageUrl(c.image, 'high');
      restoreBtn.hidden = true;
      urlEl.value = '';
      status(orig ? 'Vuelve a usarse la imagen autom\u00e1tica.' : 'Se volver\u00e1 a buscar la imagen autom\u00e1tica al recargar la lista.');
    });
  })();

  var tcgActionCtx = null;
  function openTcgActionSheet(ctx) {
    tcgActionCtx = ctx;
    var sheet = document.getElementById('tcg-action-sheet');
    if (!sheet) return;
    document.getElementById('tcg-action-title').textContent = ctx.title || ctx.name || 'Carta';
    document.getElementById('tcg-action-meta').textContent = [ctx.setLabel, ctx.number ? '#' + ctx.number : '', ctx.id].filter(Boolean).join(' · ');
    sheet.hidden = false;
  }
  function closeTcgActionSheet() {
    var sheet = document.getElementById('tcg-action-sheet');
    if (sheet) sheet.hidden = true;
    tcgActionCtx = null;
  }
  (function bindTcgActionSheet() {
    var sheet = document.getElementById('tcg-action-sheet');
    if (!sheet) return;
    var bd = document.getElementById('tcg-action-backdrop');
    if (bd) bd.addEventListener('click', closeTcgActionSheet);
    sheet.addEventListener('click', function(e) {
      var btn = e.target.closest('[data-act]');
      if (!btn) return;
      var act = btn.getAttribute('data-act');
      var ctx = tcgActionCtx;
      if (act === 'cancel' || !ctx) { closeTcgActionSheet(); return; }
      if (act === 'own' && ctx.wrap && ctx.card) {
        ctx.wrap.click();
      } else if (act === 'wish' && ctx.card && ctx.card.id) {
        if (tcgWishlist.has(ctx.card.id)) tcgWishlist.delete(ctx.card.id);
        else tcgWishlist.add(ctx.card.id);
        saveTcgWishlist();
        try { if (typeof renderHome === 'function') renderHome(); } catch (err) {}
      } else if (act === 'image' && ctx.card) {
        var url = window.prompt('URL de la imagen para esta carta:', (typeof tcgImageOverrides !== 'undefined' && tcgImageOverrides[ctx.card.id]) || '');
        if (url !== null) {
          url = String(url).trim();
          if (!url) { delete tcgImageOverrides[ctx.card.id]; }
          else { tcgImageOverrides[ctx.card.id] = url; }
          try { saveTcgImageOverrides(); } catch (err) {}
          if (ctx.wrap && url) {
            var img = ctx.wrap.querySelector('img');
            if (img) img.src = url;
          }
        }
      } else if (act === 'cmurl' && ctx.card && ctx.card.id) {
        var cid = ctx.card.id;
        var cmu = window.prompt('Enlace de la carta en Cardmarket (de ahí se coge el precio):', tcgCardmarketUrls[cid] || '');
        if (cmu !== null) {
          cmu = String(cmu).trim();
          if (!cmu) delete tcgCardmarketUrls[cid];
          else tcgCardmarketUrls[cid] = cmu;
          saveTcgCardmarketUrls();
          delete huchaPriceCache[cid];
          try { refreshHuchaPrices(false); } catch (err) {}
        }
      } else if (act === 'cm' && ctx.card) {
        var name = ctx.englishName || ctx.card.name || '';
        var num = ctx.card.localId || '';
        var q = [name, num, 'pokemon'].filter(Boolean).join(' ');
        window.open('https://www.cardmarket.com/es/Pokemon/Products/Search?searchString=' + encodeURIComponent(q), '_blank', 'noopener');
      }
      closeTcgActionSheet();
    });
  })();

  function attachTcgLongPress(wrap, ctx) {
    var timer = null, moved = false;
    function clear() { if (timer) { clearTimeout(timer); timer = null; } }
    wrap.addEventListener('pointerdown', function(e) {
      if (e.button && e.button !== 0) return;
      moved = false;
      clear();
      timer = setTimeout(function() {
        timer = null;
        openTcgActionSheet(ctx);
      }, 480);
    });
    wrap.addEventListener('pointermove', function() { moved = true; clear(); });
    wrap.addEventListener('pointerup', clear);
    wrap.addEventListener('pointercancel', clear);
    wrap.addEventListener('contextmenu', function(e) {
      e.preventDefault();
      openTcgActionSheet(ctx);
    });
  }

  // Patch buildTcgCard to attach long-press after card is built
  if (typeof buildTcgCard === 'function') {
    var _buildTcgCardOrig = buildTcgCard;
    buildTcgCard = function(card, setLabel, englishName) {
      var wrap = _buildTcgCardOrig(card, setLabel, englishName);
      try {
        attachTcgLongPress(wrap, {
          card: card,
          wrap: wrap,
          title: englishName || card.name,
          name: card.name,
          englishName: englishName,
          setLabel: setLabel,
          number: card.localId,
          id: card.id
        });
      } catch (e) {}
      return wrap;
    };
  }

  function wishlistRows() {
    var rows = [];
    tcgWishlist.forEach(function(id) {
      if (tcgOwned.has(id)) return; // ya la tienes
      var meta = tcgOwnedMeta[id] || tcgSavedMeta[id] || {};
      var name = meta.englishName || meta.name || (meta.slug ? formatName(meta.slug) : id);
      var price = null;
      try {
        if (huchaPriceCache[id] && typeof huchaPriceCache[id].price === 'number') price = huchaPriceCache[id].price;
        else if (typeof pickCardmarketPrice === 'function' && tcgPriceHints[id] != null) price = tcgPriceHints[id];
      } catch (e) {}
      rows.push({ id: id, name: name, set: meta.setName || (id.split('-')[0] || ''), number: meta.number || meta.localId || '', price: price });
    });
    rows.sort(function(a, b) {
      if (a.price == null && b.price == null) return a.name.localeCompare(b.name);
      if (a.price == null) return 1;
      if (b.price == null) return -1;
      return b.price - a.price;
    });
    return rows;
  }

  function copyText(str) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(str);
    }
    var ta = document.createElement('textarea');
    ta.value = str; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    ta.remove();
    return Promise.resolve();
  }

  function exportWishlistText() {
    var rows = wishlistRows();
    if (!rows.length) return 'Lista de compra vacía.';
    var total = 0, known = 0;
    var lines = rows.map(function(r) {
      if (r.price != null) { total += r.price; known++; }
      return '- ' + r.name + (r.set ? ' · ' + r.set : '') + (r.number ? ' #' + r.number : '') + (r.price != null ? ' · ' + formatEuro(r.price) : '');
    });
    lines.push('');
    lines.push('Total estimado (' + known + '/' + rows.length + ' con precio): ' + (formatEuro(total) || '—'));
    return lines.join('\n');
  }


  // Abre en TCG todas las cartas que tienes de un set concreto (desde Inicio → Progreso por set).
  function openTcgOwnedSet(setName) {
    if (!setName) return;
    switchMode('tcg');
    tcgViewingOwnedOnly = true;
    tcgMissingDexEl.hidden = true;
    tcgMissingDexExpanded = false;
    if (tcgMissingDexToggleBtn) tcgMissingDexToggleBtn.setAttribute('aria-expanded', 'false');
    if (tcgMissingDexGridEl) tcgMissingDexGridEl.hidden = true;
    tcgCollectionBackEl.hidden = false;
    tcgSearchInput.value = '';
    tcgGridEl.innerHTML = '';
    tcgStatusEl.style.display = 'block';
    tcgStatusEl.textContent = setName + ' · tus cartas…';
    tcgCompletionEl.hidden = true;

    var ids = [];
    tcgOwned.forEach(function(id) {
      var meta = tcgOwnedMeta[id] || {};
      var set = (typeof tcgMetaSetName === 'function' ? tcgMetaSetName(meta) : null) || meta.setName || (id.indexOf('-') !== -1 ? id.split('-')[0] : 'Otros');
      if (set === setName) ids.push(id);
    });
    if (!ids.length) {
      tcgStatusEl.textContent = 'No hay cartas de «' + setName + '» en tu colección.';
      return;
    }

    function paint(list) {
      tcgGridEl.innerHTML = '';
      list.forEach(function(item) {
        if (item.custom) tcgGridEl.appendChild(buildCustomTcgCard(item.custom));
        else tcgGridEl.appendChild(buildTcgCard(item.card, item.setLabel, item.englishName));
      });
      tcgStatusEl.textContent = list.length + ' carta' + (list.length === 1 ? '' : 's') + ' · ' + setName;
      tcgStatusEl.style.padding = '0 0 14px';
    }

    var pending = ids.filter(function(id) { return id.indexOf('custom-') !== 0 && !tcgOwnedCardInfo(id); });
    function buildItems() {
      var items = [];
      ids.forEach(function(id) {
        if (id.indexOf('custom-') === 0) {
          var entry = tcgCustom[id];
          if (entry) items.push({ custom: entry });
          return;
        }
        var info = tcgOwnedCardInfo(id), meta = tcgOwnedMeta[id], slug = tcgMetaSlug(meta);
        var card = info
          ? { id: id, name: info.name, image: info.image, localId: info.localId, set: info.set }
          : { id: id, name: slug || id, image: '', localId: (meta && meta.number) || '', set: null };
        if (meta && meta.lang) card._matchLang = meta.lang;
        var setLabel = (info && info.set && info.set.name) || tcgMetaSetName(meta) || setName;
        items.push({ card: card, setLabel: setLabel, englishName: slug || card.name });
      });
      items.sort(function(a, b) {
        var an = parseInt(String((a.card && a.card.localId) || (a.custom && a.custom.number) || '').replace(/\D/g, ''), 10);
        var bn = parseInt(String((b.card && b.card.localId) || (b.custom && b.custom.number) || '').replace(/\D/g, ''), 10);
        if (isNaN(an)) an = 999999;
        if (isNaN(bn)) bn = 999999;
        return an - bn;
      });
      return items;
    }

    if (!pending.length) { paint(buildItems()); return; }
    loadOwnedCardInfos(pending).then(function() {
      saveTcgOwnedCardsCache();
      paint(buildItems());
    });
  }

  function setProgressRows() {
    var bySet = {};
    tcgOwned.forEach(function(id) {
      var meta = tcgOwnedMeta[id] || {};
      var set = meta.setName || (id.indexOf('-') !== -1 ? id.split('-')[0] : 'Otros');
      if (!bySet[set]) bySet[set] = { set: set, n: 0, value: 0 };
      bySet[set].n++;
      var p = huchaPriceCache[id] && huchaPriceCache[id].price;
      if (typeof p === 'number') bySet[set].value += p * (tcgQuantities[id] || 1);
    });
    return Object.keys(bySet).map(function(k) { return bySet[k]; })
      .sort(function(a, b) { return b.n - a.n; });
  }

  // Extend renderHome with wishlist + set progress + export buttons
  if (typeof renderHome === 'function') {
    var _renderHomeOrig = renderHome;
    renderHome = function() {
      _renderHomeOrig.apply(this, arguments);
      try {
        var host = document.getElementById('home-view');
        if (!host) return;
        var wl = wishlistRows();
        var sets = setProgressRows().slice(0, 6);
        var extra = '';
        extra += '<section class="home-card"><h3>Progreso por set</h3>';
        if (!sets.length) extra += '<p class="home-sub">Cuando marques cartas en TCG, verás aquí cuántas tienes por expansión.</p>';
        else {
          extra += sets.map(function(s) {
            var label = String(s.set).replace(/</g,'').replace(/"/g, '&quot;');
            return '<button type="button" class="home-row is-link" data-home-set="' + label + '"><span>' + label + '</span><span>' + s.n + ' cartas' + (s.value ? ' · ' + formatEuro(s.value) : '') + '</span></button>';
          }).join('');
        }
        extra += '</section>';
        host.insertAdjacentHTML('beforeend', extra);
        var cw = document.getElementById('home-copy-wishlist');
        if (cw) cw.addEventListener('click', function() {
          copyText(exportWishlistText()).then(function() { cw.textContent = 'Copiado'; setTimeout(function(){ cw.textContent = 'Copiar lista'; }, 1500); });
        });
        var bb = document.getElementById('home-backup-btn');
        if (bb) bb.addEventListener('click', function() {
          var btn = document.getElementById('backup-btn');
          if (btn) btn.click();
          else if (typeof downloadBackup === 'function') downloadBackup();
        });
        Array.prototype.forEach.call(host.querySelectorAll('[data-home-set]'), function(btn) {
          btn.addEventListener('click', function() {
            openTcgOwnedSet(btn.getAttribute('data-home-set'));
          });
        });
      } catch (e) {}
    };
  }

  // VGC Poképaste export
  function vgcBuildPokepaste(ctx) {
    if (!ctx || !ctx.team || !ctx.team.sets) return '';
    return ctx.team.sets.map(function(s) {
      var name = vgcBase(s.mon.name);
      var item = s.item ? vgcEs('item', s.item.name) : '';
      var ability = s.ability ? vgcEs('ability', s.ability.name) : '';
      var lines = [name + (item ? ' @ ' + item : '')];
      if (ability) lines.push('Ability: ' + ability);
      var d = ctx.spr && ctx.spr[s.mon.name];
      if (d && d.nature) lines.push(vgcNat(d.nature) + ' Nature');
      if (d && d.rows && d.rows[0] && d.rows[0].sp) {
        var sp = d.rows[0].sp;
        // sp may be object or string
        if (typeof sp === 'object') {
          lines.push('EVs: ' + ['hp','atk','def','spa','spd','spe'].map(function(k) {
            return (sp[k] || sp[k.toUpperCase()] || 0) ? ((sp[k] || sp[k.toUpperCase()]) + ' ' + k.toUpperCase()) : '';
          }).filter(Boolean).join(' / '));
        }
      }
      (s.moves || []).forEach(function(m) {
        var mn = typeof m === 'string' ? m : (m && (m.name || m));
        if (mn) lines.push('- ' + vgcEs('move', mn));
      });
      return lines.join('\n');
    }).join('\n\n');
  }

  if (typeof vgcRender === 'function') {
    var _vgcRenderOrig = vgcRender;
    // vgcRender may not be the name - find the function that sets vgcEls.result
  }
  // Hook after team HTML is set: observe vgc result for export button
  (function patchVgcExport() {
    var resultEl = document.getElementById('vgc-result') || (typeof vgcEls !== 'undefined' && vgcEls.result);
    if (!resultEl) return;
    var obs = new MutationObserver(function() {
      if (!vgc.ctx || !vgc.ctx.team) return;
      if (resultEl.querySelector('[data-vgc-export]')) return;
      var card = resultEl.querySelector('.vgc-card');
      if (!card) return;
      var row = document.createElement('div');
      row.className = 'vgc-export-row';
      row.innerHTML = '<button type="button" data-vgc-export="1">Copiar equipo (texto / Poképaste)</button>';
      card.appendChild(row);
      row.querySelector('button').addEventListener('click', function() {
        var t = vgcBuildPokepaste(vgc.ctx);
        copyText(t).then(function() {
          var b = row.querySelector('button');
          b.textContent = 'Copiado';
          setTimeout(function(){ b.textContent = 'Copiar equipo (texto / Poképaste)'; }, 1600);
        });
      });
    });
    obs.observe(resultEl, { childList: true, subtree: true });
  })();

  // Section templates on custom section popup
  (function sectionTemplates() {
    var body = document.querySelector('#custom-section-popup .tcg-filters-body, #custom-section-popup .tcg-lang-sheet');
    var popup = document.getElementById('custom-section-popup');
    if (!popup) return;
    var host = popup.querySelector('.tcg-filters-body') || popup.querySelector('.tcg-lang-sheet-header');
    if (!host || popup.querySelector('.section-templates')) return;
    var box = document.createElement('div');
    box.className = 'section-templates';
    box.innerHTML = '<span style="width:100%;font-size:11.5px;color:var(--text-dim);margin:4px 0">Plantillas:</span>';
    var templates = [
      { label: '151 / SV2a', mode: 'set', setId: 'sv3pt5', setName: '151' },
      { label: 'Eevee', mode: 'names', names: ['Eevee','Vaporeon','Jolteon','Flareon','Espeon','Umbreon','Leafeon','Glaceon','Sylveon'] },
      { label: 'Pikachu', mode: 'names', names: ['Pikachu','Raichu'] },
      { label: 'Starters Kanto', mode: 'names', names: ['Bulbasaur','Ivysaur','Venusaur','Charmander','Charmeleon','Charizard','Squirtle','Wartortle','Blastoise'] }
    ];
    templates.forEach(function(t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = t.label;
      b.addEventListener('click', function() {
        var nameInput = document.getElementById('custom-section-name');
        if (nameInput && !nameInput.value) nameInput.value = t.label;
        if (t.mode === 'names') {
          var namesInput = document.getElementById('custom-section-names');
          if (namesInput) namesInput.value = t.names.join(', ');
          var modeNames = document.querySelector('#custom-section-popup [data-mode="names"]');
          if (modeNames) modeNames.click();
        } else if (t.mode === 'set') {
          customSectionChosenSet = { id: t.setId, name: t.setName };
          var modeSet = document.querySelector('#custom-section-popup [data-mode="set"]');
          if (modeSet) modeSet.click();
          var setLabel = document.getElementById('custom-section-set-label');
          if (setLabel) setLabel.textContent = t.setName + ' (' + t.setId + ')';
        }
      });
      box.appendChild(b);
    });
    var insertAt = popup.querySelector('.tcg-filters-body') || popup.querySelector('[class*="body"]');
    if (insertAt) insertAt.insertBefore(box, insertAt.firstChild);
  })();


  init(false);
  setTimeout(function() { maybeShowTabTip('home'); }, 900);
  // El splash acompaña la primera carga sin bloquear la app si una API tarda demasiado.
  (function() {
    var splash = document.getElementById('app-splash');
    if (!splash) return;
    function leave() { splash.classList.add('is-leaving'); setTimeout(function() { splash.remove(); }, 500); }
    window.addEventListener('load', function() { setTimeout(leave, 1700); }, { once: true });
    setTimeout(leave, 5000);
  })();


  // ---------- Pestaña IA: consultor con todos los datos de la app ----------
  var AI_CHAT_KEY = 'pokecheck_ai_chat_v1';      // formato antiguo (una sola conversación)
  var AI_CONV_KEY = 'pokecheck_ai_convs_v2';     // { active: id|null, list: [{ id, title, at, msgs }] }
  var AI_MAX_CONVS = 30, AI_MAX_MSGS = 40;
  var aiStore = { active: null, list: [] };
  try {
    var _aiRaw = JSON.parse(localStorage.getItem(AI_CONV_KEY) || 'null');
    if (_aiRaw && Array.isArray(_aiRaw.list)) aiStore = { active: _aiRaw.active || null, list: _aiRaw.list };
    else {
      var _aiOld = JSON.parse(localStorage.getItem(AI_CHAT_KEY) || '[]');
      if (Array.isArray(_aiOld) && _aiOld.length) {
        var _first = _aiOld.filter(function(m) { return m && m.role === 'user'; })[0];
        aiStore.list.push({ id: 'c' + Date.now(), title: _first ? String(_first.text).slice(0, 48) : 'Chat anterior', at: Date.now(), msgs: _aiOld });
      }
    }
  } catch (e) { aiStore = { active: null, list: [] }; }
  var aiBusy = false, aiAbort = null, aiPanelMode = null;
  var aiStatsEl = document.getElementById('ai-stats');
  var aiPanelEl = document.getElementById('ai-panel');
  var aiHeroEl = document.getElementById('ai-hero');
  var aiCardsEl = document.getElementById('ai-cards');
  var aiChipsEl = document.getElementById('ai-chips');
  var aiLogEl = document.getElementById('ai-log');
  var aiFootEl = document.getElementById('ai-foot');
  var aiStatusEl = document.getElementById('ai-status');
  var aiInputEl = document.getElementById('ai-input');
  var aiSendBtn = document.getElementById('ai-send');
  var aiDataBtn = document.getElementById('ai-data-btn');
  var aiHistoryBtn = document.getElementById('ai-history-btn');
  var aiNewBtn = document.getElementById('ai-new');
  var aiCloseBtn = document.getElementById('ai-close');
  function aiIco(path, size) { return '<svg width="' + (size || 18) + '" height="' + (size || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + '</svg>'; }
  var AI_ICO = {
    plus: aiIco('<path d="M12 5v14M5 12h14"/>'),
    clock: aiIco('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    eye: aiIco('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
    send: aiIco('<path d="M12 19V5M5 12l7-7 7 7"/>', 20),
    stop: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="5" y="5" width="14" height="14" rx="3"/></svg>',
    x: aiIco('<path d="M18 6 6 18M6 6l12 12"/>', 15)
  };
  var aiScrollEl = document.getElementById('ai-scroll');
  var aiHeroSpriteEl = document.getElementById('ai-hero-sprite');
  var aiHeroTitleEl = document.getElementById('ai-hero-title');
  AI_ICO.spark = aiIco('<path d="M11 3l1.8 4.7L17.5 9.5l-4.7 1.8L11 16l-1.8-4.7L4.5 9.5l4.7-1.8z"/><path d="M19 14l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>', 22);
  // Compa\u00f1eros: [id de Pok\u00e9dex, nombre, personalidad]
  var AI_COMPANIONS = [
    [479, 'Rotom', 'travieso y tecnol\u00f3gico, como el Rotom que vive en la Pok\u00e9dex'],
    [137, 'Porygon', 'digital, l\u00f3gico y muy ordenado'],
    [25, 'Pikachu', 'en\u00e9rgico, alegre y animador'],
    [151, 'Mew', 'curioso, juguet\u00f3n y un poco misterioso'],
    [133, 'Eevee', 'simp\u00e1tico, cercano y adaptable'],
    [54, 'Psyduck', 'despistado pero sorprendentemente sabio, con humor suave'],
    [94, 'Gengar', 'bromista y pillo, con iron\u00eda amable'],
    [143, 'Snorlax', 'tranquilo y relajado, sin prisas'],
    [175, 'Togepi', 'tierno y optimista'],
    [393, 'Piplup', 'orgulloso, valiente y un poco presumido'],
    [448, 'Lucario', 'sereno, sabio y directo'],
    [196, 'Espeon', 'elegante, perspicaz y anal\u00edtico']
  ];
  var AI_SPRITE_KEY = 'pokecheck_ai_sprite_v1';
  var aiCompanionId = 479;
  try { var _sp = parseInt(localStorage.getItem(AI_SPRITE_KEY), 10); if (AI_COMPANIONS.some(function(c) { return c[0] === _sp; })) aiCompanionId = _sp; } catch (e) {}
  function aiCompanion() { return AI_COMPANIONS.filter(function(c) { return c[0] === aiCompanionId; })[0] || AI_COMPANIONS[0]; }
  function aiSprite(cls, id) {
    id = id || aiCompanionId;
    var base = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/';
    var img = document.createElement('img');
    img.className = 'ai-sprite' + (cls ? ' ' + cls : '');
    img.alt = ''; img.decoding = 'async';
    var step = 0;
    img.onerror = function() {
      step++;
      if (step === 1) img.src = base + id + '.png';
      else { img.onerror = null; var f = shopEl('span', cls); f.innerHTML = AI_ICO.spark; if (img.parentNode) img.parentNode.replaceChild(f, img); }
    };
    img.src = base + 'versions/generation-v/black-white/animated/' + id + '.gif';
    return img;
  }
  aiDataBtn.innerHTML = AI_ICO.eye; aiHistoryBtn.innerHTML = AI_ICO.clock; aiNewBtn.innerHTML = AI_ICO.plus; aiSendBtn.innerHTML = AI_ICO.send; aiCloseBtn.innerHTML = AI_ICO.x;
  var AI_QUICK = [
    ['Qu\u00e9 comprar con 50 \u20ac', 'De mis cartas seguidas, con el mejor valor', 'Con un presupuesto m\u00e1ximo de 50 \u20ac, \u00bfqu\u00e9 cartas de las que sigo me conviene comprar primero y por qu\u00e9?'],
    ['Resumen de mi colecci\u00f3n', 'Valor, cartas destacadas y tendencia', 'Hazme un resumen de mi colecci\u00f3n: cu\u00e1nto vale, qu\u00e9 cartas destacan y c\u00f3mo va su tendencia.'],
    ['Qu\u00e9 me falta', 'Pok\u00e9mon por conseguir primero', '\u00bfQu\u00e9 Pok\u00e9mon me faltan y cu\u00e1les me recomiendas conseguir primero?'],
    ['Mis repetidas', 'Cu\u00e1les vender o intercambiar', '\u00bfQu\u00e9 cartas tengo repetidas y cu\u00e1les me conviene vender o intercambiar?'],
    ['Mis m\u00e1s valiosas', 'Conservar o vender', '\u00bfCu\u00e1les son mis cartas m\u00e1s valiosas y merece la pena conservarlas o venderlas?'],
    ['Pr\u00f3ximos lanzamientos', 'Cu\u00e1les me interesan', 'De los pr\u00f3ximos lanzamientos, \u00bfcu\u00e1les me interesan seg\u00fan mi colecci\u00f3n?']
  ];
  AI_QUICK.forEach(function(q) {
    var card = shopEl('button', 'ai-card');
    card.type = 'button';
    card.appendChild(shopEl('b', null, q[0]));
    card.appendChild(shopEl('span', null, q[1]));
    card.addEventListener('click', function() { aiSend(q[2]); });
    aiCardsEl.appendChild(card);
  });

  function aiSaveStore() {
    aiStore.list.sort(function(a, b) { return (b.at || 0) - (a.at || 0); });
    aiStore.list = aiStore.list.slice(0, AI_MAX_CONVS);
    aiStore.list.forEach(function(c) { c.msgs = c.msgs.slice(-AI_MAX_MSGS); });
    try { localStorage.setItem(AI_CONV_KEY, JSON.stringify(aiStore)); } catch (e) {}
  }
  function aiConv() {
    return aiStore.list.filter(function(c) { return c.id === aiStore.active; })[0] || null;
  }
  function aiStatus(text, isError) {
    aiStatusEl.hidden = !text;
    aiStatusEl.textContent = text || '';
    aiStatusEl.classList.toggle('is-error', !!isError);
  }
  function aiRich(parent, text) {
    String(text || '').split(/\n+/).forEach(function(line) {
      if (!line.trim()) return;
      var p = document.createElement('p');
      line.split(/\*\*(.+?)\*\*/).forEach(function(part, i) {
        if (!part) return;
        if (i % 2) { var b = document.createElement('strong'); b.textContent = part; p.appendChild(b); }
        else p.appendChild(document.createTextNode(part));
      });
      parent.appendChild(p);
    });
  }
  function aiNum(n) { return (typeof n === 'number' && isFinite(n)) ? n.toFixed(2) : null; }
  function aiCopy(text, btn) {
    var done = function() { if (!btn) return; var o = btn.textContent; btn.textContent = 'Copiado'; setTimeout(function() { btn.textContent = o; }, 1400); };
    var fallback = function() {
      var t = document.createElement('textarea');
      t.value = text; t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); done(); } catch (e) {}
      document.body.removeChild(t);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
  }
  function aiPlain(text) { return String(text || '').replace(/\*\*/g, ''); }

  // Todas las cartas que el usuario tiene, sigue o desea, con sus precios.
  function aiCollectCards() {
    var map = {};
    function metaOf(id) { return tcgOwnedMeta[id] || tcgSavedMeta[id] || tcgCustom[id] || shopFollow[id] || {}; }
    function ensure(id) {
      if (map[id]) return map[id];
      var m = metaOf(id);
      var name = m.name || m.displayName || (m.slug ? formatName(m.slug) : id);
      map[id] = { id: id, name: name, en: m.englishName || (m.slug ? formatName(m.slug) : name), set: m.setName || (m.set && m.set.name) || '',
        num: m.localId || m.number || '', lang: tcgInferCardLang(m, id), price: null, prev: null, pct: null, hist: [], target: null,
        followed: false, owned: false, wish: false, qty: 0, paid: null, sealed: false, cm: '' };
      return map[id];
    }
    shopTrackedItems().forEach(function(it) {
      var c = ensure(it.id), info = shopInfo(it.id);
      c.name = it.name; c.en = it.englishName; c.set = it.setName || c.set; c.num = it.localId || c.num; c.lang = it.lang || c.lang;
      c.sealed = !!it.sealed; c.followed = true;
      c.price = info.price; c.prev = info.prev; c.pct = info.pct;
      c.hist = info.history.slice(-10).map(function(h) { return h.p; });
      c.target = shopTargetOf(it.id);
      try { c.cm = shopCardmarketUrl(it); } catch (e) {}
    });
    tcgOwned.forEach(function(id) {
      var c = ensure(id), hc = huchaPriceCache[id];
      c.owned = true; c.qty = tcgQuantityOf(id);
      if (typeof tcgPricePaid[id] === 'number') c.paid = tcgPricePaid[id];
      if (c.price == null && hc && typeof hc.price === 'number') {
        c.price = hc.price;
        if (typeof hc.prevPrice === 'number' && hc.prevPrice > 0) { c.prev = hc.prevPrice; c.pct = (hc.price - hc.prevPrice) / hc.prevPrice; }
      }
    });
    try { tcgWishlist.forEach(function(id) { ensure(id).wish = true; }); } catch (e) {}
    Object.keys(map).forEach(function(id) {
      var c = map[id];
      if (!c.cm) { try { c.cm = cardmarketCardSearchUrl(c.en || c.name, c.num, null); } catch (e) {} }
    });
    return map;
  }

  function aiCardLine(c) {
    var tags = [];
    if (c.owned) tags.push('en colecci\u00f3n x' + c.qty + (c.paid != null ? ', pagada ' + c.paid.toFixed(2) + ' EUR' : ''));
    if (c.followed) tags.push('seguida en Tienda');
    if (c.wish) tags.push('en lista de deseos');
    return '- key=' + c.id + ' | ' + c.en + (c.name !== c.en ? ' (' + c.name + ')' : '') +
      ' | ' + (c.sealed ? 'producto sellado' : (c.set || '?') + ' #' + (c.num || '?') + ' | idioma ' + (c.lang || 'en')) +
      ' | ' + tags.join('; ') +
      ' | precio: ' + (aiNum(c.price) ? aiNum(c.price) + ' EUR' : 'sin precio') +
      (c.prev != null ? ' | anterior: ' + aiNum(c.prev) + ' EUR' + (c.pct != null ? ' (' + (c.pct * 100).toFixed(1) + '%)' : '') : '') +
      (c.hist.length > 1 ? ' | historico: ' + c.hist.join(',') : '') +
      (c.target != null ? ' | alerta: <= ' + c.target.toFixed(2) + ' EUR' : '');
  }

  function aiMissingNames() {
    var names = [];
    if (allPokemonList && allPokemonList.length) {
      allPokemonList.forEach(function(p) { if (!owned.has(Number(p.id))) names.push(p.display || p.name); });
    } else {
      document.querySelectorAll('.poke-card[data-id]').forEach(function(el) { if (!owned.has(Number(el.dataset.id))) names.push(el.dataset.name || el.dataset.id); });
    }
    return names;
  }

  function aiBuildSnapshot(map) {
    var cards = Object.keys(map).map(function(k) { return map[k]; });
    var stats = computeHuchaTotal();
    var out = [];
    var totalCopies = 0;
    cards.forEach(function(c) { if (c.owned) totalCopies += c.qty; });
    var missing = aiMissingNames();
    var follows = cards.filter(function(c) { return c.followed; });
    out.push('RESUMEN');
    out.push('- Fecha de hoy: ' + new Date().toISOString().slice(0, 10));
    out.push('- Pok\u00e9dex: ' + owned.size + ' de 1025 Pok\u00e9mon registrados' + (missing.length ? ' (faltan ' + missing.length + ')' : ''));
    out.push('- Cartas TCG en colecci\u00f3n: ' + stats.ownedCount + ' distintas, ' + totalCopies + ' copias; valor estimado ' + stats.total.toFixed(2) + ' EUR (precio conocido en ' + stats.known + ' cartas)' +
      (stats.invested ? '; invertido ' + stats.invested.toFixed(2) + ' EUR; ganancia/p\u00e9rdida ' + stats.gain.toFixed(2) + ' EUR (solo en cartas con precio pagado)' : ''));
    if (huchaHistory.length > 1) out.push('- Valor de la colecci\u00f3n en el tiempo: ' + huchaHistory.slice(-8).map(function(h) { return h.date + ': ' + Number(h.total).toFixed(2); }).join(' | '));
    out.push('- Cartas y productos seguidos en la Tienda: ' + follows.length + '; en lista de deseos: ' + cards.filter(function(c) { return c.wish; }).length);
    if (customSections && customSections.length) out.push('- Secciones personalizadas en TCG: ' + customSections.map(function(d) { return d.label; }).join(', '));
    if (missing.length) { out.push('\nPOK\u00c9MON QUE FALTAN EN LA POK\u00c9DEX' + (missing.length > 150 ? ' (primeros 150)' : '') + ':'); out.push(missing.slice(0, 150).join(', ')); }
    var col = cards.filter(function(c) { return c.owned; }).sort(function(a, b) { return ((b.price || 0) * b.qty) - ((a.price || 0) * a.qty); });
    if (col.length) { out.push('\nCARTAS EN COLECCI\u00d3N (las ' + Math.min(50, col.length) + ' de m\u00e1s valor de ' + col.length + '):'); col.slice(0, 50).forEach(function(c) { out.push(aiCardLine(c)); }); }
    var dups = col.filter(function(c) { return c.qty > 1; });
    if (dups.length) out.push('\nREPETIDAS (m\u00e1s de una copia): ' + dups.slice(0, 25).map(function(c) { return c.name + ' x' + c.qty; }).join(', '));
    var rest = cards.filter(function(c) { return !c.owned && (c.followed || c.wish); }).sort(function(a, b) { return (b.price || 0) - (a.price || 0); });
    if (rest.length) { out.push('\nSEGUIDAS / DESEADAS QUE NO TIENE (' + rest.length + '):'); rest.slice(0, 60).forEach(function(c) { out.push(aiCardLine(c)); }); }
    try {
      var rel = shopReleasesAll().slice(0, 8);
      if (rel.length) { out.push('\nPR\u00d3XIMOS LANZAMIENTOS:'); rel.forEach(function(r) { out.push('- ' + r.d + ' (' + shopDaysUntil(r.d) + ' d\u00edas): ' + r.n + (r.k ? ' [' + r.k + ']' : '')); }); }
    } catch (e) {}
    return out.join('\n');
  }

  function aiRefreshStats() {
    aiStatsEl.innerHTML = '';
    try {
      var st = computeHuchaTotal();
      [[String(owned.size), 'Pok\u00e9mon'], [String(st.ownedCount), 'Cartas'], [(formatEuro(st.total) || '0,00 \u20ac'), 'Valor'], [String(shopTrackedItems().length), 'Seguidas']].forEach(function(t) {
        var d = shopEl('div', 'ai-stat');
        d.appendChild(shopEl('b', null, t[0]));
        d.appendChild(shopEl('span', null, t[1]));
        aiStatsEl.appendChild(d);
      });
    } catch (e) {}
  }

  function aiBubble(m, map) {
    var item = shopEl('div', 'ai-item ai-item-' + m.role);
    var b = shopEl('div', 'ai-msg ai-msg-' + m.role);
    if (m.role === 'user') { item.appendChild(b); b.textContent = m.text; return item; }
    var col = shopEl('div', 'ai-col');
    col.appendChild(b);
    item.appendChild(aiSprite('ai-ava', null));
    item.firstChild.style.width = '28px'; item.firstChild.style.height = '28px';
    item.appendChild(col);
    aiRich(b, m.text);
    var picks = (m.picks || []).filter(function(pk) { return pk && map[pk.key]; });
    if (picks.length) {
      var wrap = shopEl('div', 'advisor-picks');
      var total = 0;
      picks.forEach(function(pk, i) {
        var c = map[pk.key];
        if (c.price != null) total += c.price;
        var row = shopEl('div', 'advisor-pick');
        row.appendChild(shopEl('div', 'advisor-pick-n', String(i + 1)));
        var main = shopEl('div', 'advisor-pick-main');
        main.appendChild(shopEl('div', 'advisor-pick-name', c.name));
        if (pk.reason) main.appendChild(shopEl('div', 'advisor-pick-why', String(pk.reason)));
        if (c.followed) main.addEventListener('click', function() { switchMode('shop'); setTimeout(function() { shopScrollToItem(c.id); }, 400); });
        row.appendChild(main);
        row.appendChild(shopEl('div', 'advisor-pick-price', c.price != null ? formatEuro(c.price) : 'Sin precio'));
        if (c.cm) {
          var cm = shopEl('a', 'shop-icon-btn');
          cm.href = c.cm; cm.target = '_blank'; cm.rel = 'noopener'; cm.title = 'Ver en Cardmarket'; cm.innerHTML = SHOP_ICON_CART;
          row.appendChild(cm);
        }
        wrap.appendChild(row);
      });
      b.appendChild(wrap);
      var budget = m.budget || 0, over = budget > 0 && total > budget + 0.005;
      b.appendChild(shopEl('p', 'advisor-total' + (over ? ' is-over' : ''), 'Total: ' + formatEuro(total) + (budget > 0 ? ' de ' + formatEuro(budget) : '') + (over ? ' \u00b7 se pasa del presupuesto, revisa la lista' : '')));
    }
    return item;
  }

  function aiTyping(label) {
    var wrap = shopEl('div', 'ai-typing-wrap');
    var sp = aiSprite('ai-ava', null);
    sp.style.width = '28px'; sp.style.height = '28px'; sp.style.animation = 'aiBob .7s infinite ease-in-out';
    wrap.appendChild(sp);
    var t = shopEl('div', 'ai-typing');
    for (var i = 0; i < 3; i++) t.appendChild(shopEl('span', 'ai-dot'));
    if (label) t.appendChild(shopEl('span', null, ' ' + label));
    wrap.appendChild(t);
    wrap._text = t;
    return wrap;
  }

  function aiRenderChat() {
    var conv = aiConv();
    var has = !!(conv && conv.msgs.length);
    aiHeroEl.hidden = has;
    aiStatsEl.hidden = has;
    aiLogEl.hidden = !has;
    aiLogEl.innerHTML = '';
    aiFootEl.innerHTML = '';
    aiFootEl.hidden = !has;
    aiChipsEl.innerHTML = '';
    aiChipsEl.hidden = true;
    if (!has) return;
    var map = aiCollectCards();
    var lastAssistant = -1;
    conv.msgs.forEach(function(m, i) { if (m.role === 'assistant') lastAssistant = i; });
    conv.msgs.forEach(function(m, i) {
      var item = aiBubble(m, map);
      if (m.role === 'assistant') {
        var acts = shopEl('div', 'ai-actions');
        var copy = shopEl('button', 'ai-link', 'Copiar');
        copy.type = 'button';
        copy.addEventListener('click', function() { aiCopy(aiPlain(m.text), copy); });
        acts.appendChild(copy);
        if (i === lastAssistant && i === conv.msgs.length - 1) {
          var regen = shopEl('button', 'ai-link', 'Repetir');
          regen.type = 'button';
          regen.addEventListener('click', function() { if (aiBusy) return; conv.msgs.pop(); aiSaveStore(); aiRun(conv, null); });
          acts.appendChild(regen);
        }
        (item.querySelector('.ai-col') || item).appendChild(acts);
      }
      aiLogEl.appendChild(item);
    });
    var last = conv.msgs[conv.msgs.length - 1];
    var follow = (last && last.role === 'assistant' && Array.isArray(last.followups)) ? last.followups.filter(function(f) { return typeof f === 'string' && f.trim(); }).slice(0, 3) : [];
    var chips = follow.length ? follow.map(function(f) { return [f, f]; }) : AI_QUICK.map(function(q) { return [q[0], q[2]]; });
    chips.forEach(function(c) {
      var chip = shopEl('button', 'shop-chip', c[0]);
      chip.type = 'button';
      chip.addEventListener('click', function() { aiSend(c[1]); });
      aiChipsEl.appendChild(chip);
    });
    aiChipsEl.hidden = false;
    var copyAll = shopEl('button', 'ai-link', 'Copiar chat');
    copyAll.type = 'button';
    copyAll.addEventListener('click', function() {
      aiCopy(conv.msgs.map(function(m) { return (m.role === 'user' ? 'T\u00fa: ' : 'IA: ') + aiPlain(m.text); }).join('\n\n'), copyAll);
    });
    var del = shopEl('button', 'ai-link is-danger', 'Borrar este chat');
    del.type = 'button';
    del.addEventListener('click', function() { if (!aiBusy) aiDeleteConv(conv.id); });
    var change = shopEl('button', 'ai-link', 'Cambiar compa\u00f1ero');
    change.type = 'button';
    change.addEventListener('click', aiToggleCompanion);
    aiFootEl.appendChild(copyAll);
    aiFootEl.appendChild(change);
    aiFootEl.appendChild(del);
  }

  function aiDeleteConv(id) {
    aiStore.list = aiStore.list.filter(function(c) { return c.id !== id; });
    if (aiStore.active === id) aiStore.active = null;
    aiSaveStore(); aiStatus('');
    aiRenderAll();
  }

  function aiRenderPanel() {
    aiDataBtn.classList.toggle('is-on', aiPanelMode === 'data');
    aiHistoryBtn.classList.toggle('is-on', aiPanelMode === 'history');
    aiPanelEl.hidden = !aiPanelMode;
    aiPanelEl.innerHTML = '';
    if (!aiPanelMode) return;
    var head = shopEl('div', 'ai-panel-head');
    head.appendChild(shopEl('p', 'ai-panel-title', aiPanelMode === 'data' ? 'Lo que ve la IA de tu app' : aiPanelMode === 'companion' ? 'Elige a tu compa\u00f1ero' : 'Chats anteriores'));
    var close = shopEl('button', 'ai-link', 'Cerrar');
    close.type = 'button';
    close.addEventListener('click', function() { aiPanelMode = null; aiRenderPanel(); });
    head.appendChild(close);
    aiPanelEl.appendChild(head);
    if (aiPanelMode === 'companion') {
      aiPanelEl.appendChild(shopEl('p', 'ai-panel-note', 'Tu compa\u00f1ero te acompa\u00f1a en el chat y le da su propia personalidad a las respuestas.'));
      var grid = shopEl('div', 'ai-companions');
      AI_COMPANIONS.forEach(function(c) {
        var btn = shopEl('button', 'ai-comp' + (c[0] === aiCompanionId ? ' is-active' : ''));
        btn.type = 'button';
        btn.appendChild(aiSprite('', c[0]));
        btn.appendChild(shopEl('span', null, c[1]));
        btn.addEventListener('click', function() {
          aiCompanionId = c[0];
          try { localStorage.setItem(AI_SPRITE_KEY, String(c[0])); } catch (e) {}
          aiPanelMode = null;
          aiRenderAll();
          var h = aiHeroSpriteEl.querySelector('.ai-sprite');
          if (h) h.classList.add('is-hop');
        });
        grid.appendChild(btn);
      });
      aiPanelEl.appendChild(grid);
      return;
    }
    if (aiPanelMode === 'data') {
      var snap = aiBuildSnapshot(aiCollectCards());
      aiPanelEl.appendChild(shopEl('p', 'ai-panel-note', 'Este es el resumen que se env\u00eda a la IA con cada pregunta. Se genera al momento con tus datos actuales; no se guarda fuera de tu m\u00f3vil m\u00e1s all\u00e1 de la consulta.'));
      aiPanelEl.appendChild(shopEl('pre', null, snap));
      var cp = shopEl('button', 'ai-link', 'Copiar datos');
      cp.type = 'button';
      cp.addEventListener('click', function() { aiCopy(snap, cp); });
      aiPanelEl.appendChild(cp);
      return;
    }
    if (!aiStore.list.length) { aiPanelEl.appendChild(shopEl('p', 'ai-panel-note', 'A\u00fan no tienes conversaciones guardadas.')); return; }
    aiStore.list.forEach(function(c) {
      var row = shopEl('div', 'ai-conv' + (c.id === aiStore.active ? ' is-active' : ''));
      var main = shopEl('div', 'ai-conv-main');
      main.appendChild(shopEl('div', 'ai-conv-title', c.title || 'Chat'));
      main.appendChild(shopEl('div', 'ai-conv-meta', (huchaRelativeTime(c.at) || '') + ' \u00b7 ' + Math.ceil(c.msgs.length / 2) + (Math.ceil(c.msgs.length / 2) === 1 ? ' pregunta' : ' preguntas')));
      row.appendChild(main);
      var x = shopEl('button', 'shop-icon-btn');
      x.type = 'button'; x.title = 'Borrar este chat'; x.innerHTML = AI_ICO.x;
      x.addEventListener('click', function(e) { e.stopPropagation(); if (!aiBusy) aiDeleteConv(c.id); });
      row.appendChild(x);
      row.addEventListener('click', function() { if (aiBusy) return; aiStore.active = c.id; aiSaveStore(); aiPanelMode = null; aiStatus(''); aiRenderAll(); aiScrollEnd(); });
      aiPanelEl.appendChild(row);
    });
    var all = shopEl('button', 'ai-link is-danger', 'Borrar todo el historial');
    all.type = 'button';
    var armed = false, timer = null;
    all.addEventListener('click', function() {
      if (aiBusy) return;
      if (!armed) { armed = true; all.textContent = '\u00bfSeguro? Toca otra vez para borrar todo'; timer = setTimeout(function() { armed = false; all.textContent = 'Borrar todo el historial'; }, 3000); return; }
      clearTimeout(timer);
      aiStore = { active: null, list: [] };
      aiSaveStore(); aiPanelMode = null; aiStatus('');
      aiRenderAll();
    });
    aiPanelEl.appendChild(all);
  }

  function aiRenderHeader() {
    var c = aiCompanion();
    aiHeroSpriteEl.innerHTML = '';
    aiHeroSpriteEl.appendChild(aiSprite('', null));
    aiHeroTitleEl.textContent = 'Soy ' + c[1] + '. \u00bfEn qu\u00e9 te ayudo?';
    var hint = aiHeroEl.querySelector('.ai-hero-hint');
    if (hint) hint.remove();
    try {
      if (!computeHuchaTotal().ownedCount && !shopTrackedItems().length) {
        hint = shopEl('div', 'ai-hero-hint');
        hint.appendChild(shopEl('p', null, 'A\u00fan no tienes cartas ni sigues ninguna. Marca tus cartas en TCG y podr\u00e9 analizarlas.'));
        var go = shopEl('button', 'shop-refresh-btn', 'Ir a TCG');
        go.type = 'button';
        go.addEventListener('click', function() { switchMode('tcg'); });
        hint.appendChild(go);
        aiHeroTitleEl.parentNode.insertBefore(hint, aiHeroTitleEl.nextSibling);
      }
    } catch (e) {}
  }
  function aiRenderAll() { aiRenderHeader(); aiRefreshStats(); aiRenderPanel(); aiRenderChat(); aiUpdateSend(); }
  // El chat tiene su propio scroll: siempre baja hasta lo \u00faltimo.
  function aiScrollEnd() {
    var go = function() { aiScrollEl.scrollTop = aiScrollEl.scrollHeight; };
    go();
    requestAnimationFrame(function() { go(); setTimeout(go, 120); setTimeout(go, 400); });
  }
  // Ajusta la altura de la vista al espacio libre (entre la cabecera, la barra inferior y el teclado).
  function aiFitHeight() {
    var pop = document.getElementById('ai-popup');
    var card = document.getElementById('ai-popup-card');
    if (!pop || pop.hidden || !card) return;
    var vv = window.visualViewport;
    var limit = vv ? Math.min(window.innerHeight, vv.offsetTop + vv.height) : window.innerHeight;
    card.style.height = Math.max(320, Math.floor(limit - 32)) + 'px';
  }
  function aiAutosize() { aiInputEl.style.height = 'auto'; aiInputEl.style.height = Math.min(140, aiInputEl.scrollHeight) + 'px'; aiUpdateSend(); }
  function aiUpdateSend() {
    aiSendBtn.innerHTML = aiBusy ? AI_ICO.stop : AI_ICO.send;
    aiSendBtn.classList.toggle('is-idle', !aiBusy && !aiInputEl.value.trim());
    aiSendBtn.setAttribute('aria-label', aiBusy ? 'Detener' : 'Enviar');
  }
  function aiPopupOpen() {
    var pop = document.getElementById('ai-popup');
    return !!(pop && !pop.hidden);
  }
  function openAiPopup() {
    var pop = document.getElementById('ai-popup');
    if (!pop) return;
    pop.hidden = false;
    document.documentElement.classList.add('ai-lock');
    aiOnEnter();
  }
  function closeAiPopup() {
    var pop = document.getElementById('ai-popup');
    if (!pop || pop.hidden) return;
    pop.hidden = true;
    document.documentElement.classList.remove('ai-lock');
  }
  function aiOnEnter() { window.scrollTo(0, 0); aiFitHeight(); aiRenderAll(); aiFitHeight(); aiScrollEnd(); }

  function aiCall(system, messages, useTools, signal) {
    var body = { model: GROQ_AI_MODEL, max_tokens: 3000, thinking: { type: 'disabled' }, system: system, messages: messages };
    if (useTools) body.tools = [{ type: 'web_search_20250305', name: 'web_search', max_uses: 4 }];
    return fetch('https://pokedex-avisos.danicrevi95.workers.dev/ai', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: signal
    }).then(function(res) {
      if (!res.ok) { var e = new Error('HTTP ' + res.status); e.status = res.status; throw e; }
      return res.json();
    });
  }

  function aiSystemPrompt(snapshot) {
    var comp = aiCompanion();
    return 'Eres ' + comp[1] + ', el Pok\u00e9mon asistente personal de la app \u00abMi Pok\u00e9dex\u00bb de un coleccionista en Espa\u00f1a. Tu personalidad: ' + comp[2] + '. Que se note en un tono cercano y alg\u00fan guiño Pok\u00e9mon breve, sin alargar las respuestas ni perder rigor con precios y datos. Conoces todos sus datos actuales (al final). ' +
      'Responde SIEMPRE en castellano, claro y directo, con p\u00e1rrafos cortos pensados para leer en el m\u00f3vil. ' +
      'Para lo que el usuario tiene, le falta, sigue y para los precios (Cardmarket, EUR) usa SOLO los datos de abajo; no inventes cartas, precios ni datos suyos, y si falta un dato dilo. ' +
      'Puedes usar la b\u00fasqueda web para popularidad de Pok\u00e9mon, tendencias de mercado, ventas reales, novedades y meta competitivo (VGC). ' +
      'Al recomendar razona con: tendencia de precio, a qu\u00e9 Pok\u00e9mon pertenece la carta y su popularidad, rareza/edici\u00f3n/idioma, relaci\u00f3n valor/precio, repetidas y lo que le falta. ' +
      'Si el usuario fija un presupuesto, la suma de los precios de las cartas recomendadas NO puede superarlo (una copia de cada una salvo que pida m\u00e1s). Las cartas sin precio no se pueden recomendar comprar. ' +
      'Es orientativo, no asesoramiento financiero (no lo repitas en cada respuesta). ' +
      'FORMATO: responde \u00daNICAMENTE con un objeto JSON sin backticks ni texto adicional: {"answer":"respuesta, p\u00e1rrafos separados por salto de l\u00ednea, solo **negrita** como formato","picks":[{"key":"key exacta de la lista","reason":"motivo en una frase"}],"followups":["pregunta de seguimiento corta","otra"]}. ' +
      '"picks" solo si recomiendas cartas concretas de la lista (ordenadas por prioridad); si no, []. "followups": hasta 3 preguntas cortas (m\u00e1x. 8 palabras) que el usuario podr\u00eda querer hacer a continuaci\u00f3n.\n\nDATOS DEL USUARIO:\n' + snapshot;
  }

  // Mensajes para la IA: alternando usuario/asistente, terminando en usuario.
  function aiHistory(conv) {
    var out = [];
    conv.msgs.slice(-9).forEach(function(m) {
      var item = { role: m.role, content: m.text };
      if (out.length && out[out.length - 1].role === item.role) out[out.length - 1] = item; else out.push(item);
    });
    while (out.length && out[0].role !== 'user') out.shift();
    return out;
  }

  // Lanza la consulta de la conversaci\u00f3n actual. restoreText: si falla, se devuelve al cuadro de texto.
  function aiRun(conv, restoreText) {
    if (aiBusy) return;
    var map = aiCollectCards();
    var system = aiSystemPrompt(aiBuildSnapshot(map));
    var messages = aiHistory(conv);
    if (!messages.length || messages[messages.length - 1].role !== 'user') return;
    var lastUser = conv.msgs[conv.msgs.length - 1];
    var budget = (lastUser && lastUser.budget) || 0;
    aiBusy = true;
    aiAbort = ('AbortController' in window) ? new AbortController() : null;
    var signal = aiAbort ? aiAbort.signal : undefined;
    aiStatus('');
    aiRenderAll();
    var typing = aiTyping('');
    aiLogEl.appendChild(typing);
    aiScrollEnd();
    aiCall(system, messages, true, signal).catch(function(err) {
      if (err && err.status >= 500) {
        typing._text.appendChild(shopEl('span', null, ' Reintentando sin b\u00fasqueda web\u2026'));
        return aiCall(system, messages, false, signal);
      }
      throw err;
    }).then(function(data) {
      var out = (data.content || []).filter(function(b) { return b.type === 'text'; }).map(function(b) { return b.text; }).join('');
      var a = out.indexOf('{'), z = out.lastIndexOf('}');
      var result = null;
      if (a !== -1 && z > a) { try { result = JSON.parse(out.slice(a, z + 1)); } catch (e) { result = null; } }
      if (!result || typeof result.answer !== 'string') result = { answer: out.trim() || 'La IA no devolvi\u00f3 respuesta. Prueba de nuevo.', picks: [] };
      conv.msgs.push({
        role: 'assistant', text: result.answer, budget: budget,
        picks: Array.isArray(result.picks) ? result.picks.filter(function(pk) { return pk && map[pk.key]; }).slice(0, 12) : [],
        followups: Array.isArray(result.followups) ? result.followups.filter(function(f) { return typeof f === 'string'; }).slice(0, 3) : []
      });
      conv.at = Date.now();
      aiSaveStore();
    }).catch(function(err) {
      var aborted = err && err.name === 'AbortError';
      if (restoreText != null) {
        conv.msgs.pop();
        if (!conv.msgs.length) { aiStore.list = aiStore.list.filter(function(c) { return c.id !== conv.id; }); if (aiStore.active === conv.id) aiStore.active = null; }
        aiSaveStore();
        aiInputEl.value = restoreText;
      }
      aiStatus(aborted ? 'Respuesta cancelada.' : 'No se pudo consultar a la IA (' + (err && err.message ? err.message : 'error') + '). Int\u00e9ntalo de nuevo en un momento.', !aborted);
    }).then(function() {
      aiBusy = false; aiAbort = null;
      aiRenderAll(); aiAutosize();
      var lastAva = aiLogEl.querySelectorAll('.ai-item-assistant .ai-sprite');
      if (lastAva.length && !aiStatusEl.textContent) lastAva[lastAva.length - 1].classList.add('is-hop');
      aiScrollEnd();
    });
  }

  function aiSend(text) {
    text = String(text != null ? text : aiInputEl.value).trim();
    if (!text || aiBusy) return;
    if (!aiWorkerEnabled) { aiStatus('El servicio de IA no est\u00e1 activado. Revisa Ajustes.', true); return; }
    var conv = aiConv();
    if (!conv) {
      conv = { id: 'c' + Date.now(), title: text.length > 48 ? text.slice(0, 47) + '\u2026' : text, at: Date.now(), msgs: [] };
      aiStore.list.unshift(conv);
      aiStore.active = conv.id;
    }
    var bm = text.match(/(\d+(?:[.,]\d+)?)\s*(?:\u20ac|eur)/i);
    conv.msgs.push({ role: 'user', text: text, budget: bm ? parseFloat(bm[1].replace(',', '.')) : 0 });
    conv.at = Date.now();
    aiSaveStore();
    aiPanelMode = null;
    aiInputEl.value = ''; aiAutosize();
    aiRun(conv, text);
  }

  aiSendBtn.addEventListener('click', function() {
    if (aiBusy) { if (aiAbort) aiAbort.abort(); return; }
    aiSend();
  });
  aiInputEl.addEventListener('input', aiAutosize);
  aiNewBtn.addEventListener('click', function() {
    if (aiBusy) return;
    aiStore.active = null; aiSaveStore(); aiPanelMode = null; aiStatus('');
    aiRenderAll(); window.scrollTo(0, 0);
    aiInputEl.focus();
  });
  function aiToggleCompanion() { aiPanelMode = aiPanelMode === 'companion' ? null : 'companion'; aiRenderPanel(); aiScrollEl.scrollTop = 0; }
  aiHeroSpriteEl.addEventListener('click', aiToggleCompanion);
  aiInputEl.addEventListener('focus', function() { setTimeout(function() { aiFitHeight(); aiScrollEnd(); }, 300); });
  window.addEventListener('resize', aiFitHeight);
  if (window.visualViewport) { window.visualViewport.addEventListener('resize', function() { aiFitHeight(); if (aiPopupOpen()) aiScrollEnd(); }); }
  aiHistoryBtn.addEventListener('click', function() { aiPanelMode = aiPanelMode === 'history' ? null : 'history'; aiRenderPanel(); });
  aiDataBtn.addEventListener('click', function() { aiPanelMode = aiPanelMode === 'data' ? null : 'data'; aiRenderPanel(); });


  // ---------- Mejoras de uso: buscador global, aviso de logros, gr\u00e1fico, \u00abHoy\u00bb, tirar para actualizar ----------
  var uxToastEl = document.createElement('div');
  uxToastEl.className = 'ux-toast';
  uxToastEl.hidden = true;
  document.body.appendChild(uxToastEl);
  var uxToastTimer = null;
  function uxToast(text) {
    clearTimeout(uxToastTimer);
    uxToastEl.textContent = text;
    uxToastEl.hidden = false;
    requestAnimationFrame(function() { uxToastEl.classList.add('is-visible'); });
    uxToastTimer = setTimeout(function() { uxToastEl.classList.remove('is-visible'); setTimeout(function() { uxToastEl.hidden = true; }, 250); }, 3200);
  }
  function uxCheckGenComplete(section) {
    if (!section) return;
    var total = section.querySelectorAll('.poke-card').length;
    if (total && section.querySelectorAll('.poke-card.owned').length === total) {
      var r = section.querySelector('.gen-region');
      setTimeout(function() { uxToast('\u00a1' + (r ? r.textContent : 'Generaci\u00f3n') + ' completada! \ud83c\udf89'); }, 600);
    }
  }

  // Tarjeta \u00abHoy\u00bb de la pantalla de inicio
  function uxTodayHtml() {
    var rows = [];
    try {
      var rel = shopReleasesAll().filter(function(r) { return shopDaysUntil(r.d) >= 0; }).sort(function(a, b) { return a.d < b.d ? -1 : 1; })[0];
      if (rel) {
        var dd = shopDaysUntil(rel.d);
        rows.push(['shop', 'Pr\u00f3ximo lanzamiento', rel.n + ' \u00b7 ' + (dd === 0 ? 'hoy' : dd === 1 ? 'ma\u00f1ana' : 'en ' + dd + ' d\u00edas')]);
      }
    } catch (e) {}
    try {
      var best = null;
      gensContainer.querySelectorAll('.gen-section').forEach(function(sec) {
        var tot = sec.querySelectorAll('.poke-card').length, own = sec.querySelectorAll('.poke-card.owned').length, left = tot - own;
        if (tot && left > 0 && (!best || left < best.left)) { var rg = sec.querySelector('.gen-region'); best = { left: left, name: rg ? rg.textContent : 'una generaci\u00f3n' }; }
      });
      if (best) rows.push(['dex', 'M\u00e1s cerca de completar', best.name + ' \u00b7 te ' + (best.left === 1 ? 'falta 1' : 'faltan ' + best.left)]);
    } catch (e) {}
    if (!rows.length) return '';
    return '<section class="home-card"><h3>Hoy</h3>' + rows.map(function(r) {
      return '<button type="button" class="home-row is-link" data-go="' + r[0] + '"><span>' + shareEscapeHtml(r[1]) + '</span><span>' + shareEscapeHtml(r[2]) + '</span></button>';
    }).join('') + '</section>';
  }

  // Gr\u00e1fico de precio en el visor de la carta
  function uxRenderCardChart(id) {
    var box = document.getElementById('tcg-lightbox-chart');
    if (!box) return;
    box.innerHTML = '';
    box.hidden = true;
    if (!id) return;
    var h = shopInfo(id).history || [];
    if (h.length < 2) return;
    var vals = h.slice(-30).map(function(x) { return x.p; }).filter(function(v) { return typeof v === 'number'; });
    if (vals.length < 2) return;
    var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals), rg = (mx - mn) || 1;
    var w = 300, ht = 60, pad = 3, st = (w - pad * 2) / (vals.length - 1);
    var co = vals.map(function(v, k) { return (pad + k * st).toFixed(1) + ',' + (ht - pad - ((v - mn) / rg) * (ht - pad * 2)).toFixed(1); });
    var col = vals[vals.length - 1] >= vals[0] ? '#2f9e5b' : '#d9485f';
    box.innerHTML = '<p class="tcg-lightbox-chart-title">Evoluci\u00f3n del precio</p>' +
      '<svg viewBox="0 0 ' + w + ' ' + ht + '" preserveAspectRatio="none"><polygon points="' + pad + ',' + ht + ' ' + co.join(' ') + ' ' + (w - pad) + ',' + ht + '" fill="' + col + '" fill-opacity=".14"/>' +
      '<polyline points="' + co.join(' ') + '" fill="none" stroke="' + col + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>' +
      '<p class="tcg-lightbox-chart-sub">M\u00edn ' + formatEuro(mn) + ' \u00b7 M\u00e1x ' + formatEuro(mx) + ' \u00b7 Ahora ' + formatEuro(vals[vals.length - 1]) + '</p>';
    box.hidden = false;
  }

  // Preguntar a la IA desde una carta
  (function bindAskAi() {
    var btn = document.getElementById('tcg-lightbox-ask');
    if (!btn) return;
    btn.addEventListener('click', function() {
      var ctx = tcgFixCtx;
      if (!ctx || !ctx.card) return;
      var c = ctx.card, info = shopInfo(c.id);
      var label = (ctx.englishName || ctx.alt || c.name) + (ctx.setLabel ? ' (' + ctx.setLabel + (c.localId ? ' #' + c.localId : '') + ')' : '');
      var q = 'Sobre la carta ' + label + (info.price != null ? ', que ahora cuesta ' + info.price.toFixed(2) + ' EUR' : '') + ': \u00bfmerece la pena comprarla, conservarla o venderla? \u00bfEst\u00e1 cara o barata para lo que suele valer?';
      closeTcgLightbox();
      aiStore.active = null;
      openAiPopup();
      setTimeout(function() { aiSend(q); }, 250);
    });
  })();

  // Tirar hacia abajo para actualizar precios (solo en la pesta\u00f1a Tienda, arriba del todo)
  (function bindPullToRefresh() {
    var ind = document.createElement('div');
    ind.className = 'ux-ptr';
    ind.textContent = 'Suelta para actualizar precios';
    ind.hidden = true;
    document.body.appendChild(ind);
    var sy = 0, sx = 0, dy = 0, on = false;
    document.addEventListener('touchstart', function(e) {
      if (shopViewEl.hidden || window.scrollY > 0 || e.touches.length !== 1) { on = false; return; }
      sy = e.touches[0].clientY; sx = e.touches[0].clientX; dy = 0; on = true;
    }, { passive: true });
    document.addEventListener('touchmove', function(e) {
      if (!on) return;
      dy = e.touches[0].clientY - sy;
      if (Math.abs(e.touches[0].clientX - sx) > 40 || dy < 0 || window.scrollY > 0) { on = false; ind.hidden = true; return; }
      ind.hidden = dy < 50;
      ind.classList.toggle('is-ready', dy > 110);
    }, { passive: true });
    document.addEventListener('touchend', function() {
      var go = on && dy > 110;
      on = false; ind.hidden = true; ind.classList.remove('is-ready');
      if (go) { var rb = document.getElementById('shop-refresh-btn'); if (rb && !rb.disabled) rb.click(); }
    }, { passive: true });
  })();

  // Comprueba precios cada vez que se abre la app, no solo al entrar en Estadísticas.
  // Respeta el TTL de 24h de la hucha, así que si ya se comprobó hoy no llama a nada.
  setTimeout(function() { refreshHuchaPrices(false); }, 4000);
  // Tienda: mismo criterio de 24h, al abrir la app.
  renderShopAlerts();
  setTimeout(function() { shopRefresh(false); }, 6000);

  /* ===== Lista de texto con las cartas que faltan de una colección ===== */
  var mlEls = null, mlToken = 0;

  function mlFetchCards(def) {
    if (def.mode === 'artist') {
      return fetchArtistCards(def, false).then(function(c) { return c.length ? c : fetchCustomSectionCards(def); }).catch(function() { return fetchCustomSectionCards(def); });
    }
    // En colecciones de un set se piden todas las cartas, también las que no tienen imagen.
    if (def.mode === 'set' && def.setId) {
      return tcgFetchJson('https://api.tcgdex.net/v2/en/sets/' + encodeURIComponent(def.setId)).then(function(set) {
        var arr = (set && Array.isArray(set.cards)) ? set.cards : [];
        if (!arr.length) return fetchCustomSectionCards(def);
        return arr.map(function(c) { return { id: c.id, localId: c.localId, name: c.name, image: c.image, set: { id: def.setId, name: def.setName } }; });
      }).catch(function() { return fetchCustomSectionCards(def); });
    }
    return fetchCustomSectionCards(def);
  }

  function mlBuildText(def, cards) {
    var total = cards.length;
    var missing = sortCustomSectionCards(def, cards).filter(function(c) { return !tcgOwned.has(c.id); });
    if (!total) return '';
    if (!missing.length) return '\u00a1Tengo completa la colecci\u00f3n \u00ab' + def.label + '\u00bb! (' + total + '/' + total + ')';
    var lines = ['Me faltan ' + missing.length + ' de ' + total + ' cartas de \u00ab' + def.label + '\u00bb:', ''];
    var num = function(c) { return c.localId ? '#' + c.localId : ''; };
    if (def.mode === 'set') {
      missing.forEach(function(c) { lines.push((num(c) ? num(c) + ' ' : '') + c.name); });
    } else {
      var groups = [], byName = {};
      missing.forEach(function(c) {
        var g = (c.set && c.set.name) || 'Otras';
        if (!byName[g]) { byName[g] = []; groups.push(g); }
        byName[g].push(c);
      });
      groups.forEach(function(g, i) {
        if (i) lines.push('');
        lines.push(g + ':');
        byName[g].forEach(function(c) { lines.push('\u2022 ' + c.name + (num(c) ? ' ' + num(c) : '')); });
      });
    }
    return lines.join('\n');
  }

  function mlBuildUi() {
    if (mlEls) return;
    var st = document.createElement('style');
    st.textContent =
      '.ml-root{position:fixed;inset:0;z-index:100001;background:rgba(0,0,0,.85);display:flex;align-items:center;justify-content:center;padding:14px;}' +
      '.ml-root[hidden]{display:none;}' +
      '.ml-box{width:100%;max-width:420px;max-height:92vh;display:flex;flex-direction:column;background:var(--surface,#1d1b16);color:var(--text,#f3efe4);border-radius:var(--r-md,14px);padding:14px;font-family:var(--font,system-ui,sans-serif);font-size:13px;}' +
      '.ml-title{margin:0 0 8px;font-weight:800;font-size:16px;}' +
      '.ml-text{flex:1;min-height:240px;width:100%;box-sizing:border-box;resize:none;padding:10px;border-radius:10px;border:1px solid rgba(255,255,255,.15);background:var(--bg,#14130f);color:inherit;font:13px/1.45 ui-monospace,Menlo,Consolas,monospace;}' +
      '.ml-status{margin:8px 0 0;color:var(--text-dim,#a49d8c);font-size:12px;min-height:16px;}' +
      '.ml-btns{display:flex;gap:8px;margin-top:10px;}' +
      '.ml-btn{flex:1;padding:10px 8px;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:transparent;color:inherit;font:inherit;font-weight:700;cursor:pointer;}' +
      '.ml-btn.is-primary{background:var(--text,#f3efe4);color:var(--surface,#1d1b16);border-color:transparent;}' +
      '.ml-btn[disabled]{opacity:.45;cursor:default;}';
    document.head.appendChild(st);
    var root = document.createElement('div');
    root.className = 'ml-root'; root.hidden = true;
    root.innerHTML =
      '<div class="ml-box" role="dialog" aria-label="Cartas que me faltan">' +
        '<p class="ml-title">Cartas que me faltan</p>' +
        '<textarea class="ml-text" spellcheck="false"></textarea>' +
        '<p class="ml-status"></p>' +
        '<div class="ml-btns">' +
          '<button type="button" class="ml-btn is-primary" data-a="share">Compartir</button>' +
          '<button type="button" class="ml-btn" data-a="copy">Copiar</button>' +
          '<button type="button" class="ml-btn" data-a="close">Cerrar</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(root);
    mlEls = { root: root, title: root.querySelector('.ml-title'), text: root.querySelector('.ml-text'), status: root.querySelector('.ml-status'),
              share: root.querySelector('[data-a=share]'), copy: root.querySelector('[data-a=copy]') };
    function say(t) { mlEls.status.textContent = t || ''; }
    root.addEventListener('click', function(e) {
      if (e.target === root) { root.hidden = true; return; }
      var b = e.target.closest ? e.target.closest('[data-a]') : null;
      if (!b) return;
      var a = b.getAttribute('data-a'), txt = mlEls.text.value;
      if (a === 'close') root.hidden = true;
      else if (a === 'copy') { copyText(txt).then(function() { say('Copiado al portapapeles.'); }, function() { say('No se pudo copiar; selecciona el texto y c\u00f3pialo.'); }); }
      else if (a === 'share') {
        if (navigator.share) navigator.share({ text: txt }).catch(function() {});
        else copyText(txt).then(function() { say('Copiado al portapapeles.'); }, function() { say('No se pudo copiar; selecciona el texto y c\u00f3pialo.'); });
      }
    });
  }

  function openMissingListPopup(def) {
    mlBuildUi();
    var my = ++mlToken;
    mlEls.title.textContent = def.label;
    mlEls.text.value = ''; mlEls.status.textContent = 'Preparando la lista\u2026';
    mlEls.share.disabled = mlEls.copy.disabled = true;
    mlEls.root.hidden = false;
    mlFetchCards(def).then(function(cards) {
      if (my !== mlToken) return;
      var text = mlBuildText(def, cards || []);
      if (!text) { mlEls.status.textContent = 'No se pudieron cargar las cartas de esta colecci\u00f3n. Int\u00e9ntalo de nuevo m\u00e1s tarde.'; return; }
      mlEls.text.value = text; mlEls.status.textContent = '';
      mlEls.share.disabled = mlEls.copy.disabled = false;
    });
  }

})();
