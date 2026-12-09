// ═══════════════════════════════════════════════════════════════════════
// DÉBUT / FIN DU TRADE — TJP · module additif
// ═══════════════════════════════════════════════════════════════════════
// Remplace l'affichage « Date » + « Heure » du formulaire de trade (nouveau
// trade ET fenêtre de modification) par deux cases : « Début » et « Fin ».
// Chaque case contient, à droite, un bouton calendrier et un bouton horloge (la valeur s'affiche à gauche) :
//   • 1er clic sur 📅 → affiche la date choisie dans l'espace restant ;
//     2e clic → ouvre le sélecteur de date pour la modifier.
//   • 1er clic sur 🕐 → affiche l'heure choisie ; 2e clic → ouvre le
//     sélecteur d'heure pour la modifier.
// Les fenêtres de choix reprennent les couleurs du calendrier de période des graphiques.
// Les vrais champs <input type="date|time"> restent dans la page (invisibles,
// mêmes id qu'avant) : toute la logique existante continue de les lire.
// La case garde exactement la taille des autres champs (un champ invisible
// de même style fixe sa hauteur).
// Couleur du bouton actif : réglable dans Thème → Général → Champs de formulaire
// (variable --fg-dtc-btn-active).
// Pour supprimer : retirer la balise <script src="trade-startend.js"> (et
// remettre l'ancien HTML Date/Heure).
// ═══════════════════════════════════════════════════════════════════════

(function () {
  'use strict';

  var ICON_CAL =
    '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="12" height="11" rx="1.6"/><path d="M2 6.5h12M5.2 1.8v2.4M10.8 1.8v2.4"/></svg>';
  var ICON_AMT =
    '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M8 1.6v12.8"/><path d="M11 4.7C10.5 3.8 9.4 3.2 8 3.2c-1.7 0-3 .9-3 2.2 0 3.1 6 1.6 6 4.7 0 1.3-1.4 2.3-3 2.3-1.5 0-2.7-.7-3.2-1.7"/></svg>';
  var ICON_CLK =
    '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6.2"/><path d="M8 4.4V8l2.4 1.6"/></svg>';

  var css =
    ':root{--fg-dtc-btn-active:#8b9bff;}' +
    '.dtc{position:relative;width:100%;}' +
    // champs réels : invisibles, mais ils fixent la taille de la case
    '.dtc .dtc-time{opacity:0;pointer-events:none;display:block;}' +
    '.dtc .dtc-date{position:absolute;left:0;top:0;width:100%;height:100%;opacity:0;pointer-events:none;}' +
    '.dtc-ui{position:absolute;inset:0;display:flex;align-items:center;gap:7px;box-sizing:border-box;padding:0 9px;' +
    'background:var(--fg-input-fg-select-fg-textarea-background,#0d1117);' +
    'border:1px solid var(--fg-input-fg-select-fg-textarea-border,#1e2a3a);border-radius:5px;' +
    'color:var(--fg-input-fg-select-fg-textarea-color,#e2e8f0);transition:border-color .15s;min-width:0;}' +
    '.dtc-ui:focus-within{border-color:var(--fg-input-focus-fg-select-focus-fg-t-bordercolo,#00e5a0);}' +
    '.dtc-b{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;flex:none;' +
    'width:18px;height:18px;cursor:pointer;color:var(--muted,#64748b);border-radius:4px;transition:color .15s;}' +
    '.dtc-b:hover{color:var(--text,#e2e8f0);}' +
    '.dtc-b.on{color:var(--fg-dtc-btn-active,#8b9bff);}' +
    '.dtc-b:focus-visible{outline:1px solid var(--fg-dtc-btn-active,#8b9bff);}' +
    '.dtc-v{flex:1;min-width:0;font-size:12px;font-family:var(--mono,monospace);white-space:nowrap;overflow:hidden;' +
    'text-overflow:ellipsis;text-align:left;color:var(--fg-input-fg-select-fg-textarea-color,#e2e8f0);}' +
    '.dtc-v:empty::before{content:"";}' +
    // listes Heures / Minutes de la fenêtre d'heure (couleurs = calendrier de période)
    '.dtc-cols{display:flex;gap:8px;}.dtc-col{flex:1;min-width:0;}' +
    '.dtc-list{max-height:182px;overflow-y:auto;display:flex;flex-direction:column;gap:2px;position:relative;' +
    'scrollbar-width:none;-ms-overflow-style:none;}' +
    '.dtc-list::-webkit-scrollbar{display:none;width:0;height:0;}' +
    '.dtc-list .pcal-day{flex:none;width:100%;}' +
    // Roue Heures/Minutes : l'heure ACTUELLE (.today) doit être en léger
    // relief (fond + texte en gras, l'ancien style de .sel) et l'heure
    // SÉLECTIONNÉE (.sel) doit être entourée (l'ancien style de .today) —
    // inversion demandée par l'utilisateur, uniquement sur cette roue (le
    // calendrier de dates, qui réutilise les mêmes classes globales
    // .pcal-day.today/.sel, garde son comportement d'origine : on réinitialise
    // donc explicitement chaque propriété ici plutôt que de compter sur le
    // fait qu'elle ne soit pas déjà posée par ces règles globales). Règle à
    // part pour le cas où l'heure actuelle EST l'heure sélectionnée : sans
    // elle, les deux règles ci-dessous (même spécificité) s'écraseraient
    // entre elles au lieu de combiner fond ET bordure comme avant l\'inversion.
    '.dtc-list .pcal-day.today{border-color:transparent;background:var(--pcal-sel-bg);color:var(--pcal-sel-tx);font-weight:700;}' +
    '.dtc-list .pcal-day.sel{background:transparent;color:var(--pcal-day-tx);font-weight:400;border-color:var(--pcal-today-bd);}' +
    '.dtc-list .pcal-day.today.sel{background:var(--pcal-sel-bg);color:var(--pcal-sel-tx);font-weight:700;border-color:var(--pcal-today-bd);}' +
    // Champs « Capital & Risk » : chaque case prend exactement la largeur de son titre
    // case « Fin » non remplie à l'ajout du trade : teinte rouge (couleurs des messages d'erreur du thème)
    '.dtc.dtc-err .dtc-ui{background:var(--toast-err-bg,#2a1218);border-color:var(--toast-err-bd,#6b2433);}' +
    '.dtc.dtc-err .dtc-v{color:var(--toast-err-tx,#fb7185);}' +
    '.dtc.dtc-err .dtc-b{color:var(--toast-err-tx,#fb7185);}' +
    '.fit-fg{width:max-content;}' +
    '.fit-fg>label{white-space:nowrap;display:block;width:max-content;}' +
    '.fit-fg>input{width:0!important;min-width:100%;box-sizing:border-box;}' +
    '.fit-fg>.dtc{width:100%;}' +
    '.fit-fg>.dtc .dtc-time{height:var(--fit-h,auto);box-sizing:border-box;padding-top:0;padding-bottom:0;}' +
    // saisie du montant (bouton $) dans la case
    '.dtc-ed{all:unset;box-sizing:border-box;flex:1;min-width:0;font-size:12px;font-family:var(--mono,monospace);' +
    'color:var(--fg-input-fg-select-fg-textarea-color,#e2e8f0);border-bottom:1px solid var(--fg-dtc-btn-active,#8b9bff);}';

  function injectCss() {
    if (document.getElementById('dtc-css')) return;
    var s = document.createElement('style');
    s.id = 'dtc-css';
    s.textContent = css;
    document.head.appendChild(s);
  }

  function fmtDate(v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || '');
    return m ? m[3] + '/' + m[2] + '/' + m[1] : '';
  }

  // ── Fenêtres de choix (date / heure) ────────────────────────────────
  // Elles réutilisent EXACTEMENT les classes du calendrier de période des
  // graphiques (.pcal-pop, .pcal-day, .pcal-title... définies dans
  // period-calendar.js) : mêmes couleurs, mêmes bordures, mêmes cases
  // sélectionnées, et elles se règlent au même endroit (Paramètres → Thème →
  // Track Record → « Calendrier de période »). Si ce module est absent, on
  // retombe sur le sélecteur natif du navigateur.
  var MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  var JOURS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
  var pop = null, popInp = null, popAnchor = null;

  function p2(n) {
    return (n < 10 ? '0' : '') + n;
  }
  function ymd(y, m, d) {
    return y + '-' + p2(m + 1) + '-' + p2(d);
  }
  function todayStr() {
    var n = new Date();
    return ymd(n.getFullYear(), n.getMonth(), n.getDate());
  }
  function mk(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    if (tag === 'button') e.type = 'button';
    return e;
  }
  function setValue(inp, v) {
    inp.value = v;
    inp.dispatchEvent(new Event('input', {bubbles: true}));
    inp.dispatchEvent(new Event('change', {bubbles: true}));
  }
  function themed() {
    return !!document.getElementById('tjp-period-calendar-style');
  }

  function closePop() {
    if (pop && pop.parentNode) pop.parentNode.removeChild(pop);
    pop = popInp = popAnchor = null;
    document.removeEventListener('pointerdown', onOutside, true);
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', place);
    window.removeEventListener('scroll', place, true);
  }
  function onOutside(e) {
    if (!pop) return;
    var t = e.target;
    if (pop.contains(t) || (popAnchor && popAnchor.contains(t))) return;
    closePop();
  }
  function onKey(e) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      closePop();
    }
  }
  function place() {
    if (!pop || !popAnchor) return;
    var r = popAnchor.getBoundingClientRect();
    var pw = pop.offsetWidth, ph = pop.offsetHeight;
    var left = Math.max(8, Math.min(r.left, window.innerWidth - pw - 8));
    var top = r.bottom + 6;
    if (top + ph > window.innerHeight - 8) top = Math.max(8, r.top - ph - 6);
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
  }
  function footer(inp, hint) {
    var foot = mk('div', 'pcal-foot');
    foot.appendChild(mk('div', 'pcal-hint', hint));
    var clear = mk('button', 'pcal-clear', 'Effacer');
    clear.addEventListener('click', function () {
      setValue(inp, '');
      closePop();
    });
    foot.appendChild(clear);
    return foot;
  }

  function renderDatePop(inp, view) {
    pop.textContent = '';
    var y = view.y, m = view.m;
    var head = mk('div', 'pcal-head');
    function nav(label, delta, title) {
      var b = mk('button', 'pcal-nav', label);
      b.title = title;
      b.addEventListener('click', function () {
        var total = view.y * 12 + view.m + delta;
        view.y = Math.floor(total / 12);
        view.m = ((total % 12) + 12) % 12;
        renderDatePop(inp, view);
        place();
      });
      return b;
    }
    head.appendChild(nav('«', -12, 'Année précédente'));
    head.appendChild(nav('‹', -1, 'Mois précédent'));
    head.appendChild(mk('div', 'pcal-title', MOIS[m] + ' ' + y));
    head.appendChild(nav('›', 1, 'Mois suivant'));
    head.appendChild(nav('»', 12, 'Année suivante'));
    pop.appendChild(head);

    var grid = mk('div', 'pcal-grid');
    JOURS.forEach(function (j) {
      grid.appendChild(mk('div', 'pcal-wd', j));
    });
    var lead = (new Date(y, m, 1).getDay() + 6) % 7; // semaine qui commence le lundi
    var nd = new Date(y, m + 1, 0).getDate();
    var today = todayStr();
    var cur = inp.value;
    var i;
    for (i = 0; i < lead; i++) grid.appendChild(mk('div', 'pcal-blank'));
    for (var d = 1; d <= nd; d++) {
      var ds = ymd(y, m, d);
      var c = mk('button', 'pcal-day' + (ds === today ? ' today' : '') + (ds === cur ? ' sel' : ''), String(d));
      c.addEventListener(
        'click',
        (function (v) {
          return function () {
            setValue(inp, v);
            closePop();
          };
        })(ds)
      );
      grid.appendChild(c);
    }
    for (i = lead + nd; i < 42; i++) grid.appendChild(mk('div', 'pcal-blank'));
    pop.appendChild(grid);
    pop.appendChild(footer(inp, 'Choisis le jour'));
  }

  function renderTimePop(inp) {
    pop.textContent = '';
    var head = mk('div', 'pcal-head');
    head.appendChild(mk('div', 'pcal-title', 'Heure'));
    pop.appendChild(head);

    function cur() {
      var m = /^(\d{2}):(\d{2})/.exec(inp.value || '');
      return m ? {h: m[1], m: m[2]} : null;
    }
    var now = new Date();
    var cols = mk('div', 'dtc-cols');
    var lists = {}, counts = {};
    var STEP = 28; // hauteur d'une case (26) + espace (2)
    function column(key, label, count, nowVal) {
      var col = mk('div', 'dtc-col');
      col.appendChild(mk('div', 'pcal-wd', label));
      var list = mk('div', 'dtc-list');
      // Liste en BOUCLE : 3 copies bout à bout ; quand on sort de la copie du
      // milieu, on saute d'une copie (invisible) → 23 → 00 et 59 → 00 sans fin.
      for (var rep3 = 0; rep3 < 3; rep3++) {
        for (var v = 0; v < count; v++) {
          var t = p2(v);
          var b = mk('button', 'pcal-day' + (t === nowVal ? ' today' : ''), t);
          b.dataset.v = t;
          b.addEventListener(
            'click',
            (function (val) {
              return function () {
                var c = cur();
                if (key === 'h') {
                  setValue(inp, val + ':' + (c ? c.m : '00'));
                  mark();
                  center('h');
                } else {
                  setValue(inp, (c ? c.h : p2(now.getHours())) + ':' + val);
                  closePop();
                }
              };
            })(t)
          );
          list.appendChild(b);
        }
      }
      var copyH = count * STEP;
      // Effet de roue : plus une case est loin du centre, plus elle s'éloigne
      // (réduite, pivotée, estompée), comme sur un cylindre qui tourne.
      function wheelFx() {
        var H = list.clientHeight || 182;
        var mid = list.scrollTop + H / 2;
        var from = Math.max(0, Math.floor(list.scrollTop / STEP) - 1);
        var to = Math.min(list.children.length - 1, Math.ceil((list.scrollTop + H) / STEP) + 1);
        for (var i = from; i <= to; i++) {
          var d = (i * STEP + 13 - mid) / (H / 2); // -1 (haut) … 0 (centre) … 1 (bas)
          if (d > 1.2) d = 1.2;
          else if (d < -1.2) d = -1.2;
          var a = Math.abs(d);
          var st = list.children[i].style;
          st.transform = 'perspective(260px) rotateX(' + (-d * 58).toFixed(1) + 'deg) scale(' + (1 - 0.28 * a).toFixed(3) + ')';
          st.opacity = Math.max(0.12, 1 - 0.85 * a * a).toFixed(2);
        }
      }
      list._fx = wheelFx;
      list.addEventListener('scroll', function () {
        if (list.scrollTop < copyH) list.scrollTop += copyH;
        else if (list.scrollTop >= 2 * copyH) list.scrollTop -= copyH;
        wheelFx();
      });
      // Un cran de molette = avancer d'exactement une case (au lieu du défilement
      // natif, dont l'amplitude varie selon le système/navigateur).
      list.addEventListener(
        'wheel',
        function (e) {
          e.preventDefault();
          list.scrollTop += (e.deltaY > 0 ? 1 : -1) * STEP;
        },
        {passive: false}
      );
      col.appendChild(list);
      cols.appendChild(col);
      lists[key] = list;
      counts[key] = count;
    }
    column('h', 'Heures', 24, p2(now.getHours()));
    column('m', 'Minutes', 60, p2(now.getMinutes()));
    pop.appendChild(cols);
    pop.appendChild(footer(inp, 'Choisis l’heure, puis les minutes'));

    function mark() {
      var c = cur();
      ['h', 'm'].forEach(function (k) {
        Array.prototype.forEach.call(lists[k].children, function (b) {
          b.classList.toggle('sel', !!c && b.dataset.v === c[k]);
        });
      });
    }
    mark();
    // Place la valeur choisie (ou l'heure actuelle) au milieu de la copie centrale
    function center(k) {
      var c = cur();
      var v = c ? parseInt(c[k], 10) : k === 'h' ? now.getHours() : now.getMinutes();
      var list = lists[k];
      list.scrollTop = counts[k] * STEP + v * STEP - (list.clientHeight - 26) / 2;
      list._fx();
    }
    return function scrollToSel() {
      center('h');
      center('m');
    };
  }

  // kind : 'date' | 'time' ; anchor : la case (pour placer la fenêtre)
  function openPicker(kind, inp, anchor) {
    if (pop && popInp === inp) {
      closePop(); // 3e clic : on referme
      return;
    }
    closePop();
    if (!themed()) {
      try {
        if (inp.showPicker) {
          inp.showPicker();
          return;
        }
      } catch (e) {}
      try {
        inp.focus();
        inp.click();
      } catch (e) {}
      return;
    }
    pop = mk('div', 'pcal-pop');
    pop.style.zIndex = '20000';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', kind === 'date' ? 'Choisir la date' : "Choisir l'heure");
    popInp = inp;
    popAnchor = anchor;
    document.body.appendChild(pop);
    var after = null;
    if (kind === 'date') {
      var ref = /^\d{4}-\d{2}-\d{2}$/.test(inp.value) ? inp.value : todayStr();
      renderDatePop(inp, {y: parseInt(ref.slice(0, 4), 10), m: parseInt(ref.slice(5, 7), 10) - 1});
    } else {
      after = renderTimePop(inp);
    }
    place();
    if (after) after();
    document.addEventListener('pointerdown', onOutside, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
  }

  // Construit l'interface d'une case à partir de son conteneur .dtc
  function build(box) {
    if (box._dtc) return;
    box._dtc = true;
    var dEl = box.querySelector('.dtc-date');
    var tEl = box.querySelector('.dtc-time');
    if (!dEl || !tEl) return;

    var ui = document.createElement('div');
    ui.className = 'dtc-ui';
    ui.innerHTML =
      '<span class="dtc-v"></span>' +
      '<button type="button" class="dtc-b" data-k="date" title="Date" aria-label="Date">' + ICON_CAL + '</button>' +
      '<button type="button" class="dtc-b" data-k="time" title="Heure" aria-label="Heure">' + ICON_CLK + '</button>' +
      (box.getAttribute('data-amt')
        ? '<button type="button" class="dtc-b" data-k="amt" title="Montant" aria-label="Montant">' + ICON_AMT + '</button>'
        : '');
    box.appendChild(ui);
    var aEl = box.getAttribute('data-amt') ? document.getElementById(box.getAttribute('data-amt')) : null;
    var bA = ui.querySelector('[data-k="amt"]');

    var bD = ui.querySelector('[data-k="date"]');
    var bT = ui.querySelector('[data-k="time"]');
    var out = ui.querySelector('.dtc-v');
    var shown = 'date'; // '' | 'date' | 'time' — la date est affichée par défaut (pas besoin d'un 1er clic juste pour la voir) ; un clic dessus propose donc directement de la modifier

    function render() {
      if (out.isContentEditable) return; // saisie du montant en cours : on n'écrase rien
      var ro = !!box.closest('.cp-readonly'); // fiche en lecture seule : tout est affiché
      var txt;
      if (ro) txt = [fmtDate(dEl.value), tEl.value].filter(Boolean).join(' · ');
      else if (shown === 'date') txt = fmtDate(dEl.value);
      else if (shown === 'time') txt = tEl.value;
      else if (shown === 'amt' && aEl) txt = aEl.value ? String(aEl.value).replace('.', ',') + ' €' : '';
      else txt = '';
      if (bA) bA.classList.toggle('on', shown === 'amt');
      if (out.textContent !== txt) out.textContent = txt;
      var title = shown === 'date' ? 'Date — clique à nouveau pour modifier' : 'Date';
      bD.classList.toggle('on', shown === 'date');
      bT.classList.toggle('on', shown === 'time');
      bD.title = title;
      bT.title = shown === 'time' ? 'Heure — clique à nouveau pour modifier' : 'Heure';
    }
    box._dtcRender = render;

    function click(which, inp) {
      return function (e) {
        e.preventDefault();
        if (shown !== which) {
          shown = which; // 1er clic : on affiche la valeur
          render();
        } else {
          openPicker(which, inp, ui); // 2e clic : on propose de modifier
        }
      };
    }
    // Montant : 1er clic → affiche ; 2e clic → la valeur devient modifiable sur place
    function editAmount() {
      if (out.isContentEditable) return;
      out.textContent = aEl.value ? String(aEl.value).replace('.', ',') : '';
      out.contentEditable = 'true';
      out.spellcheck = false;
      out.setAttribute('inputmode', 'decimal');
      out.style.cursor = 'text';
      out.style.outline = 'none';
      out.style.textOverflow = 'clip';
      out.focus();
      var sel = window.getSelection(),
        rg = document.createRange();
      rg.selectNodeContents(out);
      rg.collapse(false); // curseur clignotant à la fin
      sel.removeAllRanges();
      sel.addRange(rg);
      var done = false;
      function onInput() {
        var clean = out.textContent.replace(/[^0-9.,\-−–\s]/g, '');
        if (clean !== out.textContent) {
          out.textContent = clean;
          var r2 = document.createRange();
          r2.selectNodeContents(out);
          r2.collapse(false);
          sel.removeAllRanges();
          sel.addRange(r2);
        }
      }
      function commit() {
        if (done) return;
        done = true;
        out.removeEventListener('input', onInput);
        out.removeEventListener('blur', commit);
        out.removeEventListener('keydown', onKey);
        var raw = String(out.textContent || '').replace(/\s/g, '').replace(',', '.').replace(/^[−–]/, '-');
        var num = parseFloat(raw);
        aEl.value = isNaN(num) ? '' : aEl.type === 'number' ? String(num) : raw;
        out.contentEditable = 'false';
        out.style.cursor = '';
        out.style.textOverflow = '';
        render();
      }
      function onKey(e) {
        if (e.key === 'Enter' || e.key === 'Escape') {
          e.preventDefault();
          commit();
          out.blur();
        }
      }
      out.addEventListener('input', onInput);
      out.addEventListener('blur', commit);
      out.addEventListener('keydown', onKey);
    }
    if (bA && aEl)
      bA.addEventListener('click', function (e) {
        e.preventDefault();
        if (shown !== 'amt') {
          shown = 'amt';
          render();
        } else editAmount();
      });
    bD.addEventListener('click', click('date', dEl));
    bT.addEventListener('click', click('time', tEl));
    dEl.addEventListener('change', render);
    tEl.addEventListener('change', render);
    dEl.addEventListener('input', render);
    tEl.addEventListener('input', render);
    render();
  }

  function scan() {
    var list = document.querySelectorAll('.dtc');
    for (var i = 0; i < list.length; i++) build(list[i]);
  }

  // Les valeurs sont aussi modifiées par le code (nouveau trade, ouverture
  // d'un trade à modifier) sans événement : on resynchronise l'affichage.
  function refreshAll() {
    // « Payout » : même largeur que « Modification du capital » (harmonie)
    // Les cases date/heure/montant ont exactement la hauteur des autres champs de la ligne
    var cap = document.getElementById('capInput');
    if (cap && cap.offsetHeight > 0) document.documentElement.style.setProperty('--fit-h', cap.offsetHeight + 'px');
    // Chaque case = largeur de son titre + un quart (5/4)
    var fgs = document.querySelectorAll('.fit-fg');
    for (var q = 0; q < fgs.length; q++) {
      var lb = fgs[q].querySelector(':scope>label');
      if (lb && lb.offsetWidth > 0) {
        var wq = Math.round(lb.offsetWidth * 1.25) + 'px';
        if (fgs[q].style.width !== wq) fgs[q].style.width = wq;
      }
    }
    // « Payout » : même largeur que « Modification du capital » (harmonie)
    var dep = document.getElementById('depositFg'),
      pay = document.getElementById('payoutFg');
    if (dep && pay && dep.offsetWidth > 0) {
      var w = dep.getBoundingClientRect().width + 'px';
      if (pay.style.width !== w) pay.style.width = w;
    }
    var list = document.querySelectorAll('.dtc');
    for (var i = 0; i < list.length; i++) {
      // l'heure de fin est remplie : on retire la teinte d'erreur
      if (list[i].classList.contains('dtc-err')) {
        var te = list[i].querySelector('.dtc-time');
        if (te && te.value) list[i].classList.remove('dtc-err');
      }
      if (list[i]._dtcRender) list[i]._dtcRender();
    }
  }

  function init() {
    injectCss();
    scan();
    setInterval(refreshAll, 300);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
