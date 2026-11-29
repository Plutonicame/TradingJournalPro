// ═══════════════════════════════════════════════════════════════════════
// TUTORIEL INTERACTIF TJP — façon jeu vidéo (doigt animé + voix)
// ═══════════════════════════════════════════════════════════════════════
// Pour le moment, visible UNIQUEMENT sur le compte admin (paulolasko@gmail.com),
// via tjpIsCurrentUserAdmin() (admin-tools.js). Non-skippable : aucun bouton
// pour fermer/passer n'existe. Progression sauvegardée dans Supabase
// (table tjp_tutorial_progress) : si l'utilisateur quitte TJP et revient
// avant la fin, le tutoriel reprend exactement à la même étape.
// Module additif : ne modifie aucune fonction existante de l'appli, se
// contente de lire le DOM et d'appeler les fonctions publiques existantes
// (showPage, toggleAccountMenu, etc.) pour montrer les bons écrans.

(function () {
  // ── CSS (injecté une seule fois) ──
  const TJP_TUT_CSS = `
#tjpTutOverlay{position:fixed;inset:0;z-index:10050;background:rgba(5,8,14,.18);cursor:default;}
#tjpSpotlightRing{position:fixed;z-index:10051;border-radius:10px;box-shadow:0 0 0 3px #00e5a0,0 0 22px 4px rgba(0,229,160,.65);pointer-events:none;transition:left .25s ease,top .25s ease,width .25s ease,height .25s ease;display:none;}
#tjpFinger{position:fixed;z-index:10052;font-size:46px;line-height:1;pointer-events:none;display:none;filter:drop-shadow(0 3px 6px rgba(0,0,0,.5));transition:left .25s ease,top .25s ease;}
#tjpFinger span{display:inline-block;animation:tjpFingerWag 1.05s ease-in-out infinite;transform-origin:70% 30%;}
@keyframes tjpFingerWag{
  0%,100%{transform:rotate(-6deg) translate(0,0);}
  50%{transform:rotate(-20deg) translate(-9px,-5px);}
}
#tjpCaption{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:10060;width:min(560px,92vw);background:#0f1726;border:2px solid #00e5a0;border-radius:14px;padding:16px 18px;box-shadow:0 10px 30px rgba(0,0,0,.55);font-family:var(--mono,monospace);}
#tjpCapProgress{font-size:10px;color:#00e5a0;letter-spacing:.5px;margin-bottom:6px;}
#tjpCapText{font-size:14px;color:#e8eefc;line-height:1.5;margin-bottom:12px;}
#tjpCapBtnRow{display:flex;justify-content:flex-end;align-items:center;gap:10px;}
#tjpReplayBtn{background:transparent;border:2px solid #00e5a0;color:#00e5a0;border-radius:8px;padding:7px 12px;font-size:16px;line-height:1;cursor:pointer;}
#tjpReplayBtn:active{transform:translateY(1px);}
#tjpNextBtn{background:#00e5a0;color:#06110d;border:none;border-radius:8px;padding:9px 18px;font-family:var(--mono,monospace);font-size:12px;font-weight:700;cursor:pointer;}
#tjpNextBtn:active{transform:translateY(1px);}
@media (max-width:640px){
  #tjpFinger{font-size:34px;}
  #tjpCaption{bottom:10px;padding:13px 14px;}
  #tjpCapText{font-size:13px;}
}
`;

  function tjpInjectCss() {
    if (document.getElementById('tjpTutCss')) return;
    const st = document.createElement('style');
    st.id = 'tjpTutCss';
    st.textContent = TJP_TUT_CSS;
    document.head.appendChild(st);
  }

  // ── Petits aides pour ouvrir des panneaux déjà existants dans l'appli,
  // sans dupliquer leur logique (on appelle juste les fonctions publiques
  // qu'utilisent déjà les boutons correspondants). ──
  function safe(fn) {
    try {
      fn();
    } catch (e) {}
  }
  function tjpOpenAccMenu() {
    safe(() => {
      const menu = document.getElementById('accMenu');
      if (menu && !menu.classList.contains('open')) {
        if (typeof renderAccountMenu === 'function') renderAccountMenu();
        menu.classList.add('open');
      }
    });
  }
  function tjpCloseAccMenu() {
    safe(() => {
      if (typeof closeAccountMenu === 'function') closeAccountMenu();
    });
  }
  function tjpOpenThemeEditor() {
    safe(() => {
      const te = document.getElementById('themeEditor');
      if (te && te.style.display === 'none' && typeof toggleTE === 'function') toggleTE();
    });
  }
  function tjpOpenCfCard() {
    safe(() => {
      const body = document.getElementById('cfCardBody');
      if (body && body.style.display === 'none' && typeof cfToggleCard === 'function') cfToggleCard();
    });
  }
  function tjpOpenCfOrder() {
    safe(() => {
      tjpOpenCfCard();
      const sec = document.getElementById('cfOrderSection');
      if (sec && sec.style.display === 'none' && typeof cfToggleOrderSection === 'function')
        cfToggleOrderSection();
    });
  }
  function tjpGoPage(id) {
    safe(() => {
      const pg = document.getElementById('page-' + id);
      if (!pg || !pg.classList.contains('active')) {
        if (typeof showPage === 'function') showPage(id);
        document.querySelectorAll('.nav-tab').forEach(t => {
          const oc = t.getAttribute('onclick') || '';
          if (oc.indexOf("showPage('" + id + "'") === 0) t.classList.add('active');
        });
      }
    });
  }

  // ── Script du tutoriel : chaque étape = { page?, before?, selector?, text } ──
  // page    : id de page à afficher avant l'étape (showPage) — omis = page actuelle inchangée
  // before  : callback exécuté avant de chercher l'élément (ouvrir un menu, etc.)
  // selector: élément à pointer / entourer — si introuvable, l'étape est sautée automatiquement
  // text    : narration (voix + bulle de texte)
  const T = [
    {
      text:
        "Salut ! Je suis ton guide pour découvrir Trading Journal Pro. Je vais te montrer, étape par étape, à quoi sert chaque partie de l'application. Ce tutoriel ne peut pas être passé, mais tu avances à ton rythme avec le bouton Suivant — et si tu quittes TJP, tu reprendras exactement où tu t'es arrêté."
    },

    // ── TRACK RECORD : KPI ──
    {
      page: 'trackrecord',
      selector: '.kpi-strip',
      text:
        "On commence par le Track Record, ta page d'accueil. Tout en haut, voici tes indicateurs clés de performance, les KPI. Ils se recalculent automatiquement à chaque trade que tu ajoutes."
    },
    {selector: '#k0', text: "Capital : ton capital actuel, en tenant compte de tous tes trades, dépôts, retraits et payouts."},
    {selector: '#k1', text: 'P&L Total : le résultat cumulé, en euros, de tous tes trades.'},
    {selector: '#k2', text: 'Win Rate : ton pourcentage de trades gagnants.'},
    {selector: '#k3', text: 'RR Moyen : le ratio risque/récompense moyen de tes trades.'},
    {selector: '#k4', text: 'Profit Factor : le rapport entre tes gains totaux et tes pertes totales.'},
    {selector: '#k5', text: 'Pay Out : le total de tes retraits de gains.'},
    {selector: '#k6', text: 'Trades : le nombre total de trades enregistrés.'},
    {selector: '#k7', text: 'Risk Actuel : le pourcentage de risque que tu prends en ce moment sur chaque trade.'},
    {selector: '#k8', text: 'Drawdown Max : la plus grosse perte, en pourcentage, que ton capital a subie depuis un sommet.'},
    {
      selector: '#bt-kpi',
      text:
        "Cette petite case BT, que tu retrouves sur presque chaque bloc de l'application, affiche en plus tes trades de backtest, sans jamais les mélanger à tes vrais trades."
    },

    // ── GRAPHIQUES ──
    {
      selector: '#cEq',
      text:
        "Voici le graphique d'évolution du capital. Les boutons J, SEM, MOIS, TRIM, AN et TOUT changent la période affichée — tu les retrouves sur chaque graphique de l'application."
    },
    {selector: '#cPnl', text: 'Ce graphique montre ton P&L, trade par trade.'},
    {selector: '#cRisk', text: 'Celui-ci suit ton risk management dans le temps.'},
    {selector: '#cPie', text: 'Ce camembert visualise ton Win Rate.'},
    {selector: '#cMgmt', text: "Et celui-ci montre l'impact de ton management sur tes résultats."},
    {
      selector: '#compCharts .chart-card, #compCharts .card',
      text: 'Tu peux aussi avoir ici des graphiques de comparaison supplémentaires, selon les options que tu as activées.'
    },

    // ── CLASSEMENT (bas du Track Record) ──
    {selector: '#top5trades', text: "Tout en bas de cette page, voici tes 5 meilleurs trades."},
    {selector: '#worst5trades', text: 'Et juste à côté, tes 5 pires trades — utile pour comprendre tes erreurs.'},

    // ── JOURNAL DE TRADING ──
    {
      page: 'journal',
      selector: "[data-tvar='--crt-nouveautrade']",
      text:
        "Voici le Journal de trading, là où tu enregistres chaque trade. On va regarder le formulaire NOUVEAU TRADE champ par champ."
    },
    {
      selector: '#f-date',
      text: 'Pour le début du trade : clique sur le calendrier pour choisir la date, et sur l\'horloge juste à côté pour l\'heure.'
    },
    {selector: '#f-date-fin', text: 'Même principe pour la date et l\'heure de fin du trade.'},
    {selector: '#f-session', text: 'Choisis ici la session de marché.'},
    {selector: '#f-paire', text: 'Et ici la paire ou l\'actif tradé.'},
    {selector: '#f-dir', text: 'La direction du trade : LONG ou SHORT.'},
    {selector: '#f-rrcible', text: 'Le RR Cible : le ratio risque/récompense que tu visais au départ.'},
    {selector: '#f-rrpris', text: 'Et le RR Pris : celui réellement obtenu à la sortie.'},
    {selector: '#f-risqueeur', text: 'Le montant, en euros, que tu as risqué sur ce trade.'},
    {selector: '#f-res', text: 'Le résultat du trade en euros : positif pour un gain, négatif pour une perte.'},
    {selector: '#f-mgmt', text: 'Comment tu as géré ce trade.'},
    {selector: '#f-reprend', text: 'Et si, avec le recul, tu reprendrais ce trade.'},
    {
      selector: '#tf-wrap',
      text: 'Les timeframes utilisées : clique sur une ou plusieurs pastilles pour les sélectionner.'
    },
    {
      selector: '#conf-wrap',
      text: 'Les confluences de ton setup : même principe, clique pour sélectionner celles qui s\'appliquent.'
    },
    {
      selector: '#f-notes',
      text: 'Le champ Notes : note tout ce que tu veux — ton setup, tes émotions, ce que tu as appris.'
    },
    {selector: '#f-stars-picker', text: 'Et une note en étoiles, pour juger la qualité de ton exécution.'},
    {
      selector: '#f-images-block',
      text: "Le bouton Ajouter image(s) te permet d'attacher des captures d'écran du trade, par exemple ton graphique au moment de l'entrée."
    },
    {
      selector: '#f-backtest',
      text:
        "Coche cette case Backtest si ce trade est un test, et non un vrai trade — il sera compté à part, et visible seulement quand la case BT est cochée."
    },
    {selector: "[onclick='addTrade()']", text: "Une fois tout rempli, clique sur Ajouter le Trade pour l'enregistrer."},
    {
      selector: '#storageUsageCard',
      text: "Cette barre indique l'espace de stockage que tu as encore disponible pour tes images."
    },
    {
      selector: '#tradeTable tr:first-child td:first-child .del-btn',
      text: 'Pour modifier un trade déjà enregistré, clique sur le crayon tout à gauche de sa ligne.'
    },
    {
      selector: '#tradeTable tr:first-child td:last-child .del-btn',
      text: "Pour le supprimer, clique sur la poubelle à droite. Si tu te trompes, le bouton Annuler suppression juste au-dessus permet de le récupérer."
    },

    // ── CALENDRIER ──
    {
      page: 'calendrier',
      selector: '.cal-outer',
      text:
        'Le Calendrier affiche, jour par jour, un aperçu de tes résultats. Utilise les flèches pour changer de mois, et l\'année en haut pour changer d\'année.'
    },

    // ── ANALYSE IA ──
    {
      page: 'pointscles',
      selector: '#pcGenBtn',
      text: "On passe à l'Analyse IA. Le bouton Analyser ma stratégie génère une analyse complète de tes trades."
    },
    {
      selector: '#pmGenBtn',
      text: 'Analyse mensuelle génère un récap PDF téléchargeable du mois en cours.'
    },
    {
      selector: "[onclick='pcOpenConvPanel()']",
      text: 'Et en dessous, un Assistant Journal : un chat avec ton IA pour discuter de tes trades et de ta stratégie.'
    },
    {selector: '#pcQuestion', text: 'Écris ta question ici.'},
    {selector: '#iaAttachBtn', text: "Ce bouton te permet de partager un trade précis avec l'IA."},
    {selector: '#iaMicBtn', text: 'Et celui-ci pour lui envoyer un message vocal.'},

    // Amis : volontairement sauté, aucune étape.

    // ── PARAMÈTRES ──
    {
      page: 'modifs',
      selector: '#capInput',
      text: 'On termine par les Paramètres. Ici, tu règles ton capital de départ.'
    },
    {
      selector: '#depositFg',
      text:
        "Pour modifier ton capital en cours de route, entre un montant — 50 ajoute 50€, -50 en retire 50 — choisis la date et l'heure, puis valide avec le bouton + juste à côté."
    },
    {selector: "[onclick='addDeposit()']", text: 'Ce bouton + valide la modification de capital.'},
    {
      selector: '#payoutFg',
      text: 'Le Payout fonctionne pareil : montant, date, heure, puis le bouton + pour valider.'
    },
    {selector: '#riskInput', text: 'Le Risk de base : le pourcentage de capital risqué par défaut sur chaque trade.'},
    {selector: '#riskMaxInput', text: 'Et le Risk max : le plafond que le risk intelligent ne dépassera jamais.'},
    {selector: "[onclick='saveCapitalRisk()']", text: 'Clique sur SAUVEGARDER pour valider tous ces réglages.'},
    {
      selector: '#tglSmart',
      text: 'Ce bouton active ou désactive le Risk Intelligent, qui ajuste ton risque automatiquement selon tes résultats.'
    },
    {
      selector: '#rmAdjustBtn',
      text:
        'Le bouton AJUSTER LE RISQUE permet de changer ton risque actuel manuellement, sans toucher aux réglages du risk intelligent.'
    },
    {
      selector: '#rmUpTrigger',
      text:
        "Dans la zone ÇA MONTE, tu choisis ce qui déclenche une augmentation du risque : un nombre de trades gagnants d'affilée, ou un pourcentage de gain."
    },
    {selector: '#rmUpVarVal', text: 'Et ici, de combien le risque augmente à chaque déclenchement.'},
    {
      selector: '#rmDownTrigger',
      text:
        'Dans la zone ÇA DESCEND, même logique mais pour une diminution du risque : trades perdants d\'affilée, ou pourcentage de drawdown.'
    },
    {selector: '#rmDownVarVal', text: 'Et là, de combien le risque diminue.'},
    {selector: "[onclick='saveRmConfig()']", text: 'SAUVEGARDER LES RÉGLAGES enregistre toute cette configuration.'},
    {
      selector: '#backupDirBtn',
      text: 'Lieu de sauvegarde te permet de choisir où seront enregistrées tes sauvegardes sur ton appareil.'
    },
    {
      selector: "[onclick='exportLocalBackup()']",
      text: 'Exporter une sauvegarde télécharge une copie complète de tous tes trades.'
    },
    {
      selector: "button[onclick*='importBackupInput']",
      text: 'Et Importer une sauvegarde restaure instantanément tes données à partir de ce fichier.'
    },
    {selector: '#pencilBtn', text: "Le mode Stylo te permet de déplacer et redimensionner certains éléments de l'interface, pour personnaliser la mise en page."},
    {
      before: tjpOpenThemeEditor,
      selector: '#themeEditor',
      text:
        'Et le bouton Thème ouvre cet éditeur de couleurs : recherche un réglage, change sa couleur, puis clique sur APPLIQUER — ou RÉINITIALISER pour tout remettre par défaut.'
    },
    {
      selector: '#cfModeOverrideSel',
      text:
        "Mode d'affichage : par défaut sur Auto, l'appli choisit la mise en page selon la taille de ton écran. Tu peux forcer Téléphone, PC vertical, PC normal ou Ultra wide."
    },
    {
      selector: '#durBucketN',
      text: "Ici, tu règles le graphique Durée des trades : le nombre de minutes, d'heures ou de jours regroupés par colonne."
    },
    {
      before: tjpOpenCfCard,
      selector: "[onclick='cfOpenBuilder()']",
      text:
        "Dans Champs personnalisés, le bouton + Nouveau graphique te permet d'ajouter tes propres questions au formulaire de trade, avec leur propre colonne, case KPI ou graphique."
    },
    {
      before: tjpOpenCfOrder,
      selector: '#cfChartOrderList',
      text:
        "Et dans la section Ordre, tu peux glisser-déposer pour réorganiser tes questions, tes colonnes, tes cases KPI et tes graphiques comme tu veux."
    },
    {
      selector: '#modGrid',
      text:
        "Enfin, tout en bas, les menus déroulants de l'application — Paires, Sessions, Confluences, Timeframes, Management, Reprendrais-tu — sont entièrement personnalisables : ajoute une valeur avec le +, supprime-la avec la croix, ou glisse-la avec les petits points pour changer son ordre."
    },

    // ── BARRE DE NAVIGATION ──
    {
      before: tjpOpenAccMenu,
      selector: '#accMenu .acc-item',
      text:
        'Petit détour par la barre de navigation : en cliquant sur TJP en haut à gauche, tu ouvres ce menu. Ici tu peux modifier ton profil, ton pseudo et ta photo.'
    },
    {
      selector: '.acc-add-btn',
      text: 'Et ce bouton te permet d\'ajouter un autre compte de trading, que tu pourras retrouver dans cette même liste.'
    },

    // ── OUTRO ──
    {
      text:
        "Et voilà, tu as fait le tour complet de Trading Journal Pro ! Tu sais maintenant utiliser les KPI, les graphiques, le journal, le calendrier, l'analyse IA et tous les paramètres. Bon trading !"
    }
  ];

  // ── Moteur ──
  let idx = 0;
  let running = false;
  let stepToken = 0; // chaque étape affichée (ou rejouée) invalide l'avancée automatique programmée pour la précédente
  let afterCurrent = null;
  let gen = 0; // garde anti-concurrence : un nouvel appel à goToStep() rend obsolète tout appel précédent encore en cours (ex: enchaînement d'étapes sautées faute d'élément présent)

  function positionPointer(target) {
    const finger = document.getElementById('tjpFinger');
    if (!finger) return;
    if (!target) {
      finger.style.display = 'none';
      return;
    }
    const r = target.getBoundingClientRect();
    finger.style.display = 'block';
    let left = r.left - 90;
    let top = r.top + r.height / 2 - 32;
    if (left < 8) left = Math.min(r.right + 10, window.innerWidth - 80);
    if (top < 8) top = 8;
    if (top > window.innerHeight - 80) top = window.innerHeight - 80;
    finger.style.left = left + 'px';
    finger.style.top = top + 'px';
  }

  function highlight(target) {
    const ring = document.getElementById('tjpSpotlightRing');
    if (!ring) return;
    if (!target) {
      ring.style.display = 'none';
      return;
    }
    const r = target.getBoundingClientRect();
    ring.style.display = 'block';
    ring.style.left = r.left - 6 + 'px';
    ring.style.top = r.top - 6 + 'px';
    ring.style.width = r.width + 12 + 'px';
    ring.style.height = r.height + 12 + 'px';
  }

  function repositionCurrent() {
    if (!running) return;
    const step = T[idx];
    if (!step || !step.selector) return;
    let t = null;
    try {
      t = document.querySelector(step.selector);
    } catch (e) {}
    if (t) {
      positionPointer(t);
      highlight(t);
    }
  }

  function updateCaption(i, text) {
    const p = document.getElementById('tjpCapProgress');
    const t = document.getElementById('tjpCapText');
    if (p) p.textContent = 'Étape ' + (i + 1) + ' / ' + T.length;
    if (t) t.textContent = text;
  }

  // La voix lit le texte à voix haute, et c'est la VRAIE fin de la narration
  // (événement 'onend') qui déclenche le passage à l'étape suivante — donc
  // le rythme suit la voix, pas une estimation du temps de lecture. Un
  // garde-fou (délai basé sur la longueur du texte) prend le relais si
  // aucune voix n'est disponible sur l'appareil, pour ne jamais rester
  // bloqué. Un court délai après cancel() évite un bug connu de Chromium où
  // rappeler speak() juste après cancel() reste parfois muet sans erreur.
  function speakAndAdvance(text) {
    const myToken = ++stepToken;
    let fired = false;
    const trigger = () => {
      if (myToken !== stepToken || fired) return;
      fired = true;
      goToStep(idx + 1);
    };
    const fallbackMs = Math.min(15000, Math.max(3200, text.length * 80));
    if (!('speechSynthesis' in window)) {
      setTimeout(trigger, fallbackMs);
      return;
    }
    try {
      window.speechSynthesis.cancel();
    } catch (e) {}
    setTimeout(() => {
      if (myToken !== stepToken) return;
      try {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'fr-FR';
        u.rate = 1;
        u.pitch = 1;
        const voices = window.speechSynthesis.getVoices();
        const fr = voices.find(v => v.lang && v.lang.toLowerCase().startsWith('fr'));
        if (fr) u.voice = fr;
        u.onend = trigger;
        u.onerror = trigger;
        window.speechSynthesis.speak(u);
      } catch (e) {
        trigger();
        return;
      }
      setTimeout(trigger, fallbackMs);
    }, 150);
  }

  function replayCurrent() {
    const step = T[idx];
    if (step) speakAndAdvance(step.text);
  }

  async function saveProgress(stepIndex, completed) {
    try {
      if (typeof currentUser === 'undefined' || !currentUser || typeof sb === 'undefined') return;
      await sb.from('tjp_tutorial_progress').upsert({
        user_id: currentUser.id,
        step_index: stepIndex,
        completed: !!completed,
        updated_at: new Date().toISOString()
      });
    } catch (e) {}
  }
  async function loadProgress() {
    try {
      if (typeof currentUser === 'undefined' || !currentUser || typeof sb === 'undefined')
        return {step_index: 0, completed: false};
      const {data, error} = await sb
        .from('tjp_tutorial_progress')
        .select('step_index,completed')
        .eq('user_id', currentUser.id)
        .maybeSingle();
      if (error || !data) return {step_index: 0, completed: false};
      return data;
    } catch (e) {
      return {step_index: 0, completed: false};
    }
  }

  function buildUI() {
    if (document.getElementById('tjpTutOverlay')) return;
    tjpInjectCss();
    const overlay = document.createElement('div');
    overlay.id = 'tjpTutOverlay';
    document.body.appendChild(overlay);
    const ring = document.createElement('div');
    ring.id = 'tjpSpotlightRing';
    document.body.appendChild(ring);
    const finger = document.createElement('div');
    finger.id = 'tjpFinger';
    finger.innerHTML = '<span>👉</span>';
    document.body.appendChild(finger);
    const caption = document.createElement('div');
    caption.id = 'tjpCaption';
    caption.innerHTML =
      '<div id="tjpCapProgress"></div><div id="tjpCapText"></div><div id="tjpCapBtnRow"><button id="tjpReplayBtn" title="Réécouter">🔊</button><button id="tjpNextBtn">Suivant →</button></div>';
    document.body.appendChild(caption);
    document.getElementById('tjpNextBtn').addEventListener('click', advance);
    document.getElementById('tjpReplayBtn').addEventListener('click', replayCurrent);
    window.addEventListener('scroll', repositionCurrent, true);
    window.addEventListener('resize', repositionCurrent);
  }

  function finish() {
    stepToken++; // invalide toute avancée automatique encore programmée
    try {
      window.speechSynthesis && window.speechSynthesis.cancel();
    } catch (e) {}
    saveProgress(T.length, true);
    ['tjpTutOverlay', 'tjpSpotlightRing', 'tjpFinger', 'tjpCaption'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.remove();
    });
    window.removeEventListener('scroll', repositionCurrent, true);
    window.removeEventListener('resize', repositionCurrent);
    running = false;
  }

  async function goToStep(i, myGen) {
    if (myGen === undefined) myGen = ++gen; // nouvel appel "racine" (clic Suivant, démarrage...) → rend obsolète tout appel précédent
    if (afterCurrent) {
      safe(afterCurrent);
      afterCurrent = null;
    }
    if (i >= T.length) return finish();
    const step = T[i];
    idx = i;
    if (step.page) tjpGoPage(step.page);
    if (typeof step.before === 'function') safe(step.before);
    await new Promise(r => setTimeout(r, 170));
    if (myGen !== gen) return; // un appel plus récent a pris le relais entre-temps
    let target = null;
    if (step.selector) {
      try {
        target = document.querySelector(step.selector);
      } catch (e) {
        target = null;
      }
      if (!target) return goToStep(i + 1, myGen); // élément absent (ex: aucun trade) → étape sautée, même "génération"
      try {
        target.scrollIntoView({block: 'center'});
      } catch (e) {}
      await new Promise(r => setTimeout(r, 90));
      if (myGen !== gen) return;
    }
    afterCurrent = typeof step.after === 'function' ? step.after : null;
    positionPointer(target);
    highlight(target);
    updateCaption(i, step.text);
    speakAndAdvance(step.text);
    saveProgress(i, false);
  }

  function advance() {
    stepToken++; // invalide toute avancée automatique encore programmée pour l'étape qu'on quitte
    try {
      window.speechSynthesis && window.speechSynthesis.cancel();
    } catch (e) {}
    goToStep(idx + 1);
  }

  async function maybeStart() {
    if (running) return;
    if (typeof tjpIsCurrentUserAdmin !== 'function' || !tjpIsCurrentUserAdmin()) return;
    const prog = await loadProgress();
    if (prog.completed) return;
    running = true;
    buildUI();
    const start = Math.min(Math.max(prog.step_index || 0, 0), T.length - 1);
    goToStep(start);
  }

  // ── Démarrage : on attend que l'utilisateur soit connecté, que l'écran
  // de PIN soit passé, et que tjpIsCurrentUserAdmin() existe (admin-tools.js
  // chargé). ──
  let tries = 0;
  const boot = setInterval(() => {
    tries++;
    try {
      if (
        typeof currentUser !== 'undefined' &&
        currentUser &&
        currentUser.email &&
        !document.querySelector('.auth-overlay.active') &&
        typeof tjpIsCurrentUserAdmin === 'function' &&
        typeof showPage === 'function' &&
        typeof sb !== 'undefined'
      ) {
        clearInterval(boot);
        setTimeout(maybeStart, 1400);
      }
    } catch (e) {}
    if (tries > 600) clearInterval(boot);
  }, 500);
})();
