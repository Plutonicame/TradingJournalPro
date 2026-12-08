// ═══════════════════════════════════════════════════════════════════════
// OUTILS ADMIN — TJP · module additif
// ═══════════════════════════════════════════════════════════════════════
// 1) Badge « (admin) » à côté du pseudo de l'administrateur dans Amis.
// 2) Entrée « Affichage » tout en bas du menu « Mode d'affichage »
//    (Paramètres → Préférences), visible uniquement sur le compte admin.
// 3) Liste des utilisateurs (nom, photo, en ligne/hors ligne).
// 4) Pop-up par utilisateur avec onglets : Infos, Réinitialiser le mot de
//    passe, Ban, Thèmes — et une grande zone « surveillance » qui affiche
//    une vraie instance de TJP sur le compte de cet utilisateur (Track
//    Record, Journal, Paramètres...), dans un <iframe> du même site.
// 5) Écran affiché à un utilisateur banni (motif + compte à rebours).
//
// « Qui est admin », « qui est banni » et toutes les actions ci-dessus
// sont vérifiées et exécutées côté serveur (fonctions SQL tjp_admin_*,
// qui comparent l'e-mail du jeton de connexion) — ce fichier n'affiche
// que ce que le serveur autorise déjà.
//
// ── Zone « surveillance » (grand carré) ──────────────────────────────────
// L'iframe charge CETTE MÊME application avec ?admin_view=<uid> dans l'URL.
// Comme il est sur la même origine, il partage le stockage local de cet
// onglet : la session Supabase qu'il y trouve est donc TOUJOURS la vraie
// session de l'administrateur — jamais une session reconstruite pour la
// personne consultée. C'est uniquement parce que les policies RLS
// (tj_admin_all, tjp_is_admin()) autorisent l'admin authentifié à lire/
// écrire les données de n'importe quel compte que l'iframe peut ensuite
// afficher et modifier celles de la cible (voir initAdminView ci-dessous,
// dans app-part2.js, et les policies côté Supabase) — accès complet, sans
// cadenas ni bandeau (retiré à la demande : la barre du haut, avec le nom
// et le statut de la personne, suffit à savoir sur quel compte on est).
// Volontairement HORS PÉRIMÈTRE : envoyer un message ou changer le pseudo/
// photo "en tant que" cette personne — ça reste bloqué côté serveur (ces
// tables n'ont pas de policy admin), ce n'est pas qu'un oubli visuel.

// ── Sortie de la vue admin depuis l'intérieur de l'iframe ──────────────────
// Quand l'admin clique sur « Déconnexion » DANS le TJP de la cible (iframe),
// on ne coupe jamais sa vraie session (voir _doResetPin dans app-part2.js) :
// l'iframe prévient simplement cette page (le vrai onglet de l'admin) par
// message, qui referme la fenêtre de surveillance pour revenir à la liste
// des utilisateurs. Ce listener ne fait rien tant qu'aucune fenêtre de
// surveillance n'est ouverte (pas d'effet dans l'iframe elle-même).
window.addEventListener('message', e => {
  if (e.origin !== window.location.origin) return;
  if (!e.data || e.data.type !== 'tjp-admin-exit') return;
  const modal = document.getElementById('tjpUserInfoModal');
  if (modal) modal.classList.remove('open');
});

// ── Icônes cadenas (SVG, pas d'emoji) — couleur pilotée par --sv-lock-icon,
// par défaut #fafafa, via currentColor. ──
const TJP_LOCK_ICON_CLOSED =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>';
const TJP_LOCK_ICON_OPEN =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 7.6-1.8"></path></svg>';

// ── Identité admin (mise en cache après le premier appel réussi) ──
let _tjpAdminId = null;
let _tjpAdminIdPromise = null;
function tjpGetAdminId() {
  if (_tjpAdminId) return Promise.resolve(_tjpAdminId);
  if (_tjpAdminIdPromise) return _tjpAdminIdPromise;
  if (typeof sb === 'undefined' || typeof currentUser === 'undefined' || !currentUser)
    return Promise.resolve(null);
  _tjpAdminIdPromise = sb
    .rpc('tjp_admin_user_id')
    .then(({data, error}) => {
      if (!error && data) _tjpAdminId = data;
      _tjpAdminIdPromise = null;
      return _tjpAdminId;
    })
    .catch(() => {
      _tjpAdminIdPromise = null;
      return null;
    });
  return _tjpAdminIdPromise;
}
function tjpIsCurrentUserAdmin() {
  return !!(
    currentUser &&
    currentUser.email &&
    currentUser.email.toLowerCase() === 'paulolasko@gmail.com'
  );
}
function tjpAddBadge(el) {
  if (!el || el.querySelector('.tjp-admin-badge')) return;
  el.insertAdjacentHTML(
    'beforeend',
    ' <span class="tjp-admin-badge" style="color:inherit;font-weight:normal;">(admin)</span>'
  );
}

// ── Liste de contacts : badge après le pseudo du contact admin ──
const _tjpOrigFcRenderContactList = window.fcRenderContactList;
if (typeof _tjpOrigFcRenderContactList === 'function') {
  window.fcRenderContactList = function () {
    _tjpOrigFcRenderContactList();
    tjpGetAdminId().then(adminId => {
      if (!adminId) return;
      document.querySelectorAll('.fc-contact-item').forEach(el => {
        if (el.dataset.friendId === adminId) tjpAddBadge(el.querySelector('.fc-contact-name'));
      });
    });
  };
}
// ── En-tête de conversation : badge après le pseudo admin ──
const _tjpOrigFcOpenConversation = window.fcOpenConversation;
if (typeof _tjpOrigFcOpenConversation === 'function') {
  window.fcOpenConversation = function (friendId) {
    _tjpOrigFcOpenConversation(friendId);
    tjpGetAdminId().then(adminId => {
      const pseudoEl = document.getElementById('fcChatPseudo');
      if (pseudoEl) {
        const old = pseudoEl.querySelector('.tjp-admin-badge');
        if (old) old.remove();
        if (adminId && friendId === adminId) tjpAddBadge(pseudoEl);
      }
    });
  };
}
// ── Résultats de recherche (ajout d'ami) : badge après le pseudo admin ──
const _tjpOrigFcRunPseudoSearch = window.fcRunPseudoSearch;
if (typeof _tjpOrigFcRunPseudoSearch === 'function') {
  window.fcRunPseudoSearch = async function (...args) {
    await _tjpOrigFcRunPseudoSearch(...args);
    const adminId = await tjpGetAdminId();
    if (!adminId) return;
    document.querySelectorAll('.fc-result-item').forEach(el => {
      const addBtn = el.querySelector('.fc-result-add-btn[data-user-id]');
      if (addBtn && addBtn.dataset.userId === adminId) tjpAddBadge(el.querySelector('.fc-result-name'));
    });
  };
}

// ═══════════════════════════════════════════════════════════════════════
// Entrée « Affichage » tout en bas du menu « Mode d'affichage ».
// ═══════════════════════════════════════════════════════════════════════
const _tjpOrigCfEnsureNavToggleCard = window.cfEnsureNavToggleCard;
if (typeof _tjpOrigCfEnsureNavToggleCard === 'function') {
  window.cfEnsureNavToggleCard = function (...args) {
    _tjpOrigCfEnsureNavToggleCard(...args);
    tjpInjectAffichageOption();
  };
}
function tjpInjectAffichageOption() {
  if (!tjpIsCurrentUserAdmin()) return;
  const sel = document.getElementById('cfModeOverrideSel');
  if (!sel) return;
  if (!sel.querySelector('option[value="tjpAffichage"]')) {
    const opt = document.createElement('option');
    opt.value = 'tjpAffichage';
    opt.textContent = 'Affichage';
    sel.appendChild(opt);
  }
  if (!sel.dataset.tjpBound) {
    sel.dataset.tjpBound = '1';
    const realHandler = sel.onchange;
    sel.onchange = null;
    sel.addEventListener('change', function () {
      if (sel.value === 'tjpAffichage') {
        tjpOpenUserList();
        const real = typeof APP !== 'undefined' && APP.screenModeOverride && APP.screenModeOverride !== 'tjpAffichage' ? APP.screenModeOverride : 'auto';
        sel.value = real;
      } else if (realHandler) {
        realHandler.call(sel);
      }
    });
  }
}

// ═══════════════════════════════════════════════════════════════════════
// Liste des utilisateurs.
// ═══════════════════════════════════════════════════════════════════════
function tjpInitials(name) {
  return (name || '?').trim().slice(0, 2).toUpperCase();
}
function tjpAvatarHtml(name, photoUrl, size) {
  const s = size || 36;
  if (photoUrl) {
    return `<img src="${photoUrl}" style="width:${s}px;height:${s}px;border-radius:50%;object-fit:cover;flex-shrink:0;">`;
  }
  return `<div style="width:${s}px;height:${s}px;border-radius:50%;background:var(--border,#1e2a3a);display:flex;align-items:center;justify-content:center;font-size:${Math.round(s * 0.36)}px;color:var(--muted);flex-shrink:0;">${tjpInitials(name)}</div>`;
}
// Gestionnaire d'empilement : la dernière fenêtre/pop-up ouverte (ou
// ramenée au premier plan) passe toujours devant toutes les autres,
// quel que soit l'ordre dans lequel elles ont été créées dans le DOM.
let _tjpZTop = 2147480000;
function tjpBringToFront(el) {
  if (!el) return;
  _tjpZTop += 1;
  el.style.zIndex = String(_tjpZTop);
}
async function tjpOpenUserList() {
  let el = document.getElementById('tjpUserListModal');
  if (!el) {
    el = document.createElement('div');
    el.id = 'tjpUserListModal';
    el.className = 'cp-overlay';
    document.body.appendChild(el);
  }
  el.innerHTML =
    '<div class="cp-modal" style="width:360px;max-height:70vh;overflow-y:auto;">' +
    '<div class="cp-title">UTILISATEURS</div>' +
    '<div id="tjpUserListBody" style="font-size:12px;color:var(--muted);padding:10px 0;">Chargement…</div>' +
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;">' +
    '<button class="btn btn-g" style="font-size:10px;" onclick="tjpRecomputeStorageUsage()" title="Reliste le bucket R2 et recalcule le quota de chacun depuis zéro">STOCKAGE</button>' +
    '<button class="btn btn-g" onclick="document.getElementById(\'tjpUserListModal\').classList.remove(\'open\')">FERMER</button>' +
    '</div></div>';
  el.classList.add('open');
  tjpBringToFront(el);
  try {
    const {data, error} = await sb.rpc('tjp_admin_list_users');
    if (error) throw error;
    const body = document.getElementById('tjpUserListBody');
    if (!data || !data.length) {
      body.textContent = 'Aucun autre utilisateur.';
      return;
    }
    body.innerHTML = data
      .map(
        u => `
      <div class="tjp-user-row" data-uid="${u.user_id}" style="display:flex;align-items:center;gap:10px;padding:8px 4px;border-radius:6px;cursor:pointer;">
        ${tjpAvatarHtml(u.name, u.photo_url, 32)}
        <span style="flex:1;color:var(--text);font-size:13px;">${(u.name || '').replace(/</g, '&lt;')}</span>
        ${u.banned_until ? '<span style="font-size:9px;color:#ef4444;border:1px solid #ef4444;border-radius:3px;padding:1px 5px;">BANNI</span>' : ''}
        <span title="${u.online ? 'En ligne' : 'Hors ligne'}" style="width:8px;height:8px;border-radius:50%;background:${u.online ? 'var(--sv-dot-on,#22c55e)' : 'var(--sv-dot-off,#55607a)'};flex-shrink:0;"></span>
      </div>`
      )
      .join('');
    body.querySelectorAll('.tjp-user-row').forEach(row => {
      row.onmouseenter = () => (row.style.background = 'rgba(255,255,255,.04)');
      row.onmouseleave = () => (row.style.background = '');
      row.onclick = () => tjpOpenUserInfo(row.dataset.uid);
    });
  } catch (e) {
    console.warn('tjpOpenUserList:', e);
    const body = document.getElementById('tjpUserListBody');
    if (body) body.textContent = 'Impossible de charger la liste.';
  }
}

// Recalcule le quota de stockage R2 depuis zéro (reliste tout le bucket côté
// serveur) — à utiliser une fois après la mise en place du quota, pour que
// les fichiers déjà présents avant comptent, puis occasionnellement si on
// pense que le compteur a dérivé. Voir r2-upload (action "recompute").
async function tjpRecomputeStorageUsage() {
  try {
    const {data: sessionData} = await sb.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (!token) return;
    if (typeof showSync === 'function') showSync('⏳ Recalcul du stockage…', '#55607a');
    const res = await fetch(R2_UPLOAD_ENDPOINT, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + token},
      body: JSON.stringify({action: 'recompute'})
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) {
      if (typeof showSync === 'function') showSync('⚠ ' + (data.error || 'Recalcul échoué'), '#ef4444');
      return;
    }
    const GB = 1024 * 1024 * 1024;
    let users = [];
    try {
      const r = await sb.rpc('tjp_admin_list_users');
      users = r.data || [];
    } catch (e) {}
    const nameFor = uid => {
      if (uid === 'ccefdf06-20fe-457b-97c1-be5acd82bb80') return 'Toi (admin, 5 Go réservés)';
      const u = users.find(x => x.user_id === uid);
      return (u && u.name) || uid.slice(0, 8);
    };
    const lines = Object.entries(data.totals || {})
      .sort((a, b) => b[1] - a[1])
      .map(([uid, bytes]) => `${nameFor(uid)} : ${(bytes / GB).toFixed(2)} Go`)
      .join('\n');
    alert(
      `Stockage recalculé (${data.objectCount} fichier(s) sur R2) :\n\n${lines || 'Rien trouvé.'}\n\n` +
        `Rappel du quota : 5 Go réservés à l'admin, 5 Go partagés entre les autres (10 Go au total).`
    );
  } catch (e) {
    console.warn('tjpRecomputeStorageUsage:', e);
    if (typeof showSync === 'function') showSync('⚠ Réseau', '#f59e0b');
  }
}

// ═══════════════════════════════════════════════════════════════════════
// Pop-up utilisateur : onglets Infos / Réinitialiser / Ban / Prise de contrôle.
// ═══════════════════════════════════════════════════════════════════════
let _tjpInfoCache = null;
let _tjpPopupTab = null; // null = aucune pop-up ouverte ; sinon 'infos'|'reset'|'ban'|'themes'
let _tjpMenuOpen = false;
async function tjpOpenUserInfo(uid) {
  _tjpPopupTab = null;
  _tjpMenuOpen = false;
  let el = document.getElementById('tjpUserInfoModal');
  if (!el) {
    el = document.createElement('div');
    el.id = 'tjpUserInfoModal';
    el.className = 'cp-overlay';
    document.body.appendChild(el);
  }
  el.innerHTML =
    '<div class="cp-modal" style="width:92vw;max-width:1500px;height:88vh;padding:0;display:flex;flex-direction:column;"><div style="margin:auto;font-size:12px;color:var(--muted);">Chargement…</div></div>';
  el.classList.add('open');
  tjpBringToFront(el);
  try {
    const {data, error} = await sb.rpc('tjp_admin_user_info', {uid});
    if (error || !data) throw error || new Error('Introuvable');
    _tjpInfoCache = data;
    tjpRenderUserInfo();
  } catch (e) {
    console.warn('tjpOpenUserInfo:', e);
    const box = el.querySelector('.cp-modal');
    if (box) box.innerHTML = '<div style="margin:auto;font-size:12px;color:#ef4444;">Impossible de charger ce compte.</div>';
  }
}
const TJP_MENU_ITEMS = [
  ['infos', 'Infos'],
  ['reset', 'Mot de passe'],
  ['ban', 'Ban'],
  ['themes', 'Thèmes']
];
function tjpRenderUserInfo() {
  const d = _tjpInfoCache;
  const el = document.getElementById('tjpUserInfoModal');
  if (!el || !d) return;
  const menuItemsHtml = TJP_MENU_ITEMS.map(
    t =>
      `<div class="tjp-menu-item" data-tab="${t[0]}" style="padding:9px 16px;font-size:12px;color:var(--sv-menu-tx,var(--text));cursor:pointer;border-radius:5px;white-space:nowrap;">${t[1]}</div>`
  ).join('');
  el.innerHTML =
    '<div class="cp-modal" style="width:97vw;max-width:1800px;height:95vh;padding:0;display:flex;flex-direction:column;overflow:hidden;position:relative;background:var(--sv-win-bg,#11141d);border:1px solid var(--sv-win-bd,var(--border,#1e2a3a));">' +
    // ── Bandeau façon navigateur ──
    '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 16px;border-bottom:1px solid var(--sv-win-bar-bd,var(--border,#1e2a3a));background:var(--sv-win-bar-bg,var(--card-header-background,rgba(255,255,255,.02)));border-radius:10px 10px 0 0;flex-shrink:0;">' +
    `<div style="display:flex;align-items:center;gap:10px;min-width:0;">${tjpAvatarHtml(d.name, d.photo_url, 30)}` +
    `<span style="font-size:13px;color:var(--sv-name-tx,var(--text));white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${(d.name || '').replace(/</g, '&lt;')}</span>` +
    `<span title="${d.online ? 'En ligne' : 'Hors ligne'}" style="width:8px;height:8px;border-radius:50%;background:${d.online ? 'var(--sv-dot-on,#22c55e)' : 'var(--sv-dot-off,#55607a)'};flex-shrink:0;"></span>` +
    `<span style="font-size:11px;color:var(--sv-dot-tx,var(--muted));flex-shrink:0;">${d.online ? 'en ligne' : 'hors ligne'}</span></div>` +
    '<div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">' +
    '<div style="position:relative;">' +
    '<button id="tjpMenuBtn" class="btn btn-g" style="display:flex;align-items:center;gap:6px;border-radius:5px;">MENU <span style="font-size:8px;">▾</span></button>' +
    `<div id="tjpMenuDropdown" style="display:${_tjpMenuOpen ? 'block' : 'none'};position:absolute;top:calc(100% + 4px);right:0;background:var(--sv-menu-bg,#10141f);border:1px solid var(--sv-menu-bd,var(--border,#1e2a3a));border-radius:8px;padding:5px;min-width:150px;z-index:5;box-shadow:0 8px 24px rgba(0,0,0,.35);">${menuItemsHtml}</div>` +
    '</div>' +
    '</div>' +
    '</div>' +
    // ── Zone principale : le vrai TJP de la cible, plein cadre, sans marge ──
    `<div id="tjpBigSquare" style="flex:1;min-height:0;overflow:hidden;display:flex;">${tjpBigSquareHtml(d)}</div>` +
    // ── Bouton fermer flottant : invisible tant que la souris n'approche pas du coin bas-droit ──
    // Zone de déclenchement réduite au tiers (était 130×100) pour ne plus
    // empiéter sur la barre de navigation coulissante à droite, et collée
    // tout en bas (bottom:0, pas de marge) comme demandé.
    '<div id="tjpCloseZone" style="position:absolute;right:0;bottom:0;width:80px;height:44px;z-index:30;display:flex;align-items:flex-end;justify-content:flex-end;padding:6px;">' +
    `<button id="tjpCloseBtn" class="btn btn-g" style="border-radius:5px;opacity:0;transition:opacity .15s ease;background:var(--sv-close-bg,var(--btn-g-bg));border-color:var(--sv-close-bd,var(--btn-g-bd));color:var(--sv-close-tx,var(--btn-g-tx));" onclick="document.getElementById('tjpUserInfoModal').classList.remove('open')">FERMER</button>` +
    '</div>' +
    '</div>';
  document.getElementById('tjpMenuBtn').onclick = () => {
    // Ouvrir/fermer le menu ne doit JAMAIS reconstruire #tjpBigSquare (ça
    // recréerait l'iframe donc rechargerait le TJP de la cible) : on ne
    // touche qu'au menu déroulant lui-même.
    _tjpMenuOpen = !_tjpMenuOpen;
    tjpUpdateMenuDropdown();
  };
  const tjpCloseZoneEl = document.getElementById('tjpCloseZone');
  const tjpCloseBtnEl = document.getElementById('tjpCloseBtn');
  if (tjpCloseZoneEl && tjpCloseBtnEl) {
    tjpCloseZoneEl.onmouseenter = () => (tjpCloseBtnEl.style.opacity = '1');
    tjpCloseZoneEl.onmouseleave = () => (tjpCloseBtnEl.style.opacity = '0');
  }
  el.querySelectorAll('.tjp-menu-item').forEach(it => {
    it.onmouseenter = () => (it.style.background = 'var(--sv-menu-hover, rgba(255,255,255,.06))');
    it.onmouseleave = () => (it.style.background = '');
    it.onclick = () => {
      // Idem : ouvrir un onglet du menu ouvre une pop-up séparée PAR-DESSUS
      // (tjpRenderTabPopup), sans jamais reconstruire #tjpBigSquare/l'iframe.
      _tjpPopupTab = it.dataset.tab;
      _tjpMenuOpen = false;
      tjpUpdateMenuDropdown();
      tjpRenderTabPopup();
    };
  });
  // La fenêtre en fond (grand carré) ne doit JAMAIS être remplacée : un onglet
  // du menu s'ouvre toujours dans une petite pop-up séparée, par-dessus.
  if (_tjpPopupTab) tjpRenderTabPopup();
}
function tjpUpdateMenuDropdown() {
  const dd = document.getElementById('tjpMenuDropdown');
  if (dd) dd.style.display = _tjpMenuOpen ? 'block' : 'none';
}
function tjpAdminViewUrl(uid) {
  // Base = cette page elle-même (sans query/hash), quel que soit le chemin
  // d'hébergement (GitHub Pages sert le site sous un sous-dossier). Accès
  // toujours en pleine écriture (voir initAdminView) : plus de paramètre
  // readonly, l'admin est toujours « chez lui » sur le compte de la cible.
  const base = window.location.origin + window.location.pathname;
  return base + '?admin_view=' + encodeURIComponent(uid);
}
function tjpBigSquareHtml(d) {
  // Une vraie instance de TJP, directement sur le Track Record de cette
  // personne (page d'accueil par défaut de l'app) — voir le commentaire en
  // tête de fichier pour le fonctionnement et les garanties de sécurité.
  const title = (d.name || '').replace(/"/g, '&quot;');
  return (
    `<iframe id="tjpSurveillanceFrame" title="Compte de ${title}" ` +
    `src="${tjpAdminViewUrl(d.user_id)}" ` +
    'style="width:100%;height:100%;border:0;display:block;background:var(--sv-square-bg,transparent);" ' +
    '></iframe>'
  );
}
// ── Petite pop-up d'onglet, posée PAR-DESSUS la fenêtre (qui garde la zone réservée) ──
function tjpRenderTabPopup() {
  const d = _tjpInfoCache;
  const host = document.querySelector('#tjpUserInfoModal .cp-modal');
  if (!host || !_tjpPopupTab || !d) return;
  let p = document.getElementById('tjpTabPopup');
  if (!p) {
    p = document.createElement('div');
    p.id = 'tjpTabPopup';
    host.appendChild(p);
  }
  p.style.cssText =
    'position:absolute;top:64px;right:16px;left:16px;max-width:520px;margin:0 auto;max-height:calc(88vh - 110px);overflow-y:auto;z-index:20;border-radius:10px;box-shadow:0 12px 40px rgba(0,0,0,.45);' +
    'background:var(--sv-pop-bg,var(--cp-modal-background,#151925));border:1px solid var(--sv-pop-bd,var(--border,#1e2a3a));';
  p.innerHTML =
    '<div style="display:flex;justify-content:flex-end;padding:6px 8px 0;">' +
    '<button id="tjpPopupCloseBtn" style="background:transparent;border:none;color:var(--muted);font-size:16px;cursor:pointer;line-height:1;padding:4px 6px;">×</button>' +
    '</div>' +
    `<div style="padding:4px 20px 20px;">${tjpTabBodyHtml(d)}</div>`;
  document.getElementById('tjpPopupCloseBtn').onclick = tjpCloseTabPopup;
  tjpBindTabHandlers(d.user_id);
}
function tjpCloseTabPopup() {
  _tjpPopupTab = null;
  const p = document.getElementById('tjpTabPopup');
  if (p) p.remove();
}
function tjpFmtDate(x) {
  if (!x) return '—';
  const d = new Date(x);
  if (isNaN(d)) return '—';
  const p2 = n => (n < 10 ? '0' : '') + n;
  return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
}
function tjpTabBodyHtml(d) {
  if (_tjpPopupTab === 'infos') {
    const accountsHtml = (d.accounts || [])
      .map(a => `<li>${(a.name || 'Compte').replace(/</g, '&lt;')} — ${a.capital != null ? a.capital : '—'}</li>`)
      .join('');
    return `
      <div style="font-size:12px;color:var(--sv-infos-tx,var(--text));line-height:1.8;">
        <div><b>E-mail :</b> ${d.email || '—'}</div>
        <div><b>Arrivée sur TJP :</b> ${tjpFmtDate(d.created_at)}</div>
        <div><b>Dernière connexion :</b> ${tjpFmtDate(d.last_sign_in)}</div>
        <div><b>Vu pour la dernière fois :</b> ${tjpFmtDate(d.last_seen)}</div>
        <div style="margin-top:8px;"><b>Comptes de trading :</b></div>
        <ul style="margin:4px 0 0 18px;padding:0;">${accountsHtml || '<li>Aucun</li>'}</ul>
      </div>`;
  }
  if (_tjpPopupTab === 'reset') {
    return `
      <div style="font-size:12px;color:var(--sv-reset-tx,var(--text));line-height:1.6;background:var(--sv-reset-bg,transparent);border:1px solid var(--sv-reset-bd,transparent);border-radius:8px;padding:12px;">
        Réinitialise son code PIN. Tu ne verras jamais ni l'ancien ni le nouveau : il en redéfinira un à sa prochaine connexion Google.
        <div style="margin-top:10px;">
          <button id="tjpResetPinBtn" class="btn btn-d">RÉINITIALISER LE MOT DE PASSE</button>
        </div>
      </div>`;
  }
  if (_tjpPopupTab === 'ban') {
    const isBanned = !!d.banned_until;
    return `
      <div style="font-size:12px;color:var(--sv-ban-tx,var(--text));background:var(--sv-ban-bg,transparent);border:1px solid var(--sv-ban-bd,transparent);border-radius:8px;padding:12px;">
        ${isBanned ? `<div style="margin-bottom:10px;color:var(--sv-ban-title,#ef4444);">Actuellement banni jusqu'au ${tjpFmtDate(d.banned_until)}.</div>` : ''}
        <div style="display:flex;align-items:flex-end;gap:8px;">
          <div class="fg" style="width:70px;"><label>Nombre</label><input type="number" id="tjpBanN" min="1" step="1" value="1"></div>
          <div class="fg" style="flex:1;"><label>Unité</label><select id="tjpBanUnit">${TJP_BAN_UNITS.map(u => '<option value="' + u[0] + '">' + u[1] + '</option>').join('')}</select></div>
          <button id="tjpBanConfirmBtn" title="Valider le ban" style="flex-shrink:0;background:var(--sv-ban-check-bg,transparent);border:1px solid var(--sv-ban-check-bd,var(--border,#1e2a3a));border-radius:6px;color:var(--sv-ban-check-tx,#22c55e);width:34px;height:34px;cursor:pointer;font-size:16px;">✓</button>
        </div>
        <div class="fg" style="margin-top:10px;"><label>Motif (facultatif)</label><textarea id="tjpBanReasonInput" rows="3" style="width:100%;resize:vertical;font-family:var(--mono);font-size:12px;">${isBanned && d.ban_reason ? d.ban_reason.replace(/</g, '&lt;') : ''}</textarea></div>
        ${isBanned ? `<button id="tjpUnbanBtn" class="btn btn-g" style="color:var(--sv-ban-title,#ef4444);margin-top:10px;">DÉBAN</button>` : ''}
      </div>`;
  }
  if (_tjpPopupTab === 'themes') {
    return `<div style="font-size:12px;">${tjpThemesPanelHtml()}</div>`;
  }
  return '';
}
function tjpBindTabHandlers(uid) {
  const resetBtn = document.getElementById('tjpResetPinBtn');
  if (resetBtn) resetBtn.onclick = () => tjpConfirmResetPin(uid);
  const confirmBtn = document.getElementById('tjpBanConfirmBtn');
  if (confirmBtn) confirmBtn.onclick = () => tjpDoBan(uid);
  const unbanBtn = document.getElementById('tjpUnbanBtn');
  if (unbanBtn) unbanBtn.onclick = () => tjpDoUnban(uid);
}
// ── Onglet Thèmes : personnalisation complète des couleurs de cet outil ──
const TJP_THEME_VARS = [
  ['--sv-win-bg', 'Fond de la fenêtre', 'Fenêtre utilisateur', '#11141d'],
  ['--sv-win-bd', 'Bordure de la fenêtre', 'Fenêtre utilisateur', '#232838'],
  ['--sv-win-bar-bg', 'Fond du bandeau', 'Fenêtre utilisateur', '#151925'],
  ['--sv-win-bar-bd', 'Bordure du bandeau', 'Fenêtre utilisateur', '#232838'],
  ['--sv-name-tx', "Couleur du nom de l'utilisateur", 'Fenêtre utilisateur', '#e7e9f1'],
  ['--sv-square-bg', 'Fond de la zone de prise de contrôle', 'Fenêtre utilisateur', '#151925'],
  ['--sv-square-bd', 'Bordure de la zone de prise de contrôle', 'Fenêtre utilisateur', '#232838'],
  ['--sv-square-tx', 'Texte de la zone de prise de contrôle', 'Fenêtre utilisateur', '#8189a1'],
  ['--sv-dot-on', 'Point — en ligne (allumé)', 'Statut en ligne', '#34d399'],
  ['--sv-dot-off', 'Point — hors ligne (éteint)', 'Statut en ligne', '#8189a1'],
  ['--sv-dot-tx', 'Texte « en ligne / hors ligne »', 'Statut en ligne', '#8189a1'],
  ['--sv-lock-bg', 'Bouton lecture/modification — fond', 'Lecture / modification', '#1a1f31'],
  ['--sv-lock-bd', 'Bouton lecture/modification — bordure', 'Lecture / modification', '#232838'],
  ['--sv-lock-tx', 'Bouton lecture/modification — texte', 'Lecture / modification', '#e7e9f1'],
  ['--sv-lock-icon', 'Bouton lecture/modification — icône cadenas', 'Lecture / modification', '#fafafa'],
  ['--sv-close-bg', 'Bouton Fermer — fond', 'Bouton Fermer', '#1a1f31'],
  ['--sv-close-bd', 'Bouton Fermer — bordure', 'Bouton Fermer', '#232838'],
  ['--sv-close-tx', 'Bouton Fermer — texte', 'Bouton Fermer', '#e7e9f1'],
  ['--sv-menu-bg', 'Menu déroulant — fond', 'Menu déroulant', '#11141d'],
  ['--sv-menu-bd', 'Menu déroulant — bordure', 'Menu déroulant', '#232838'],
  ['--sv-menu-tx', 'Menu déroulant — texte', 'Menu déroulant', '#e7e9f1'],
  ['--sv-menu-hover', 'Menu déroulant — survol', 'Menu déroulant', '#1a1f31'],
  ['--sv-pop-bg', "Pop-up d'onglet — fond", 'Menu déroulant', '#151925'],
  ['--sv-pop-bd', "Pop-up d'onglet — bordure", 'Menu déroulant', '#232838'],
  ['--sv-infos-tx', 'Onglet Infos — texte', 'Onglet Infos', '#e7e9f1'],
  ['--sv-reset-bg', 'Onglet Mot de passe — fond', 'Onglet Mot de passe', '#151925'],
  ['--sv-reset-bd', 'Onglet Mot de passe — bordure', 'Onglet Mot de passe', '#232838'],
  ['--sv-reset-tx', 'Onglet Mot de passe — texte', 'Onglet Mot de passe', '#e7e9f1'],
  ['--sv-ban-bg', 'Onglet Ban — fond', 'Onglet Ban', '#151925'],
  ['--sv-ban-bd', 'Onglet Ban — bordure', 'Onglet Ban', '#232838'],
  ['--sv-ban-tx', 'Onglet Ban — texte', 'Onglet Ban', '#e7e9f1'],
  ['--sv-ban-title', 'Onglet Ban — titres', 'Onglet Ban', '#fb7185'],
  ['--sv-ban-check-bg', 'Bouton coche (✓) — fond', 'Onglet Ban', '#34d399'],
  ['--sv-ban-check-bd', 'Bouton coche (✓) — bordure', 'Onglet Ban', '#34d399'],
  ['--sv-ban-check-tx', 'Bouton coche (✓) — icône', 'Onglet Ban', '#0b0d14'],
  ['--sv-screen-title', 'Écran de ban (vu par le banni) — titre', 'Écran de ban', '#fb7185'],
  ['--sv-screen-bg', 'Écran de ban — fond', 'Écran de ban', '#0b0d14'],
  ['--sv-screen-tx', 'Écran de ban — texte', 'Écran de ban', '#e7e9f1'],
  ['--sv-screen-count', 'Écran de ban — compte à rebours', 'Écran de ban', '#f6bd4f'],
  ['--sv-screen-out-bg', 'Écran de ban — bouton Déconnexion fond', 'Écran de ban', '#0b0d14'],
  ['--sv-screen-out-bd', 'Écran de ban — bouton Déconnexion bordure', 'Écran de ban', '#fb7185'],
  ['--sv-screen-out-tx', 'Écran de ban — bouton Déconnexion texte', 'Écran de ban', '#fb7185']
];
// Même rendu (classes te-sec-title / te-row / te-label / te-swatch) et même
// sélecteur de couleur (openCP) que l'onglet « Thème » natif de l'app — on
// ne réinvente rien, on branche juste nos variables --sv-* dessus.
function tjpTeHex(v, fallback) {
  try {
    if (typeof teVals !== 'undefined' && teVals[v] !== undefined) {
      const h = typeof rgba2hex === 'function' ? rgba2hex(teVals[v]) : teVals[v];
      if (h && /^#[0-9a-fA-F]{6}$/.test(h)) return h;
    }
    const cur = getComputedStyle(document.documentElement).getPropertyValue(v).trim();
    if (/^#[0-9a-fA-F]{6}$/.test(cur)) return cur;
  } catch (e) {}
  return fallback;
}
function tjpOCP(v, label, fallback) {
  try {
    if (typeof teVals === 'undefined' || typeof openCP !== 'function') return;
    if (teVals[v] === undefined) {
      teVals[v] = getComputedStyle(document.documentElement).getPropertyValue(v).trim() || fallback;
    }
    const prev = teVals[v] || fallback;
    const hex = (typeof rgba2hex === 'function' ? rgba2hex(prev) : prev) || fallback;
    const alpha = typeof getAlpha === 'function' ? getAlpha(prev) : null;
    // #cpOverlay a le même z-index que les pop-up de surveillance ; on le
    // ramène toujours au tout premier plan au moment de l'ouvrir.
    tjpBringToFront(document.getElementById('cpOverlay'));
    openCP(label, hex, newHex => {
      if (typeof teHist !== 'undefined') teHist.push({...teVals});
      teVals[v] = alpha !== null && typeof hexToRgbaWithAlpha === 'function' ? hexToRgbaWithAlpha(newHex, alpha) : newHex;
      if (typeof applyTheme === 'function') applyTheme();
      else document.documentElement.style.setProperty(v, teVals[v]);
      tjpRenderTabPopup(); // remet à jour la pastille affichée dans notre pop-up
      // Les couleurs de l'écran de ban doivent être visibles par la personne
      // bannie, pas seulement enregistrées dans le thème perso de l'admin
      // (journal_data.theme, jamais lu par un autre compte) — voir
      // tjpPushBanScreenTheme / tjp_admin_settings.
      if (TJP_BAN_SCREEN_THEME_VARS.indexOf(v) !== -1 && typeof tjpPushBanScreenTheme === 'function') {
        tjpPushBanScreenTheme();
      }
    });
  } catch (e) {
    console.warn('tjpOCP:', e);
  }
}
// Envoie (avec un léger anti-rebond : plusieurs couleurs changées à la suite
// ne déclenchent qu'un seul envoi) les 7 couleurs --sv-screen-* courantes
// vers tjp_admin_settings (lu par TOUT le monde via tjp_heartbeat), pour
// qu'elles s'affichent sur l'écran de la personne bannie.
let _tjpBanThemePushTimer = null;
function tjpPushBanScreenTheme() {
  clearTimeout(_tjpBanThemePushTimer);
  _tjpBanThemePushTimer = setTimeout(async () => {
    try {
      if (!window.sb || typeof currentUser === 'undefined' || !currentUser) return;
      const value = {};
      TJP_BAN_SCREEN_THEME_VARS.forEach(v => {
        value[v] =
          (typeof teVals !== 'undefined' && teVals[v]) ||
          getComputedStyle(document.documentElement).getPropertyValue(v).trim();
      });
      const {error} = await sb
        .from('tjp_admin_settings')
        .upsert({key: 'ban_screen_theme', value, updated_at: new Date().toISOString(), updated_by: currentUser.id}, {onConflict: 'key'});
      if (error) console.warn('Envoi du thème global de l\'écran de ban échoué :', error);
    } catch (e) {
      console.warn('Envoi du thème global de l\'écran de ban échoué (exception) :', e);
    }
  }, 400);
}
function tjpThemesPanelHtml() {
  const sections = [];
  const seen = new Set();
  TJP_THEME_VARS.forEach(t => {
    if (!seen.has(t[2])) {
      seen.add(t[2]);
      sections.push(t[2]);
    }
  });
  const esc = s => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  return (
    '<div class="te-grid-inner" style="display:block;padding:0;">' +
    sections
      .map(sec => {
        const rows = TJP_THEME_VARS.filter(t => t[2] === sec)
          .map(t => {
            const hex = tjpTeHex(t[0], t[3]);
            return `<div class="te-row"><div class="te-label">${t[1]}</div><div class="te-swatch" style="background:${hex}" onclick="tjpOCP('${t[0]}','${esc(t[1])}','${t[3]}')"></div></div>`;
          })
          .join('');
        return `<div style="margin-bottom:10px;"><div class="te-sec-title">${sec}</div>${rows}</div>`;
      })
      .join('') +
    '</div>'
  );
}
async function tjpRefreshUserInfo(uid) {
  try {
    const {data, error} = await sb.rpc('tjp_admin_user_info', {uid});
    if (error || !data) throw error || new Error('Introuvable');
    _tjpInfoCache = data;
    tjpRenderUserInfo();
  } catch (e) {
    console.warn('tjpRefreshUserInfo:', e);
  }
}
function tjpConfirmResetPin(uid) {
  const go = () => tjpDoResetPin(uid);
  if (typeof showConfirm === 'function') {
    showConfirm(
      'Réinitialiser le PIN',
      "Son code PIN actuel sera effacé. Il devra en redéfinir un nouveau à sa prochaine connexion Google. Tu ne verras jamais ni l'ancien ni le nouveau PIN.",
      go
    );
  } else if (confirm('Réinitialiser le code PIN de cet utilisateur ?')) {
    go();
  }
}
async function tjpDoResetPin(uid) {
  try {
    const {error} = await sb.rpc('tjp_admin_reset_pin', {uid});
    if (error) throw error;
    if (typeof showSync === 'function') showSync('✓ Mot de passe réinitialisé', '#22c55e');
  } catch (e) {
    console.warn('tjpDoResetPin:', e);
    if (typeof showSync === 'function') showSync('⚠ Réinitialisation impossible', '#ef4444');
  }
}
const TJP_BAN_UNITS = [
  ['min', 'minute(s)', 60],
  ['h', 'heure(s)', 3600],
  ['j', 'jour(s)', 86400],
  ['mois', 'mois', 30 * 86400],
  ['an', 'année(s)', 365 * 86400]
];
async function tjpDoBan(uid) {
  const n = parseInt(document.getElementById('tjpBanN').value, 10);
  const unitKey = document.getElementById('tjpBanUnit').value;
  const reason = document.getElementById('tjpBanReasonInput').value.trim();
  const unit = TJP_BAN_UNITS.find(u => u[0] === unitKey);
  if (!n || n <= 0 || !unit) return;
  const untilTs = new Date(Date.now() + n * unit[2] * 1000).toISOString();
  try {
    const {error} = await sb.rpc('tjp_admin_ban', {uid, until_ts: untilTs, reason: reason || null});
    if (error) throw error;
    if (typeof showSync === 'function') showSync('✓ Compte banni', '#22c55e');
    tjpRefreshUserInfo(uid);
  } catch (e) {
    console.warn('tjpDoBan:', e);
    if (typeof showSync === 'function') showSync('⚠ Ban impossible', '#ef4444');
  }
}
async function tjpDoUnban(uid) {
  try {
    const {error} = await sb.rpc('tjp_admin_unban', {uid});
    if (error) throw error;
    if (typeof showSync === 'function') showSync('✓ Compte débanni', '#22c55e');
    tjpRefreshUserInfo(uid);
  } catch (e) {
    console.warn('tjpDoUnban:', e);
    if (typeof showSync === 'function') showSync('⚠ Déban impossible', '#ef4444');
  }
}

// ═══════════════════════════════════════════════════════════════════════
// Écran affiché à un utilisateur banni (vérifié à chaque connexion, puis
// toutes les 5 s). Bloqué aussi côté serveur (RLS) — ceci n'est que
// l'affichage.
// ═══════════════════════════════════════════════════════════════════════
let _tjpBanInterval = null;
function tjpFmtCountdown(ms) {
  if (ms < 0) ms = 0;
  const s = Math.floor(ms / 1000);
  const days = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const p2 = n => (n < 10 ? '0' : '') + n;
  return (days > 0 ? days + 'j ' : '') + p2(h) + ':' + p2(m) + ':' + p2(sec);
}
// Les 7 variables --sv-screen-* sont choisies par l'admin dans l'onglet
// Thèmes de l'outil de surveillance, mais DOIVENT s'afficher chez la
// personne bannie (pas seulement chez l'admin) : voir tjpApplyBanScreenTheme.
const TJP_BAN_SCREEN_THEME_VARS = [
  '--sv-screen-title',
  '--sv-screen-bg',
  '--sv-screen-tx',
  '--sv-screen-count',
  '--sv-screen-out-bg',
  '--sv-screen-out-bd',
  '--sv-screen-out-tx'
];
// Pose les couleurs globales choisies par l'admin (reçues via tjp_heartbeat,
// colonne tjp_admin_settings) sur CE document, même si ce n'est pas celui de
// l'admin — sans ça, seul le navigateur de l'admin (qui a ces variables dans
// son propre thème personnel, jamais lu par les autres comptes) les affichait.
function tjpApplyBanScreenTheme(theme) {
  if (!theme || typeof theme !== 'object') return;
  TJP_BAN_SCREEN_THEME_VARS.forEach(v => {
    if (typeof theme[v] === 'string' && theme[v]) {
      document.documentElement.style.setProperty(v, theme[v]);
    }
  });
}
function tjpShowBanScreen(untilMs, reason, byName, serverOffsetMs, banTheme) {
  tjpApplyBanScreenTheme(banTheme);
  let el = document.getElementById('tjpBanScreen');
  if (!el) {
    el = document.createElement('div');
    el.id = 'tjpBanScreen';
    el.style.cssText =
      'position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;text-align:center;padding:24px;' +
      'background:var(--sv-screen-bg,rgba(8,10,16,.42));-webkit-backdrop-filter:blur(9px);backdrop-filter:blur(9px);font-family:var(--mono,monospace);';
    el.innerHTML =
      '<div style="font-size:16px;font-weight:600;color:var(--sv-screen-title,#ef4444);">Vous avez été banni par <span id="tjpBanByName"></span></div>' +
      '<div style="font-size:13px;color:var(--sv-screen-tx,#c7d2e4);">Votre compte sera disponible dans :</div>' +
      '<div id="tjpBanCountdown" style="font-size:34px;font-weight:700;color:var(--sv-screen-count,#ef4444);letter-spacing:1px;"></div>' +
      '<div id="tjpBanReason" style="display:none;max-width:420px;font-size:12px;color:var(--sv-screen-tx,#c7d2e4);background:rgba(255,255,255,.04);border:1px solid var(--border,#1e2a3a);border-radius:6px;padding:10px 14px;margin-top:4px;white-space:pre-line;"></div>' +
      '<button id="tjpBanLogoutBtn" style="margin-top:18px;background:var(--sv-screen-out-bg,transparent);border:1px solid var(--sv-screen-out-bd,#ef4444);color:var(--sv-screen-out-tx,#ef4444);font-family:var(--mono,monospace);font-size:12px;padding:8px 18px;border-radius:6px;cursor:pointer;">Déconnexion</button>';
    document.body.appendChild(el);
    document.getElementById('tjpBanLogoutBtn').onclick = function () {
      // On enlève d'abord l'écran de ban (et on arrête ses minuteurs) : sinon
      // il reste affiché par-dessus l'écran de connexion après déconnexion.
      if (_tjpBanInterval) {
        clearInterval(_tjpBanInterval);
        _tjpBanInterval = null;
      }
      if (_tjpHeartbeatTimer) {
        clearInterval(_tjpHeartbeatTimer);
        _tjpHeartbeatTimer = null;
      }
      tjpHideBanScreen();
      if (typeof resetPin === 'function') resetPin();
    };
  }
  document.getElementById('tjpBanByName').textContent = byName || "l'administrateur";
  const reasonEl = document.getElementById('tjpBanReason');
  if (reason && reason.trim()) {
    reasonEl.textContent = reason;
    reasonEl.style.display = 'block';
  } else {
    reasonEl.style.display = 'none';
  }
  if (_tjpBanInterval) clearInterval(_tjpBanInterval);
  function tick() {
    const remaining = untilMs - (Date.now() + serverOffsetMs);
    const cd = document.getElementById('tjpBanCountdown');
    if (!cd) {
      clearInterval(_tjpBanInterval);
      return;
    }
    if (remaining <= 0) {
      clearInterval(_tjpBanInterval);
      tjpHideBanScreen();
      if (typeof _tjpOrigAfterPinValidated === 'function') _tjpOrigAfterPinValidated();
      return;
    }
    cd.textContent = tjpFmtCountdown(remaining);
  }
  tick();
  _tjpBanInterval = setInterval(tick, 1000);
}
function tjpHideBanScreen() {
  const el = document.getElementById('tjpBanScreen');
  if (el) el.remove();
}
async function tjpCheckBanAndMaybeShow() {
  try {
    const {data, error} = await sb.rpc('tjp_heartbeat');
    if (error || !data) return false;
    if (data.banned_until && data.banned_until > data.now) {
      tjpShowBanScreen(data.banned_until, data.ban_reason, data.banned_by_name, data.now - Date.now(), data.ban_screen_theme);
      return true;
    }
  } catch (e) {
    console.warn('tjpCheckBanAndMaybeShow:', e);
  }
  return false;
}

// ── Présence (toutes les 5 s) + relance du contrôle de ban pendant l'usage ──
let _tjpHeartbeatTimer = null;
function tjpStartHeartbeatLoop() {
  if (_tjpHeartbeatTimer) return;
  _tjpHeartbeatTimer = setInterval(async () => {
    // Session déjà détectée comme morte (voir pushToCloud/tjpTryRecoverSession
    // dans app-part2.js) : inutile de continuer à marteler le serveur toutes
    // les 5s, l'utilisateur a déjà le bandeau "reconnecte-toi" affiché.
    if (typeof _tjpSessionDead !== 'undefined' && _tjpSessionDead) return;
    try {
      const {data, error} = await sb.rpc('tjp_heartbeat');
      if (error) {
        if (typeof tjpTryRecoverSession === 'function') await tjpTryRecoverSession();
        return;
      }
      if (data && data.banned_until && data.banned_until > data.now) {
        clearInterval(_tjpHeartbeatTimer);
        _tjpHeartbeatTimer = null;
        tjpShowBanScreen(data.banned_until, data.ban_reason, data.banned_by_name, data.now - Date.now(), data.ban_screen_theme);
      }
    } catch (e) {}
  }, 5000);
}

// ═══════════════════════════════════════════════════════════════════════
// Mode admin "surveillance" — exécuté UNIQUEMENT dans l'iframe ouvert
// ci-dessus (?admin_view=uid), jamais dans un onglet normal. Appelé depuis
// initAuth() (app-part2.js), tout en haut, avant l'écran e-mail/PIN.
// ═══════════════════════════════════════════════════════════════════════
function tjpAdminViewParams() {
  let p;
  try {
    p = new URLSearchParams(window.location.search);
  } catch (e) {
    return null;
  }
  const uid = p.get('admin_view');
  if (!uid) return null;
  return {uid: uid};
}
// Conservées pour compatibilité avec d'éventuels appels restants dans
// app-part2.js : plus jamais vraies maintenant que l'accès admin est
// toujours en écriture complète (voir initAdminView), donc inertes.
function tjpAdminWriteBlocked() {
  return false;
}
function tjpAdminBlockedToast() {}
async function initAdminView(params) {
  // L'écran de connexion Google (#overlayGoogle) est visible par défaut dans
  // le HTML tant qu'aucune session n'a encore été traitée : on le masque
  // tout de suite, car on ne passe jamais par le flux normal (applyUser /
  // validation du PIN) qui s'en charge d'habitude.
  if (typeof showOverlay === 'function') showOverlay(null);
  else document.querySelectorAll('.auth-overlay').forEach(el => el.classList.remove('active'));

  const wait = document.createElement('div');
  wait.id = 'tjpAdminWait';
  wait.style.cssText =
    'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;text-align:center;' +
    'padding:24px;background:#0b0d14;color:#8189a1;font-family:var(--mono,monospace);font-size:13px;';
  wait.textContent = 'Chargement du compte…';
  document.body.appendChild(wait);

  let session = null;
  try {
    const {data} = await sb.auth.getSession();
    session = data && data.session;
  } catch (e) {}
  if (!session || !session.user) {
    // Pas de session dans cet onglet (cookies bloqués, etc.) : retombe sur le
    // parcours normal plutôt que de rester bloqué sur cet écran de chargement.
    wait.remove();
    return typeof initAuth === 'function' ? initAuth() : null;
  }

  // Vérification côté serveur, jamais déduite de l'URL : exactement la même
  // fonction que celle qui protège les policies RLS "tj_admin_all".
  let isAdmin = false;
  try {
    const r = await sb.rpc('tjp_is_admin');
    isAdmin = !r.error && r.data === true;
  } catch (e) {}
  if (!isAdmin) {
    wait.innerHTML = 'Accès refusé : ce compte n\'est pas administrateur.';
    return;
  }

  // Sous-comptes de la cible + le plus récemment modifié (= "dernier compte
  // actif"), pour y arriver directement plutôt que sur un compte vide.
  let accounts = [];
  try {
    const r = await sb
      .from('journal_data')
      .select('acc_id, acc_name, updated_at, deleted')
      .eq('user_id', params.uid);
    (r.data || []).forEach(row => {
      if (!row.acc_id || row.acc_id === '__global__' || row.deleted) return;
      accounts.push({id: row.acc_id, name: row.acc_name || row.acc_id, updated_at: row.updated_at});
    });
  } catch (e) {}
  accounts.sort((a, b) => new Date(b.updated_at || 0) - new Date(a.updated_at || 0));

  // Accès toujours en pleine écriture : l'admin navigue comme s'il était
  // le propriétaire du compte (plus de cadenas / lecture seule — retiré à
  // la demande). RLS (tj_admin_all / tjp_is_admin) reste le vrai garde-fou
  // côté serveur ; ceci ne fait que refléter qu'il n'y a plus de restriction
  // côté client.
  window._tjpAdminView = {uid: params.uid, readOnly: false, adminEmail: session.user.email};

  // Bascule l'identité locale sur la cible — UNIQUEMENT dans cet onglet
  // iframe (une fenêtre JS séparée de l'onglet principal de l'admin). Tout
  // le moteur existant (profileKey/accKey, push/pull cloud, thème, chat IA…)
  // s'en sert déjà pour cloisonner les données par uid ; on le réutilise tel
  // quel au lieu de dupliquer sa logique. La VRAIE session Supabase de cet
  // onglet, elle, reste celle de l'administrateur tout du long.
  currentUser = {id: params.uid, email: null};

  if (accounts.length) {
    if (typeof saveAccounts === 'function') {
      saveAccounts(accounts.map(a => ({id: a.id, name: a.name, pinHash: null, createdAt: Date.now()})));
    }
    if (typeof setActiveAccId === 'function') setActiveAccId(accounts[0].id);
  }

  if (typeof reanchorToCurrentUser === 'function') reanchorToCurrentUser();
  if (typeof initialPullWithRetry === 'function') await initialPullWithRetry();
  if (typeof pullGlobalChatData === 'function') pullGlobalChatData();
  if (typeof discoverCloudAccounts === 'function') {
    const changed = await discoverCloudAccounts();
    if (changed && typeof renderAccountMenu === 'function') renderAccountMenu();
  }

  // La vue admin ne passe jamais par le flux normal de connexion (code PIN),
  // or c'est CE flux (afterPinValidated) qui déclenche d'habitude fcInit() —
  // l'onglet "Ami" (contacts + conversations) restait donc vide même avec
  // les bonnes policies RLS en lecture, faute d'être jamais chargé. On
  // l'appelle donc nous-mêmes ici, maintenant que currentUser pointe bien
  // sur la cible : fcLoadContacts()/les messages utilisent déjà currentUser.id,
  // exactement comme le reste de l'app.
  if (typeof fcInit === 'function') {
    try {
      fcInit();
    } catch (e) {
      console.warn('fcInit (vue admin) :', e);
    }
  }

  // Même logique que pour fcInit() juste au-dessus : la vue admin ne passe
  // jamais par la connexion normale, qui déclenche d'habitude la migration
  // des anciennes images (base64/Supabase Storage -> R2, voir
  // migrateImagesToStorage) vers le compte de stockage compté par le quota.
  // Sans cet appel, les anciens trades de la personne consultée ne seraient
  // jamais comptés tant qu'elle ne se connecte pas elle-même.
  if (
    typeof migrateImagesToStorage === 'function' &&
    typeof accKey === 'function' &&
    !localStorage.getItem(accKey('tjp_images_migrated_v2'))
  ) {
    try {
      migrateImagesToStorage();
    } catch (e) {
      console.warn('migrateImagesToStorage (vue admin) :', e);
    }
  }

  if (typeof showOverlay === 'function') showOverlay(null); // au cas où un autre appel l'aurait rouvert entre-temps
  wait.remove();
  if (typeof startRealtime === 'function') setTimeout(startRealtime, 500);
  if (typeof startPolling === 'function') startPolling();
}
// (tjpApplyAdminLockState / tjpInstallAdminBanner retirés : plus de cadenas
// ni de bandeau — la barre du haut, avec le nom et le statut de la
// personne, suffit à savoir sur quel compte on est. Voir initAdminView.)

// ── Branchement sur la connexion réussie (après code PIN) ──
const _tjpOrigAfterPinValidated = window.afterPinValidated;
if (typeof _tjpOrigAfterPinValidated === 'function') {
  window.afterPinValidated = async function (...args) {
    // On laisse d'abord l'app afficher le Track Record normalement, PUIS on
    // pose l'écran de ban par-dessus si besoin — jamais sur l'écran de
    // connexion / code PIN.
    await _tjpOrigAfterPinValidated(...args);
    await tjpCheckBanAndMaybeShow();
    tjpStartHeartbeatLoop();
  };
}
