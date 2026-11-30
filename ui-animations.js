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
`;

  function injectCss() {
    if (document.getElementById('tjpAnimCss')) return;
    const st = document.createElement('style');
    st.id = 'tjpAnimCss';
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  injectCss();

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
        if (!vertical && !horizontal) return;
        const area = chart.chartArea;
        if (!area) return;
        if (vertical && (pos.x < area.left || pos.x > area.right)) return;
        if (horizontal && (pos.y < area.top || pos.y > area.bottom)) return;
        const ctx = chart.ctx;
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(148,163,184,.7)';
        ctx.beginPath();
        if (vertical) {
          ctx.moveTo(pos.x, area.top);
          ctx.lineTo(pos.x, area.bottom);
        } else {
          ctx.moveTo(area.left, pos.y);
          ctx.lineTo(area.right, pos.y);
        }
        ctx.stroke();
        ctx.restore();
      }
    });
  }

  if (typeof Chart !== 'undefined') {
    registerCrosshair();
  } else {
    // chart.min.js est chargé juste avant ce fichier dans index.html, donc ce
    // cas ne devrait pas arriver — garde-fou au cas où l'ordre changerait un jour.
    let tries = 0;
    const iv = setInterval(() => {
      tries++;
      if (typeof Chart !== 'undefined') {
        clearInterval(iv);
        registerCrosshair();
      } else if (tries > 40) {
        clearInterval(iv);
      }
    }, 250);
  }
})();
