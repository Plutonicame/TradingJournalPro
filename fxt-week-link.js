// ═══════════════════════════════════════════════════════════════════════
// LIAISON TJP → FOREX TERMINAL (FXT) — module additif, zéro-édition
// ═══════════════════════════════════════════════════════════════════════
// Dans le Calendrier, en mode SEM (une case par semaine, voir
// calendar-timeframes.js), un clic sur une case semaine ouvre une pop-up qui
// reprend EXACTEMENT le design de la fenêtre « Note fondamentale » de Forex
// Terminal (FXT) : overlay plein écran, carte sombre, un onglet par devise
// (+ « Watch liste »), chaque onglet affichant un compteur de biais (flèche
// tournante 0-100) et, une fois déplié, sa note en texte intégral. Design
// volontairement indépendant du thème TJP (couleurs FXT fixes), classes
// préfixées tjpf-… pour ne jamais entrer en conflit avec le reste de TJP.
//
// Autorisation : automatique côté FXT, basée sur l'adresse Google vérifiée
// commune aux deux comptes — TJP n'envoie à FXT que son jeton de connexion
// et les deux dates (lundi/dimanche) de la semaine demandée. Aucune autre
// donnée TJP n'est transmise. Pas de cache : rappelée à chaque ouverture, et
// toutes les 30s + au retour sur l'onglet navigateur tant que la pop-up est
// ouverte, pour que le compteur de biais (modifiable côté FXT à tout moment)
// reste à jour — mise à jour en place, sans refermer les onglets dépliés, ni
// faire sauter le scroll, ni clignoter. Si un rafraîchissement échoue,
// l'affichage précédent est conservé.
//
// N'édite aucun fichier existant : repère les cases semaine déjà dessinées
// par calendar-timeframes.js (label "S<numéro>" dans .cal-day-num, à
// l'intérieur de #calPrev/#calCur/#calNext dont l'en-tête .cal-month-header
// donne l'année) et calcule lundi/dimanche par le même algorithme ISO que ce
// fichier.

(function () {
  'use strict';

  // ► URL de l'Edge Function FXT (lecture seule) et sa clé anon publique
  //   (projet fuxnyuxcqydzoctedmsp — clé publique, prévue pour être dans le
  //   code d'une page web).
  var FXT_FN_URL = 'https://fuxnyuxcqydzoctedmsp.supabase.co/functions/v1/fxt-week-analysis';
  var FXT_ANON_KEY =
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZ1eG55dXhjcXlkem9jdGVkbXNwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODk1NDM2ODUsImV4cCI6MjEwNTExOTY4NX0.ac2FOjpaR93sut0yDMSn8EKR_SM4948sbR64t9rLC64';

  var DAY_MS = 864e5;
  var REFRESH_MS = 30000;

  // ── Semaines ISO (même algorithme que calendar-timeframes.js) ──────────
  function isoWeekMonday(Y, W) {
    var simple = new Date(Date.UTC(Y, 0, 1 + (W - 1) * 7));
    var dow = simple.getUTCDay() || 7; // lundi=1 … dimanche=7
    var mon = new Date(simple);
    mon.setUTCDate(simple.getUTCDate() - dow + 1);
    return mon;
  }
  function ymd(d) {
    return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
  }
  function frDate(d) {
    return String(d.getUTCDate()).padStart(2, '0') + '/' + String(d.getUTCMonth() + 1).padStart(2, '0') + '/' + d.getUTCFullYear();
  }

  // ── Repère la case semaine cliquée : numéro + année (via l'en-tête du bloc) ──
  function weekInfoFromCell(cell) {
    var numEl = cell.querySelector('.cal-day-num');
    var m = numEl && /^S(\d{1,2})$/.exec(numEl.textContent.trim());
    if (!m) return null; // pas une case "semaine" (mode Jour/Mois) : on ignore
    var week = +m[1];
    var block = cell.closest('.cal-month-block');
    var head = block && block.querySelector('.cal-month-header');
    var ym = head && /(\d{4})/.exec(head.textContent);
    if (!ym) return null;
    var Y = +ym[1];
    var mon = isoWeekMonday(Y, week);
    var sun = new Date(mon.getTime() + 6 * DAY_MS);
    return {year: Y, week: week, mon: mon, sun: sun};
  }

  // ── CSS exact FXT (classes renommées tjpf-…) ────────────────────────────
  var CSS = `
.tjpf-overlay{position:fixed;inset:0;z-index:5000;display:flex;align-items:center;justify-content:center;padding:16px;background:color-mix(in srgb,#000 72%,transparent);}
.tjpf-card{width:100%;max-width:640px;max-height:88vh;display:flex;flex-direction:column;gap:12px;padding:18px;box-sizing:border-box;background:#161616;border:1px solid #bababa;border-radius:12px;color:#fafafa;overflow:hidden;}
.tjpf-title{font-family:var(--mono,monospace);font-size:13px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#fafafa;}
.tjpf-scroll{overflow-y:auto;display:flex;flex-direction:column;gap:10px;min-height:0;}
.tjpf-node{display:block;}
.tjpf-row{display:flex;align-items:stretch;border:1px solid #2a2a2a;background:#161616;color:#fafafa;border-radius:8px;}
.tjpf-toggle{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:10px;padding:13px 14px;background:transparent;border:0;border-radius:inherit;color:inherit;font-family:var(--mono,monospace);font-size:13px;letter-spacing:.5px;text-align:left;cursor:pointer;}
.tjpf-toggle:hover{background:#202020;}
.tjpf-chevron{flex:0 0 auto;display:inline-block;width:12px;font-size:20px;line-height:1;color:#fafafa;transition:transform .15s ease;}
.tjpf-node.is-open .tjpf-chevron{transform:rotate(90deg);}
.tjpf-node:not(.is-open) .tjpf-body{display:none;}
.tjpf-name{min-width:0;overflow-wrap:anywhere;}
.tjpf-body{display:flex;flex-direction:column;gap:10px;margin:8px 0 4px 12px;padding-left:12px;}
.tjpf-text{width:100%;min-height:110px;box-sizing:border-box;padding:10px 12px;background:#101010;border:1px solid #2a2a2a;border-radius:8px;color:#fafafa;font-family:var(--sans,inherit);font-size:14px;line-height:1.5;resize:vertical;white-space:pre-wrap;}
.tjpf-note{font-family:var(--sans,inherit);font-size:13px;color:#9a9a9a;}
.tjpf-meter{flex:0 0 auto;align-self:center;width:32px;height:32px;margin-right:10px;padding:0;display:inline-flex;align-items:center;justify-content:center;background:#101010;border:1px solid #2a2a2a;border-radius:6px;}
.tjpf-meter:hover{border-color:#bababa;}
.tjpf-meter-svg{display:block;width:100%;height:100%;overflow:visible;}
.tjpf-arrow line{stroke:currentColor;} .tjpf-arrow path{fill:currentColor;}
.tjpf-arrow--up{color:#4d94ff;} .tjpf-arrow--mid{color:#8a8a8a;} .tjpf-arrow--down{color:#fe1111;}
.tjpf-btns{display:flex;justify-content:flex-end;gap:8px;}
.tjpf-btn{padding:9px 16px;border-radius:5px;font-family:var(--mono,monospace);font-size:12px;cursor:pointer;background:transparent;border:1px solid #bababa;color:#fafafa;}
@media (max-width:640px){.tjpf-body{margin-left:6px;padding-left:8px;}.tjpf-card{padding:14px;}}
`;
  var styleTag = document.createElement('style');
  styleTag.textContent = CSS;
  document.head.appendChild(styleTag);

  // ── Compteur de biais (flèche tournante), code fourni par FXT ──────────
  var NS = 'http://www.w3.org/2000/svg';
  function svgEl(tag, attrs) {
    var e = document.createElementNS(NS, tag);
    Object.entries(attrs || {}).forEach(function (kv) {
      e.setAttribute(kv[0], kv[1]);
    });
    return e;
  }
  function meterAngle(v) {
    return -90 + v * 1.8;
  }
  function zoneClass(v) {
    return v < 40 ? 'up' : v > 60 ? 'down' : 'mid';
  }
  function buildMeter(v) {
    var b = document.createElement('div');
    b.className = 'tjpf-meter';
    b.title = 'Biais : ' + v + ' / 100';
    var svg = svgEl('svg', {
      viewBox: '-16 -16 32 32',
      class: 'tjpf-meter-svg tjpf-arrow tjpf-arrow--' + zoneClass(v),
      'aria-hidden': 'true'
    });
    var g = svgEl('g', {transform: 'rotate(' + meterAngle(v).toFixed(1) + ')'});
    g.appendChild(svgEl('line', {x1: -10, y1: 0, x2: 8, y2: 0, 'stroke-width': 3, 'stroke-linecap': 'round'}));
    g.appendChild(svgEl('path', {d: 'M4 -6 L12 0 L4 6 Z', stroke: 'none'}));
    svg.appendChild(g);
    b.appendChild(svg);
    b._g = g;
    b._svg = svg;
    return b;
  }
  function updateMeter(meterEl, v) {
    meterEl.title = 'Biais : ' + v + ' / 100';
    meterEl._svg.setAttribute('class', 'tjpf-meter-svg tjpf-arrow tjpf-arrow--' + zoneClass(v));
    meterEl._g.setAttribute('transform', 'rotate(' + meterAngle(v).toFixed(1) + ')');
  }

  function autoGrow(ta) {
    ta.style.height = 'auto';
    ta.style.height = ta.scrollHeight + 'px';
  }

  // ── Pop-up : overlay + carte, créés une seule fois ──────────────────────
  var overlayEl = null,
    titleEl = null,
    scrollEl = null,
    weekNoteTa = null;
  var rowsByName = {}; // name -> {node, toggle, chevron, meterEl|null, ta}
  var openRows = {}; // name -> true si déplié (conservé entre rafraîchissements)
  var refreshTimer = null;
  var currentWI = null; // semaine affichée dans la pop-up (null si fermée)
  var requestSeq = 0; // ignore les réponses d'une requête devenue obsolète

  function ensureOverlay() {
    if (overlayEl) return overlayEl;
    overlayEl = document.createElement('div');
    overlayEl.className = 'tjpf-overlay';
    overlayEl.id = 'fxtWeekOverlay';
    overlayEl.style.display = 'none';
    overlayEl.innerHTML =
      '<div class="tjpf-card" id="fxtWeekCard">' +
      '<div class="tjpf-title" id="fxtWeekTitle"></div>' +
      '<div class="tjpf-scroll" id="fxtWeekScroll"></div>' +
      '<div class="tjpf-btns"><button type="button" class="tjpf-btn" id="fxtWeekCloseBtn">Fermer</button></div>' +
      '</div>';
    document.body.appendChild(overlayEl);
    titleEl = overlayEl.querySelector('#fxtWeekTitle');
    scrollEl = overlayEl.querySelector('#fxtWeekScroll');
    overlayEl.querySelector('#fxtWeekCloseBtn').addEventListener('click', closePopup);
    // Clic sur le fond (hors de la carte) : referme.
    overlayEl.addEventListener('click', function (e) {
      if (e.target === overlayEl) closePopup();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && overlayEl.style.display !== 'none') closePopup();
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && currentWI) doFetch(currentWI);
    });
    return overlayEl;
  }

  function closePopup() {
    currentWI = null;
    rowsByName = {};
    openRows = {};
    weekNoteTa = null;
    if (refreshTimer) {
      clearInterval(refreshTimer);
      refreshTimer = null;
    }
    document.querySelectorAll('.cal-day.fxt-wk-active').forEach(function (c) {
      c.classList.remove('fxt-wk-active');
    });
    if (overlayEl) overlayEl.style.display = 'none';
  }

  function showNote(msg) {
    rowsByName = {};
    weekNoteTa = null;
    scrollEl.innerHTML = '';
    var n = document.createElement('div');
    n.className = 'tjpf-note';
    n.textContent = msg;
    scrollEl.appendChild(n);
  }

  function buildRow(tab) {
    var node = document.createElement('div');
    node.className = 'tjpf-node';
    var row = document.createElement('div');
    row.className = 'tjpf-row';
    var toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'tjpf-toggle';
    var chevron = document.createElement('span');
    chevron.className = 'tjpf-chevron';
    chevron.textContent = '›';
    var name = document.createElement('span');
    name.className = 'tjpf-name';
    name.textContent = tab.name;
    toggle.appendChild(chevron);
    toggle.appendChild(name);
    row.appendChild(toggle);
    var meterEl = null;
    if (tab.bias != null) {
      meterEl = buildMeter(tab.bias);
      row.appendChild(meterEl);
    }
    node.appendChild(row);
    var body = document.createElement('div');
    body.className = 'tjpf-body';
    var ta = document.createElement('textarea');
    ta.className = 'tjpf-text';
    ta.readOnly = true;
    ta.value = tab.note || '';
    body.appendChild(ta);
    node.appendChild(body);

    toggle.addEventListener('click', function () {
      var isOpen = node.classList.toggle('is-open');
      openRows[tab.name] = isOpen;
      if (isOpen) autoGrow(ta);
    });

    return {node: node, row: row, toggle: toggle, chevron: chevron, meterEl: meterEl, ta: ta};
  }

  function updateRow(r, tab) {
    if (r.ta.value !== (tab.note || '')) {
      r.ta.value = tab.note || '';
      if (r.node.classList.contains('is-open')) autoGrow(r.ta);
    }
    if (tab.bias != null) {
      if (r.meterEl) {
        updateMeter(r.meterEl, tab.bias);
      } else {
        r.meterEl = buildMeter(tab.bias);
        r.row.appendChild(r.meterEl);
      }
    } else if (r.meterEl) {
      r.meterEl.remove();
      r.meterEl = null;
    }
  }

  function renderTabsInto(scroll, tabs) {
    rowsByName = {};
    scroll.innerHTML = '';
    (tabs || []).forEach(function (tab) {
      var r = buildRow(tab);
      if (openRows[tab.name]) {
        r.node.classList.add('is-open');
        autoGrow(r.ta);
      }
      rowsByName[tab.name] = r;
      scroll.appendChild(r.node);
    });
  }

  function updateTabsInPlace(tabs) {
    var seen = {};
    (tabs || []).forEach(function (tab) {
      seen[tab.name] = true;
      var r = rowsByName[tab.name];
      if (r) {
        updateRow(r, tab);
      } else {
        // Nouvel onglet apparu entre deux rafraîchissements : on l'ajoute.
        r = buildRow(tab);
        rowsByName[tab.name] = r;
        scrollEl.appendChild(r.node);
      }
    });
    Object.keys(rowsByName).forEach(function (name) {
      if (!seen[name]) {
        rowsByName[name].node.remove();
        delete rowsByName[name];
        delete openRows[name];
      }
    });
  }

  function applyOk(d) {
    titleEl.textContent =
      'ANALYSE FONDAMENTALE · SEMAINE ' + (d.week != null ? d.week : '') + (d.month ? ' · ' + d.month : '') + (d.year != null ? ' ' + d.year : '');
    // Note générale de la semaine (si non vide), en premier enfant du scroll.
    if (d.weekNote) {
      if (!weekNoteTa) {
        weekNoteTa = document.createElement('textarea');
        weekNoteTa.className = 'tjpf-text';
        weekNoteTa.readOnly = true;
        scrollEl.insertBefore(weekNoteTa, scrollEl.firstChild);
      }
      if (weekNoteTa.value !== d.weekNote) weekNoteTa.value = d.weekNote;
      autoGrow(weekNoteTa);
    } else if (weekNoteTa) {
      weekNoteTa.remove();
      weekNoteTa = null;
    }
    var haveRows = Object.keys(rowsByName).length > 0;
    if (!haveRows) {
      renderTabsInto(scrollEl, d.tabs);
      // La note de semaine doit rester au-dessus des onglets : si elle vient
      // d'être (re)créée après un renderTabsInto qui a vidé le scroll, on la
      // replace en tête.
      if (weekNoteTa && scrollEl.firstChild !== weekNoteTa) scrollEl.insertBefore(weekNoteTa, scrollEl.firstChild);
    } else {
      updateTabsInPlace(d.tabs);
    }
  }

  async function doFetch(wi) {
    var mySeq = ++requestSeq;
    var isFirst = Object.keys(rowsByName).length === 0 && !weekNoteTa;
    if (isFirst) showNote('Chargement de l’analyse FXT…');
    try {
      var s = (await window.sb.auth.getSession()).data.session;
      var resp = await fetch(FXT_FN_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + (s && s.access_token),
          apikey: FXT_ANON_KEY
        },
        body: JSON.stringify({from: ymd(wi.mon), to: ymd(wi.sun)})
      });
      if (mySeq !== requestSeq || currentWI !== wi) return; // semaine changée entre-temps
      if (resp.status === 403) {
        showNote('Aucun compte FXT lié à cette adresse Google. Connecte-toi à FXT avec le même compte Google pour voir l’analyse.');
        return;
      }
      if (!resp.ok) {
        if (isFirst) showNote('Erreur de connexion à FXT. Réessaie plus tard.');
        return; // rafraîchissement raté : on garde l'affichage précédent
      }
      var out = await resp.json();
      if (mySeq !== requestSeq || currentWI !== wi) return;
      if (!out || !out.found) {
        showNote('Aucune analyse FXT pour cette semaine (du ' + frDate(wi.mon) + ' au ' + frDate(wi.sun) + ').');
        return;
      }
      applyOk(out);
    } catch (e) {
      if (mySeq !== requestSeq || currentWI !== wi) return;
      if (isFirst) showNote('Erreur de connexion à FXT. Réessaie plus tard.');
      // sinon : rafraîchissement raté, on garde l'affichage précédent
    }
  }

  function openWeek(cell, wi) {
    var isSameWeek = currentWI && ymd(currentWI.mon) === ymd(wi.mon);
    document.querySelectorAll('.cal-day.fxt-wk-active').forEach(function (c) {
      c.classList.remove('fxt-wk-active');
    });
    cell.classList.add('fxt-wk-active');
    ensureOverlay();
    if (!isSameWeek) {
      rowsByName = {};
      openRows = {};
      weekNoteTa = null;
    }
    currentWI = wi;
    overlayEl.style.display = 'flex';
    doFetch(wi);
    if (refreshTimer) clearInterval(refreshTimer);
    refreshTimer = setInterval(
      function () {
        if (currentWI) doFetch(currentWI);
      },
      window.__FXT_TEST_REFRESH_MS || REFRESH_MS // hook de test uniquement ; en prod, toujours REFRESH_MS
    );
  }

  document.addEventListener('click', function (e) {
    var cell = e.target.closest && e.target.closest('.cal-day');
    if (!cell) return;
    var wi = weekInfoFromCell(cell);
    if (!wi) return; // case Jour/Mois : pas concernée par FXT
    openWeek(cell, wi);
  });

  // Case active : léger contour (seule trace laissée dans le thème TJP).
  var st = document.createElement('style');
  st.textContent = '.cal-day.fxt-wk-active{outline:2px solid #4d94ff;outline-offset:-2px;}';
  document.head.appendChild(st);

  // Si on quitte le mode Semaine ou qu'on navigue (année suivante/précédente,
  // J/SEM/MOIS), les cases sont régénérées : la case mise en avant n'existe
  // plus, donc on referme la pop-up pour ne jamais la laisser ouverte sans
  // case correspondante.
  ['calPrev', 'calCur', 'calNext'].forEach(function (id) {
    var el = document.getElementById(id);
    if (!el || typeof MutationObserver === 'undefined') return;
    new MutationObserver(function () {
      if (currentWI) closePopup();
    }).observe(el, {childList: true});
  });
})();
