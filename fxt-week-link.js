// ═══════════════════════════════════════════════════════════════════════
// LIAISON TJP → FOREX TERMINAL (FXT) — module additif, zéro-édition
// ═══════════════════════════════════════════════════════════════════════
// Dans le Calendrier, en mode SEM (une case par semaine, voir
// calendar-timeframes.js), un clic sur une case semaine affiche un panneau
// repliable avec l'analyse fondamentale de cette semaine, saisie dans
// Forex Terminal (FXT) : note générale + une ligne par devise (biais haussier
// / baissier, note).
//
// Autorisation : automatique côté FXT, basée sur l'adresse Google vérifiée
// commune aux deux comptes — TJP n'envoie à FXT que son jeton de connexion
// et les deux dates (lundi/dimanche) de la semaine demandée. Aucune autre
// donnée TJP n'est transmise, et rien n'est stocké côté TJP (juste un cache
// mémoire, en RAM, qui se vide à chaque rechargement de page).
//
// N'édite aucun fichier existant : repère les cases semaine déjà dessinées
// par calendar-timeframes.js (label "S<numéro>" dans .cal-day-num, à
// l'intérieur de #calPrev/#calCur/#calNext dont l'en-tête .cal-month-header
// donne l'année) et calcule lundi/dimanche par le même algorithme ISO que ce
// fichier, puis ajoute un panneau sous la grille (dans .cal-outer).

(function () {
  'use strict';

  // ► URL de l'Edge Function FXT (lecture seule) et sa clé anon publique
  //   (projet fuxnyuxcqydzoctedmsp — clé publique, prévue pour être dans le
  //   code d'une page web).
  var FXT_FN_URL = 'https://fuxnyuxcqydzoctedmsp.supabase.co/functions/v1/fxt-week-analysis';
  var FXT_ANON_KEY =
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZ1eG55dXhjcXlkem9jdGVkbXNwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODk1NDM2ODUsImV4cCI6MjEwNTExOTY4NX0.ac2FOjpaR93sut0yDMSn8EKR_SM4948sbR64t9rLC64';

  var DAY_MS = 864e5;

  function esc(s) {
    return typeof escapeHtml === 'function'
      ? escapeHtml(String(s == null ? '' : s))
      : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
          return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c];
        });
  }
  // Texte libre (notes FXT) : échappé puis retours à la ligne conservés via <br>.
  // Jamais injecté comme HTML brut — on passe quand même par DOMPurify en plus
  // de l'échappement, par prudence (défense en profondeur), avant insertion.
  function escText(s) {
    var h = esc(s == null ? '' : s).replace(/\r\n|\r|\n/g, '<br>');
    if (typeof DOMPurify !== 'undefined' && DOMPurify.sanitize) {
      return DOMPurify.sanitize(h, {ALLOWED_TAGS: ['br'], ALLOWED_ATTR: []});
    }
    return h;
  }

  // ── Semaines ISO (même algorithme que calendar-timeframes.js) ──────────
  // Lundi de la semaine ISO W de l'année Y.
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

  // ── Panneau : créé une seule fois, ajouté en bas de .cal-outer ─────────
  var panelEl = null,
    openKey = null;
  function ensurePanel() {
    if (panelEl && document.body.contains(panelEl)) return panelEl;
    var outer = document.querySelector('.cal-outer');
    if (!outer) return null;
    panelEl = document.createElement('div');
    panelEl.className = 'card';
    panelEl.id = 'fxtWeekPanel';
    panelEl.style.display = 'none';
    panelEl.innerHTML =
      '<div class="card-header"><div class="card-title" id="fxtWeekTitle">ANALYSE FONDAMENTALE (FXT)</div>' +
      '<button type="button" class="cal-arr" id="fxtWeekClose" title="Fermer" aria-label="Fermer">✕</button></div>' +
      '<div class="card-body" id="fxtWeekBody"></div>';
    outer.appendChild(panelEl);
    panelEl.querySelector('#fxtWeekClose').addEventListener('click', closePanel);
    return panelEl;
  }
  function closePanel() {
    openKey = null;
    document.querySelectorAll('.cal-day.fxt-wk-active').forEach(function (c) {
      c.classList.remove('fxt-wk-active');
    });
    if (panelEl) panelEl.style.display = 'none';
  }
  function setBody(html) {
    var body = document.getElementById('fxtWeekBody');
    if (body) body.innerHTML = html;
  }

  // ── Cache mémoire (RAM, vidé au rechargement de la page) ───────────────
  var cache = {}; // key "from_to" -> {state:'ok'|'empty'|'forbidden'|'error', data}

  // bias : nombre de 0 à 100 (compteur de biais personnel FXT, par compte),
  // ou null si aucun compteur n'est posé pour cette devise.
  // 0 = très haussier, 50 = neutre, 100 = très baissier.
  function biasHtml(bias) {
    if (bias == null) return '';
    if (bias < 50) return '<span class="pos">▲ haussier · ' + esc(bias) + '</span>';
    if (bias > 50) return '<span class="neg">▼ baissier · ' + esc(bias) + '</span>';
    return '<span style="color:var(--muted)">– neutre · ' + esc(bias) + '</span>';
  }
  function renderResult(info, wi) {
    if (info.state === 'forbidden') {
      return (
        '<div style="color:var(--red);font-size:12px;">Aucun compte FXT lié à cette adresse Google. ' +
        'Connecte-toi à FXT avec le même compte Google pour voir l’analyse.</div>'
      );
    }
    if (info.state === 'error') {
      return '<div style="color:var(--red);font-size:12px;">Erreur de connexion à FXT. Réessaie plus tard.</div>';
    }
    if (info.state === 'empty') {
      return '<div style="font-size:12px;color:var(--muted);">Aucune analyse FXT pour cette semaine' +
        ' (du ' + esc(frDate(wi.mon)) + ' au ' + esc(frDate(wi.sun)) + ').</div>';
    }
    var d = info.data;
    var curHtml = '';
    if (d.currencies && typeof d.currencies === 'object') {
      curHtml = Object.keys(d.currencies)
        .map(function (code) {
          var c = d.currencies[code] || {};
          return (
            '<div style="padding:6px 0;border-top:1px solid var(--card-header-borderbott);">' +
            '<div style="display:flex;gap:8px;align-items:center;font-size:12px;">' +
            '<span style="font-family:var(--mono);font-weight:700;">' + esc(code) + '</span>' +
            biasHtml(c.bias) +
            '</div>' +
            '<div style="font-size:12px;margin-top:2px;">' + (c.note ? escText(c.note) : '<span style="color:var(--muted);">—</span>') + '</div>' +
            '</div>'
          );
        })
        .join('');
    }
    return (
      '<div style="font-size:11px;color:var(--muted);margin-bottom:8px;">Semaine ' + esc(d.week || '') +
      (d.month ? ' — ' + esc(d.month) + ' ' + esc(d.year || '') : '') + '</div>' +
      (d.weekNote ? '<div style="font-size:12px;margin-bottom:6px;">' + escText(d.weekNote) + '</div>' : '') +
      curHtml
    );
  }

  async function fetchWeek(wi) {
    var key = ymd(wi.mon) + '_' + ymd(wi.sun);
    if (cache[key]) return cache[key];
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
      if (resp.status === 403) {
        cache[key] = {state: 'forbidden'};
        return cache[key];
      }
      if (!resp.ok) {
        cache[key] = {state: 'error'};
        return cache[key];
      }
      var out = await resp.json();
      cache[key] = out && out.found ? {state: 'ok', data: out} : {state: 'empty'};
      return cache[key];
    } catch (e) {
      // Erreur réseau : ne jamais mettre en cache (on retentera au prochain clic).
      return {state: 'error'};
    }
  }

  async function openWeek(cell, wi) {
    var key = ymd(wi.mon) + '_' + ymd(wi.sun);
    var panel = ensurePanel();
    if (!panel) return;
    if (openKey === key && panel.style.display !== 'none') {
      closePanel();
      return;
    }
    document.querySelectorAll('.cal-day.fxt-wk-active').forEach(function (c) {
      c.classList.remove('fxt-wk-active');
    });
    cell.classList.add('fxt-wk-active');
    openKey = key;
    panel.style.display = '';
    document.getElementById('fxtWeekTitle').textContent =
      'ANALYSE FONDAMENTALE (FXT) — SEMAINE ' + wi.week + ' (' + frDate(wi.mon) + ' – ' + frDate(wi.sun) + ')';
    var cached = cache[key];
    if (cached) {
      setBody(renderResult(cached, wi));
    } else {
      setBody('<div style="font-size:12px;color:var(--muted);">Chargement de l’analyse FXT…</div>');
    }
    var res = await fetchWeek(wi);
    // La semaine affichée a pu changer entre-temps (clic sur une autre case) :
    // on ne remplace le contenu que si c'est toujours la bonne.
    if (openKey === key) setBody(renderResult(res, wi));
  }

  document.addEventListener('click', function (e) {
    var cell = e.target.closest && e.target.closest('.cal-day');
    if (!cell) return;
    var wi = weekInfoFromCell(cell);
    if (!wi) return; // case Jour/Mois : pas concernée par FXT
    openWeek(cell, wi);
  });

  // Case active : léger contour, avec les couleurs de thème déjà existantes.
  var st = document.createElement('style');
  st.textContent = '.cal-day.fxt-wk-active{outline:2px solid var(--cal-day-pos-cal-pnl-color,currentColor);outline-offset:-2px;}';
  document.head.appendChild(st);

  // Si on quitte le mode Semaine ou qu'on navigue (année suivante/précédente,
  // J/SEM/MOIS), les cases sont régénérées : la case mise en avant n'existe
  // plus, donc on referme le panneau pour ne jamais laisser une analyse
  // affichée sans case correspondante.
  ['calPrev', 'calCur', 'calNext'].forEach(function (id) {
    var el = document.getElementById(id);
    if (!el || typeof MutationObserver === 'undefined') return;
    new MutationObserver(function () {
      if (openKey) closePanel();
    }).observe(el, {childList: true});
  });
})();
