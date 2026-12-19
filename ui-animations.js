// ═══════════════════════════════════════════════════════════════════════
// PETITES ANIMATIONS UI PARTAGÉES
// ═══════════════════════════════════════════════════════════════════════
// Module entièrement additif : n'importe quelle vue peut simplement poser
// les classes .tjp-stagger-in / .tjp-bubble-in sur ses éléments (avec un
// style="animation-delay:…ms" par index) pour profiter des mêmes effets,
// sans dupliquer les @keyframes partout. Contient aussi le plugin Chart.js
// qui dessine une ligne de survol (verticale ou horizontale selon le
// graphique) sans toucher à la configuration de chaque graphique.

(function () {
  const CSS = `
/* "Escalier" : utilisé pour les lignes du Journal de trading, le Top 5 /
   Pires 5 trades, et la liste des conversations d'Analyse IA. Chaque
   élément se déplie depuis la gauche, avec un délai croissant posé en
   ligne (animation-delay) par l'appelant. */
@keyframes tjpStaggerIn{
  from{opacity:0;transform:translateX(-16px);}
  to{opacity:1;transform:translateX(0);}
}
.tjp-stagger-in{animation:tjpStaggerIn .36s ease-out both;}

/* "Bulle qui éclate" : utilisé pour les cases du Calendrier. Arrive de
   loin (toute petite), grossit un peu trop, puis revient à sa taille. */
@keyframes tjpBubbleIn{
  0%{opacity:0;transform:scale(.18);}
  55%{opacity:1;transform:scale(1.16);}
  78%{transform:scale(.94);}
  100%{opacity:1;transform:scale(1);}
}
.tjp-bubble-in{animation:tjpBubbleIn .5s cubic-bezier(.34,1.56,.64,1) both;}

/* ── Feuille de calendrier qui s'arrache et tombe ── */
.tjp-sheet{position:fixed;z-index:99999;pointer-events:none;box-sizing:border-box;
  border:1.5px solid currentColor;border-radius:2px;background:rgba(255,255,255,.92);
  transform-origin:0 0;animation:tjpSheetTear 1.15s cubic-bezier(.4,.1,.6,1) forwards;
  box-shadow:0 2px 6px rgba(0,0,0,.35);}
.tjp-sheet::before{content:"";position:absolute;left:12%;right:12%;top:30%;height:2px;
  background:currentColor;opacity:.55;box-shadow:0 4px 0 currentColor,0 8px 0 currentColor;}
@keyframes tjpSheetTear{
  0%{transform:translate(0,0) rotate(0);opacity:1;}
  22%{transform:translate(0,0) rotate(-14deg);opacity:1;}
  38%{transform:translate(1px,2px) rotate(-22deg);opacity:1;}
  100%{transform:translate(14px,70px) rotate(58deg);opacity:0;}
}

/* ── Horloge : la grande aiguille fait un tour complet ── */
.tjp-minute{transform-box:view-box;transform-origin:8px 8px;}
.tjp-clock-spin .tjp-minute{animation:tjpMinuteTurn .9s cubic-bezier(.45,.05,.35,1);}
@keyframes tjpMinuteTurn{from{transform:rotate(0);}to{transform:rotate(360deg);}}

/* ── Stylo : écrit une ligne, laisse une traînée blanche, revient ── */
.tjp-pen-on{display:inline-block;animation:tjpPenMove .8s ease-in-out;}
@keyframes tjpPenMove{
  0%{transform:translate(0,0) rotate(0);}
  12%{transform:translate(0,2px) rotate(-18deg);}
  28%{transform:translate(5px,0) rotate(-8deg);}
  42%{transform:translate(10px,3px) rotate(-18deg);}
  56%{transform:translate(15px,0) rotate(-8deg);}
  70%{transform:translate(20px,3px) rotate(-18deg);}
  100%{transform:translate(0,0) rotate(0);}
}
.tjp-trail{position:fixed;z-index:99998;pointer-events:none;overflow:visible;}
.tjp-trail path{fill:none;stroke:#fff;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;
  filter:drop-shadow(0 0 2px rgba(255,255,255,.6));
  stroke-dasharray:var(--len);stroke-dashoffset:var(--len);
  animation:tjpTrailDraw .55s .1s ease-out forwards,tjpTrailFade .5s .75s ease-in forwards;}
@keyframes tjpTrailDraw{to{stroke-dashoffset:0;}}
@keyframes tjpTrailFade{to{opacity:0;}}
@media (prefers-reduced-motion:reduce){
  .tjp-sheet,.tjp-clock-spin .tjp-minute,.tjp-pen-on{animation:none!important;}
}
`;

  function injectCss() {
    if (document.getElementById('tjpAnimCss')) return;
    const st = document.createElement('style');
    st.id = 'tjpAnimCss';
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  injectCss();


  // ── Clics animés ──
  const reduce = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NS = 'http://www.w3.org/2000/svg';

  // 1) Bouton calendrier : la feuille s'arrache doucement et tombe.
  function tearSheet(btn) {
    const svg = btn.querySelector('svg');
    const r = (svg || btn).getBoundingClientRect();
    if (!r.width) return;
    const w = Math.max(10, r.width * 0.72), h = Math.max(10, r.height * 0.72);
    const sh = document.createElement('div');
    sh.className = 'tjp-sheet';
    sh.style.left = (r.left + (r.width - w) / 2) + 'px';
    sh.style.top = (r.top + (r.height - h) / 2) + 'px';
    sh.style.width = w + 'px';
    sh.style.height = h + 'px';
    sh.style.color = getComputedStyle(btn).color;
    document.body.appendChild(sh);
    setTimeout(() => sh.remove(), 1250);
  }

  // 2) Horloge : la grande aiguille (le trait vertical) fait un tour complet.
  function spinClock(btn) {
    const svg = btn.querySelector('svg');
    if (!svg) return;
    if (!svg.querySelector('.tjp-minute')) {
      const hand = [...svg.querySelectorAll('path')].find(p => /M8 4\.4V8/.test(p.getAttribute('d') || ''));
      if (!hand) return;
      const min = document.createElementNS(NS, 'path');
      min.setAttribute('d', 'M8 8V4.4');
      min.setAttribute('class', 'tjp-minute');
      hand.setAttribute('d', 'M8 8l2.4 1.6');
      hand.after(min);
    }
    svg.classList.remove('tjp-clock-spin');
    void svg.getBoundingClientRect();
    svg.classList.add('tjp-clock-spin');
    setTimeout(() => svg.classList.remove('tjp-clock-spin'), 1000);
  }

  // 3) Stylo ✎ : écrit un trait ondulé qui reste au sol (blanc) puis s'efface.
  function writePen(btn) {
    if (!btn.querySelector('.tjp-pen-glyph')) {
      btn.innerHTML = '<span class="tjp-pen-glyph">' + btn.innerHTML + '</span>';
    }
    const g = btn.querySelector('.tjp-pen-glyph');
    g.classList.remove('tjp-pen-on');
    void g.offsetWidth;
    g.classList.add('tjp-pen-on');
    setTimeout(() => g.classList.remove('tjp-pen-on'), 900);
    const r = btn.getBoundingClientRect();
    const W = 24, H = 8;
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'tjp-trail');
    svg.setAttribute('width', W);
    svg.setAttribute('height', H);
    svg.style.left = (r.left + r.width / 2 - 3) + 'px';
    svg.style.top = (r.bottom - 1) + 'px';
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', 'M0 5 q2.5 -6 5 0 t5 0 t5 0 t5 0 t4 0');
    const len = 40;
    p.style.setProperty('--len', len);
    svg.appendChild(p);
    document.body.appendChild(svg);
    setTimeout(() => svg.remove(), 1400);
  }

  const isCalBtn = el =>
    el.matches('.pcal-btn') ||
    (el.matches('.dtc-b') && !!el.querySelector('svg path[d^="M2 6.5h12"]'));
  const isClockBtn = el =>
    el.matches('.dtc-b') && !!el.querySelector('svg circle[r="6.2"]');
  const isPenBtn = el =>
    el.matches('button.del-btn[onclick^="openEditTrade"]');

  document.addEventListener('click', function (e) {
    if (reduce()) return;
    const t = e.target.closest && e.target.closest('button');
    if (!t) return;
    if (isPenBtn(t)) {
      // Laisse le stylo écrire avant d'ouvrir la fiche, puis relance le vrai clic.
      if (t.dataset.tjpGo) { delete t.dataset.tjpGo; return; }
      e.preventDefault();
      e.stopImmediatePropagation();
      if (t.dataset.tjpBusy) return;
      t.dataset.tjpBusy = '1';
      writePen(t);
      setTimeout(() => {
        delete t.dataset.tjpBusy;
        t.dataset.tjpGo = '1';
        t.click();
      }, 650);
    } else if (isCalBtn(t)) {
      tearSheet(t);
    } else if (isClockBtn(t)) {
      spinClock(t);
    }
  }, true);

  // ── Ligne de survol sur les graphiques (type TradingView, mais à sens
  // unique) ──
  // - Verticale, sur Évolution du capital / P&L / Risk management
  //   (PAS sur le graphique de comparaison du management, exclu exprès).
  // - Horizontale, sur les graphiques à barres horizontales (comparaisons
  //   par confluence / paire / session / timeframe, jours de la semaine) :
  //   détectés via options.indexAxis === 'y', sans avoir à toucher la
  //   configuration de chacun.
  // Un seul plugin global, enregistré une fois : s'applique automatiquement
  // à tous les graphiques Chart.js de la page, présents et futurs.
  function registerCrosshair() {
    if (typeof Chart === 'undefined' || !Chart.register) return;
    const VERTICAL_IDS = ['cEq', 'cPnl', 'cRisk'];
    // cEq (évolution du capital) : croix complète (verticale + horizontale),
    // pour comparer 2 points hauts/bas entre eux en plus de situer un point
    // dans le temps. Les autres graphiques "verticaux" gardent une simple
    // ligne verticale.
    const BOTH_IDS = ['cEq'];
    Chart.register({
      id: 'tjpCrosshair',
      afterEvent(chart, args) {
        const e = args.event;
        if (!e) return;
        if (e.type === 'mousemove') {
          chart.$tjpCross = {x: e.x, y: e.y};
          args.changed = true;
        } else if (e.type === 'mouseout') {
          if (chart.$tjpCross) args.changed = true;
          chart.$tjpCross = null;
        }
      },
      afterDraw(chart) {
        const pos = chart.$tjpCross;
        if (!pos) return;
        const canvasId = chart.canvas && chart.canvas.id;
        const vertical = VERTICAL_IDS.indexOf(canvasId) !== -1;
        const horizontal = !vertical && chart.options && chart.options.indexAxis === 'y';
        const both = BOTH_IDS.indexOf(canvasId) !== -1;
        if (!vertical && !horizontal && !both) return;
        const area = chart.chartArea;
        if (!area) return;
        const showV = (vertical || both) && pos.x >= area.left && pos.x <= area.right;
        const showH = (horizontal || both) && pos.y >= area.top && pos.y <= area.bottom;
        if (!showV && !showH) return;
        // Lignes fines et nettes : épaisseur 1px alignée sur la grille de
        // pixels (demi-pixel, sinon le canvas anti-aliase et ça paraît flou),
        // pointillés resserrés.
        const vx = Math.round(pos.x) + 0.5;
        const hy = Math.round(pos.y) + 0.5;
        const ctx = chart.ctx;
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(148,163,184,.75)';
        ctx.beginPath();
        if (showV) {
          ctx.moveTo(vx, area.top);
          ctx.lineTo(vx, area.bottom);
        }
        if (showH) {
          ctx.moveTo(area.left, hy);
          ctx.lineTo(area.right, hy);
        }
        ctx.stroke();
        ctx.restore();
      }
    });
  }

  // ── Balayage gauche → haut/bas sur Évolution du capital et P&L ──
  // Au lieu de l'animation par défaut de Chart.js, on révèle le tracé en
  // balayant de gauche à droite : à chaque instant, tout ce qui est avant le
  // front de balayage est pleinement visible, et juste au niveau du front, la
  // hauteur visible s'ouvre depuis le centre (la ligne de base) vers le haut
  // et le bas. On ne touche pas aux données ni à drawEquity/drawPnl : un seul
  // plugin global qui se déclenche sur tout graphique #cEq / #cPnl
  // (re)créé — donc à chaque vrai redessin, pas sur un simple survol.
  function registerSweepReveal() {
    if (typeof Chart === 'undefined' || !Chart.register) return;
    const IDS = ['cEq', 'cPnl'];
    const DURATION = 650;
    const ease = t => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(1 - t, 3));
    Chart.register({
      id: 'tjpSweepReveal',
      afterUpdate(chart) {
        const canvasId = chart.canvas && chart.canvas.id;
        if (IDS.indexOf(canvasId) === -1) return;
        // IMPORTANT : afterUpdate() de Chart.js se redéclenche aussi tout seul
        // (redimensionnement du conteneur via ResizeObserver, etc.), pas
        // seulement à la création. Comme drawEquity/drawPnl détruisent et
        // recréent une VRAIE nouvelle instance Chart à chaque changement de
        // données réel, on ne doit démarrer le balayage qu'une seule fois par
        // instance — sinon un redimensionnement qui revient plus vite que la
        // durée de l'animation relance $tjpSweepStart à chaque fois et le
        // graphique reste indéfiniment "coincé" caché (c'était le bug : courbe
        // de capital et P&L invisibles au premier chargement).
        if (chart.$tjpSweepInit) return;
        chart.$tjpSweepInit = true;
        chart.$tjpSweepStart = Date.now();
        chart.$tjpSweepLoop = true;
        const step = () => {
          if (chart._destroyed) {
            chart.$tjpSweepLoop = false;
            return;
          }
          const t = (Date.now() - chart.$tjpSweepStart) / DURATION;
          chart.draw();
          if (t < 1) {
            requestAnimationFrame(step);
          } else {
            chart.$tjpSweepLoop = false;
          }
        };
        requestAnimationFrame(step);
      },
      beforeDraw(chart) {
        const canvasId = chart.canvas && chart.canvas.id;
        if (IDS.indexOf(canvasId) === -1) return;
        const start = chart.$tjpSweepStart;
        if (start == null) return;
        const raw = (Date.now() - start) / DURATION;
        if (raw >= 1) return; // entièrement révélé, pas besoin de masquer
        const area = chart.chartArea;
        if (!area) return;
        const p = ease(Math.max(0, raw));
        const midY = (area.top + area.bottom) / 2;
        const band = Math.max(16, (area.right - area.left) * 0.08);
        const frontX = area.left + p * (area.right - area.left);
        const openEdge = Math.max(area.left, frontX - band);
        const closeEdge = Math.min(area.right, Math.max(area.left, frontX));
        const ctx = chart.ctx;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(area.left, area.top);
        ctx.lineTo(openEdge, area.top);
        const steps = 12;
        for (let i = 0; i <= steps; i++) {
          const x = openEdge + (closeEdge - openEdge) * (i / steps);
          const localP = band > 0 ? Math.min(1, Math.max(0, (x - openEdge) / band)) : 1;
          ctx.lineTo(x, area.top + (midY - area.top) * localP);
        }
        for (let i = steps; i >= 0; i--) {
          const x = openEdge + (closeEdge - openEdge) * (i / steps);
          const localP = band > 0 ? Math.min(1, Math.max(0, (x - openEdge) / band)) : 1;
          ctx.lineTo(x, area.bottom - (area.bottom - midY) * localP);
        }
        ctx.lineTo(area.left, area.bottom);
        ctx.closePath();
        ctx.clip();
        chart.$tjpSweepClipped = true;
      },
      afterDraw(chart) {
        if (chart.$tjpSweepClipped) {
          chart.ctx.restore();
          chart.$tjpSweepClipped = false;
        }
      }
    });
  }

  if (typeof Chart !== 'undefined') {
    registerCrosshair();
    registerSweepReveal();
  } else {
    // chart.min.js est chargé juste avant ce fichier dans index.html, donc ce
    // cas ne devrait pas arriver — garde-fou au cas où l'ordre changerait un jour.
    let tries = 0;
    const iv = setInterval(() => {
      tries++;
      if (typeof Chart !== 'undefined') {
        clearInterval(iv);
        registerCrosshair();
        registerSweepReveal();
      } else if (tries > 40) {
        clearInterval(iv);
      }
    }, 250);
  }
})();
