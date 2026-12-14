// ═══════════════════════════════════════════════════════════════════════
// NOTES DU JOUR (calendrier) — module additif, zéro-édition des fichiers
// existants : wrap window.renderCalendar (déjà lui-même enveloppé par
// calendar-timeframes.js), ajoute un petit bouton "notes" dans chaque case
// jour (uniquement en mode "jour" — repéré via la présence de .cal-grid,
// seul mode qui en produit une), et une fenêtre liste + éditeur par jour.
// Stockage : table Supabase tjp_day_notes (RLS : visible seulement par son
// auteur + modération admin, comme le reste de l'app), scopée par compte de
// trading actif (_currentAccId), comme les trades eux-mêmes.
// ═══════════════════════════════════════════════════════════════════════
(function () {
  'use strict';

  const DN_TABLE = 'tjp_day_notes';
  const DN_ICON =
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 2.5h7l3 3v8a.5.5 0 0 1-.5.5h-9a.5.5 0 0 1-.5-.5v-10a.5.5 0 0 1 .5-.5z"/><path d="M10 2.5V6h3"/><path d="M5 8.2h6M5 10.4h6M5 12.6h3.5"/></svg>';

  let dnCache = {}; // "accId::YYYY-MM-DD" -> [note, ...]
  let dnLoadedMonths = {}; // accId -> Set("YYYY-MM")
  let dnCurrentDate = null;
  let dnMode = 'list'; // 'list' | 'editor'
  let dnEditingId = null; // id de la note en cours d'édition, ou null si nouvelle note
  let dnSnapshot = null; // {title, content, font_size, color} au moment de l'ouverture de l'éditeur
  let dnPendingTitle = null; // titre déjà saisi (nouvelle note), avant ouverture de l'éditeur

  function dnAccId() {
    return typeof _currentAccId !== 'undefined' && _currentAccId ? _currentAccId : 'acc_1';
  }
  function dnKey(date) {
    return dnAccId() + '::' + date;
  }
  function dnMonthKeyOf(date) {
    return date.slice(0, 7);
  }
  function dnNotesFor(date) {
    return (dnCache[dnKey(date)] || []).slice().sort((a, b) => a.created_at < b.created_at ? -1 : 1);
  }

  // ── Chargement (par mois affiché, mis en cache) ─────────────────────
  async function dnEnsureMonthLoaded(y, m) {
    const accId = dnAccId();
    const mk = y + '-' + String(m + 1).padStart(2, '0');
    dnLoadedMonths[accId] = dnLoadedMonths[accId] || new Set();
    if (dnLoadedMonths[accId].has(mk)) return;
    dnLoadedMonths[accId].add(mk);
    const from = `${mk}-01`;
    const lastDay = new Date(y, m + 1, 0).getDate();
    const to = `${mk}-${String(lastDay).padStart(2, '0')}`;
    try {
      const {data, error} = await sb
        .from(DN_TABLE)
        .select('*')
        .eq('user_id', currentUser.id)
        .eq('acc_id', accId)
        .gte('note_date', from)
        .lte('note_date', to)
        .order('created_at', {ascending: true});
      if (error) {
        dnLoadedMonths[accId].delete(mk);
        console.error('Notes du jour : erreur de chargement', error);
        return;
      }
      (data || []).forEach(n => {
        const k = accId + '::' + n.note_date;
        dnCache[k] = dnCache[k] || [];
        if (!dnCache[k].find(x => x.id === n.id)) dnCache[k].push(n);
      });
      dnDecorateAllButtons();
      if (dnMode === 'list' && dnCurrentDate && dnMonthKeyOf(dnCurrentDate) === mk) dnRenderList();
    } catch (e) {
      dnLoadedMonths[accId].delete(mk);
      console.error('Notes du jour : erreur de chargement', e);
    }
  }

  // ── HTML / CSS injectés une fois au chargement ──────────────────────
  const DN_CSS = `
.cal-day{position:relative;}
.cal-note-btn{position:absolute;top:1px;right:1px;width:13px;height:13px;padding:0;display:flex;align-items:center;justify-content:center;background:transparent;border:none;cursor:pointer;color:var(--muted);opacity:.45;z-index:2;}
.cal-note-btn svg{width:11px;height:11px;}
.cal-note-btn:hover{opacity:.9;}
.cal-note-btn.has-notes{opacity:.95;color:var(--green);}
.dn-overlay{position:fixed;inset:0;background:rgba(0,0,0,.72);z-index:900;display:none;align-items:center;justify-content:center;}
.dn-overlay.open{display:flex;}
.dn-box{background:var(--confirm-box-background);border:1px solid var(--confirm-box-border);border-radius:10px;width:360px;max-width:92vw;max-height:84vh;display:flex;flex-direction:column;overflow:hidden;}
.dn-head{display:flex;align-items:center;gap:8px;padding:14px 16px 10px;font-family:var(--mono);font-size:12px;color:var(--confirm-box-h3-color);border-bottom:1px solid var(--cal-day-border);}
.dn-list{flex:1;overflow-y:auto;overflow-x:hidden;padding:8px 10px;min-height:60px;}
.dn-list-empty{font-size:11px;color:var(--muted);text-align:center;padding:18px 6px;}
.dn-list-item{display:flex;align-items:center;gap:8px;padding:9px 10px;border-radius:6px;cursor:pointer;font-size:12px;color:var(--confirm-box-p-color);margin-bottom:4px;}
.dn-list-item:hover{background:var(--row-hover);}
.dn-list-item .dn-item-ic{opacity:.6;flex-shrink:0;}
.dn-list-item .dn-item-ic svg{width:13px;height:13px;}
.dn-list-item .dn-item-title{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;}
.dn-add-row{padding:10px 14px 14px;}
.dn-add-btn{width:100%;border:1px dashed var(--btn-g-bd);background:transparent;color:var(--muted);border-radius:6px;padding:9px;cursor:pointer;font-family:var(--mono);font-size:16px;line-height:1;}
.dn-add-btn:hover{color:var(--green);border-color:var(--green);}
.dn-editor-head{display:flex;align-items:center;gap:8px;padding:10px 10px;border-bottom:1px solid var(--cal-day-border);}
.dn-back-btn{background:transparent;border:none;color:var(--muted);font-size:16px;cursor:pointer;padding:2px 6px;}
.dn-back-btn:hover{color:var(--confirm-box-p-color);}
.dn-editor-title{flex:1;background:transparent;border:none;color:var(--confirm-box-h3-color);font-family:var(--mono);font-size:12px;outline:none;}
.dn-editor-toolbar{display:flex;align-items:center;gap:8px;padding:8px 12px;font-family:var(--mono);font-size:9px;color:var(--muted);border-bottom:1px solid var(--cal-day-border);}
.dn-editor-toolbar input[type=number]{width:46px;}
.dn-color-swatch{width:16px;height:16px;border-radius:4px;border:1px solid var(--cal-day-border);cursor:pointer;}
.dn-textarea{flex:1;width:100%;box-sizing:border-box;border:none;outline:none;background:transparent;resize:none;padding:12px 14px;font-family:inherit;white-space:pre-wrap;word-break:break-word;overflow-x:hidden;overflow-y:auto;min-height:220px;}
.dn-footer{display:flex;justify-content:flex-end;padding:10px 14px 14px;}
.dn-validate-btn{width:34px;height:34px;border-radius:6px;background:var(--btn-p-bg);color:var(--btn-p-tx);border:none;cursor:pointer;font-size:16px;font-weight:700;display:flex;align-items:center;justify-content:center;}
.dn-validate-btn:hover{opacity:.85;}
`;
  const style = document.createElement('style');
  style.id = 'tjp-day-notes-style';
  style.textContent = DN_CSS;
  document.head.appendChild(style);

  const DN_HTML = `
<div class="dn-overlay" id="dnOverlay">
  <div class="dn-box" id="dnBox">
    <div id="dnListView">
      <div class="dn-head"><span id="dnListTitle">Notes du jour</span></div>
      <div class="dn-list" id="dnList"></div>
      <div class="dn-add-row"><button type="button" class="dn-add-btn" id="dnAddBtn" title="Ajouter une note">+</button></div>
    </div>
    <div id="dnEditorView" style="display:none;flex-direction:column;flex:1;min-height:0;">
      <div class="dn-editor-head">
        <button type="button" class="dn-back-btn" id="dnBackBtn" title="Retour (annule les modifications)">←</button>
        <input type="text" id="dnEditorTitle" class="dn-editor-title" maxlength="60" placeholder="Titre de la note">
      </div>
      <div class="dn-editor-toolbar">
        <label>Taille :</label>
        <input type="number" id="dnFontSize" min="8" max="72" value="14">
        <label>Couleur :</label>
        <div id="dnColorSwatch" class="dn-color-swatch" title="Couleur du texte"></div>
      </div>
      <textarea id="dnTextarea" class="dn-textarea" placeholder="Analyse fonda du jour, émotions, événement spécial..."></textarea>
      <div class="dn-footer"><button type="button" class="dn-validate-btn" id="dnValidateBtn" title="Valider">✓</button></div>
    </div>
  </div>
</div>
<div class="confirm-modal" id="dnTitleModal">
  <div class="confirm-box">
    <h3>Nouvelle note</h3>
    <input type="text" id="dnTitleInput" maxlength="60" placeholder="Nom de la note" style="width:100%;margin-bottom:12px;box-sizing:border-box;">
    <div class="btn-row"><button type="button" class="btn btn-g" onclick="dnCancelTitlePrompt()">ANNULER</button><button type="button" class="btn btn-p" onclick="dnConfirmTitlePrompt()">CRÉER</button></div>
  </div>
</div>`;
  document.addEventListener('DOMContentLoaded', dnMountHtml);
  if (document.readyState !== 'loading') dnMountHtml();
  function dnMountHtml() {
    if (document.getElementById('dnOverlay')) return;
    document.body.insertAdjacentHTML('beforeend', DN_HTML);
    document.getElementById('dnAddBtn').addEventListener('click', dnOpenTitlePrompt);
    document.getElementById('dnBackBtn').addEventListener('click', dnCancelEditor);
    document.getElementById('dnValidateBtn').addEventListener('click', dnValidateEditor);
    document.getElementById('dnColorSwatch').addEventListener('click', dnOpenColorPicker);
    // Clic en dehors de la boîte : ferme seulement la LISTE (jamais l'éditeur,
    // qui ne se quitte que par ✓ ou ←, comme demandé).
    document.getElementById('dnOverlay').addEventListener('mousedown', e => {
      if (e.target.id === 'dnOverlay' && dnMode === 'list') dnCloseAll();
    });
    document.getElementById('dnTitleInput').addEventListener('keydown', e => {
      if (e.key === 'Enter') dnConfirmTitlePrompt();
    });
  }

  // ── Liste des notes d'un jour ────────────────────────────────────────
  window.dnOpenDayPanel = async function (date) {
    dnCurrentDate = date;
    dnMode = 'list';
    document.getElementById('dnEditorView').style.display = 'none';
    document.getElementById('dnListView').style.display = '';
    const d = new Date(date + 'T12:00:00');
    document.getElementById('dnListTitle').textContent =
      'Notes du ' + d.toLocaleDateString('fr-FR', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'});
    document.getElementById('dnOverlay').classList.add('open');
    dnRenderList();
    const [y, m] = date.split('-').map(Number);
    await dnEnsureMonthLoaded(y, m - 1);
    if (dnMode === 'list' && dnCurrentDate === date) dnRenderList();
  };
  function dnRenderList() {
    const list = document.getElementById('dnList');
    const notes = dnNotesFor(dnCurrentDate);
    if (!notes.length) {
      list.innerHTML = '<div class="dn-list-empty">Aucune note pour ce jour.</div>';
      return;
    }
    list.innerHTML = notes
      .map(
        n =>
          `<div class="dn-list-item" data-id="${n.id}"><span class="dn-item-ic">${DN_ICON}</span><span class="dn-item-title"></span></div>`
      )
      .join('');
    // Titre inséré en textContent (pas en innerHTML) pour ne jamais interpréter
    // le texte saisi par l'utilisateur comme du HTML.
    Array.from(list.querySelectorAll('.dn-list-item')).forEach(el => {
      const id = Number(el.dataset.id);
      const note = notes.find(n => n.id === id);
      el.querySelector('.dn-item-title').textContent = note.title;
      el.addEventListener('click', () => dnOpenEditor(note));
    });
  }
  function dnCloseAll() {
    document.getElementById('dnOverlay').classList.remove('open');
    dnCurrentDate = null;
  }

  // ── Création : demande du nom avant d'ouvrir l'éditeur ───────────────
  function dnOpenTitlePrompt() {
    document.getElementById('dnTitleInput').value = '';
    document.getElementById('dnTitleModal').classList.add('open');
    setTimeout(() => document.getElementById('dnTitleInput').focus(), 30);
  }
  window.dnCancelTitlePrompt = function () {
    document.getElementById('dnTitleModal').classList.remove('open');
  };
  window.dnConfirmTitlePrompt = function () {
    const title = document.getElementById('dnTitleInput').value.trim();
    if (!title) return;
    document.getElementById('dnTitleModal').classList.remove('open');
    dnPendingTitle = title;
    dnOpenEditor(null);
  };

  // ── Éditeur (nouvelle note ou note existante) ────────────────────────
  function dnOpenEditor(note) {
    dnMode = 'editor';
    dnEditingId = note ? note.id : null;
    const title = note ? note.title : dnPendingTitle || '';
    const content = note ? note.content : '';
    const fontSize = note ? note.font_size : 14;
    const color = note ? note.color : '#e2e8f0';
    dnSnapshot = {title, content, font_size: fontSize, color};
    document.getElementById('dnEditorTitle').value = title;
    const ta = document.getElementById('dnTextarea');
    ta.value = content;
    ta.style.fontSize = fontSize + 'px';
    ta.style.color = color;
    document.getElementById('dnFontSize').value = fontSize;
    document.getElementById('dnColorSwatch').style.background = color;
    document.getElementById('dnListView').style.display = 'none';
    document.getElementById('dnEditorView').style.display = 'flex';
    document.getElementById('dnFontSize').oninput = () => {
      ta.style.fontSize = (parseInt(document.getElementById('dnFontSize').value, 10) || 14) + 'px';
    };
    setTimeout(() => ta.focus(), 30);
  }
  function dnOpenColorPicker() {
    const cur = document.getElementById('dnColorSwatch').style.backgroundColor;
    const curHex = dnSnapshot ? (document.getElementById('dnTextarea').style.color || dnSnapshot.color) : '#e2e8f0';
    openCP('Couleur du texte', dnRgbOrNameToHex(curHex), hex => {
      document.getElementById('dnColorSwatch').style.background = hex;
      document.getElementById('dnTextarea').style.color = hex;
    });
  }
  // openCP() attend un hex ; le style calculé renvoie parfois du rgb(...) —
  // on retombe simplement sur la couleur déjà connue dans ce cas.
  function dnRgbOrNameToHex(v) {
    if (v && v.trim().startsWith('#')) return v.trim();
    return (dnSnapshot && dnSnapshot.color) || '#e2e8f0';
  }
  // Retour : annule tout, ne sauvegarde rien, revient à la liste.
  window.dnCancelEditor = function () {
    dnMode = 'list';
    dnEditingId = null;
    dnPendingTitle = null;
    dnSnapshot = null;
    document.getElementById('dnEditorView').style.display = 'none';
    document.getElementById('dnListView').style.display = '';
    dnRenderList();
  };
  // Validation : sauvegarde (création ou mise à jour) puis retour à la liste.
  window.dnValidateEditor = async function () {
    const title = document.getElementById('dnEditorTitle').value.trim() || 'Sans titre';
    const content = document.getElementById('dnTextarea').value;
    const fontSize = parseInt(document.getElementById('dnFontSize').value, 10) || 14;
    const color = document.getElementById('dnTextarea').style.color
      ? dnRgbToHex(document.getElementById('dnTextarea').style.color)
      : (dnSnapshot ? dnSnapshot.color : '#e2e8f0');
    const btn = document.getElementById('dnValidateBtn');
    btn.disabled = true;
    try {
      if (dnEditingId) {
        const {data, error} = await sb
          .from(DN_TABLE)
          .update({title, content, font_size: fontSize, color, updated_at: new Date().toISOString()})
          .eq('id', dnEditingId)
          .eq('user_id', currentUser.id)
          .select()
          .single();
        if (error) throw error;
        const arr = dnCache[dnKey(dnCurrentDate)] || [];
        const i = arr.findIndex(n => n.id === dnEditingId);
        if (i !== -1) arr[i] = data;
      } else {
        const {data, error} = await sb
          .from(DN_TABLE)
          .insert({
            user_id: currentUser.id,
            acc_id: dnAccId(),
            note_date: dnCurrentDate,
            title,
            content,
            font_size: fontSize,
            color
          })
          .select()
          .single();
        if (error) throw error;
        const k = dnKey(dnCurrentDate);
        dnCache[k] = dnCache[k] || [];
        dnCache[k].push(data);
      }
      dnPendingTitle = null;
      dnEditingId = null;
      dnSnapshot = null;
      dnMode = 'list';
      document.getElementById('dnEditorView').style.display = 'none';
      document.getElementById('dnListView').style.display = '';
      dnRenderList();
      dnDecorateAllButtons();
    } catch (e) {
      console.error('Notes du jour : erreur de sauvegarde', e);
      alert('Impossible de sauvegarder cette note (' + (e.message || 'erreur inconnue') + ').');
    } finally {
      btn.disabled = false;
    }
  };
  function dnRgbToHex(rgb) {
    if (rgb.startsWith('#')) return rgb;
    const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(rgb);
    if (!m) return '#e2e8f0';
    return '#' + m.slice(1, 4).map(n => (+n).toString(16).padStart(2, '0')).join('');
  }

  // ── Injection du bouton dans chaque case-jour (mode "jour" seulement) ──
  function dnIsDayMode() {
    return !!document.querySelector('#calCur .cal-grid');
  }
  function dnDecorateOneButton(cell, ds) {
    const b = cell.querySelector('.cal-note-btn');
    if (b) b.classList.toggle('has-notes', dnNotesFor(ds).length > 0);
  }
  function dnDecorateAllButtons() {
    ['calPrev', 'calCur', 'calNext'].forEach(id => {
      document.querySelectorAll('#' + id + ' .cal-day:not(.empty)').forEach(cell => {
        if (cell.dataset.date) dnDecorateOneButton(cell, cell.dataset.date);
      });
    });
  }
  function dnInjectButtonsForGrid(gridEl, year, month) {
    if (!gridEl) return;
    const dayCells = Array.from(gridEl.querySelectorAll('.cal-day:not(.empty)'));
    dayCells.forEach((cell, idx) => {
      const d = idx + 1;
      const ds = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cell.dataset.date = ds;
      if (!cell.querySelector('.cal-note-btn')) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'cal-note-btn';
        b.title = 'Notes du jour';
        b.innerHTML = DN_ICON;
        b.addEventListener('click', e => {
          e.stopPropagation();
          dnOpenDayPanel(ds);
        });
        cell.appendChild(b);
      }
      dnDecorateOneButton(cell, ds);
    });
  }
  function dnRenderDayButtons() {
    if (!dnIsDayMode()) return;
    const y = calD.getFullYear(),
      m = calD.getMonth();
    const prev = new Date(y, m - 1, 1),
      next = new Date(y, m + 1, 1);
    dnInjectButtonsForGrid(document.querySelector('#calPrev .cal-grid'), prev.getFullYear(), prev.getMonth());
    dnInjectButtonsForGrid(document.querySelector('#calCur .cal-grid'), y, m);
    dnInjectButtonsForGrid(document.querySelector('#calNext .cal-grid'), next.getFullYear(), next.getMonth());
    dnEnsureMonthLoaded(prev.getFullYear(), prev.getMonth());
    dnEnsureMonthLoaded(y, m);
    dnEnsureMonthLoaded(next.getFullYear(), next.getMonth());
  }
  if (typeof window.renderCalendar === 'function') {
    const _dnOrigRenderCalendar = window.renderCalendar;
    window.renderCalendar = function () {
      const r = _dnOrigRenderCalendar.apply(this, arguments);
      dnRenderDayButtons();
      return r;
    };
  }
})();
