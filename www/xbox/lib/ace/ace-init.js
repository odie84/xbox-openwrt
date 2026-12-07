(function(){
  if (document.getElementById("xbox-ace-rainbow")) return;
  const st = document.createElement("style");
  st.id = "xbox-ace-rainbow";
  st.textContent = `
.ace_editor .ace_indent-guide {
  display: inline-block !important;
  height: 100% !important;
  background: none !important;
  border-right: 1px solid rgba(100, 116, 139, 0.22) !important;
}
.ace_editor .ace_line > .ace_indent-guide:nth-child(6n+1) { background-color: rgba(244, 63, 94, 0.10) !important; }
.ace_editor .ace_line > .ace_indent-guide:nth-child(6n+2) { background-color: rgba(234, 179, 8, 0.10) !important; }
.ace_editor .ace_line > .ace_indent-guide:nth-child(6n+3) { background-color: rgba(16, 185, 129, 0.10) !important; }
.ace_editor .ace_line > .ace_indent-guide:nth-child(6n+4) { background-color: rgba(56, 189, 248, 0.10) !important; }
.ace_editor .ace_line > .ace_indent-guide:nth-child(6n+5) { background-color: rgba(168, 85, 247, 0.10) !important; }
.ace_editor .ace_line > .ace_indent-guide:nth-child(6n+6) { background-color: rgba(249, 115, 22, 0.10) !important; }
  `;
  document.head.appendChild(st);
})();
window.addEventListener('load', function() {
  if (typeof ace === 'undefined') return;
  const Range = ace.require('ace/range').Range;
  const setupFolding = (ed) => {
    const s = ed.session;
    s.setFoldStyle('markbegin');
    s.getFoldWidget = function(row) {
      const line = this.getLine(row), trim = line.trim();
      if (!trim || trim.startsWith('#')) return '';
      if (trim.endsWith('{') || trim.endsWith('[')) return 'start';
      if (row + 1 < this.getLength()) {
        const cur = line.search(/\S/), nxt = this.getLine(row + 1);
        if (nxt.trim() && !nxt.trim().startsWith('#') && cur >= 0 && nxt.search(/\S/) > cur) return 'start';
      }
      return '';
    };
    s.getFoldWidgetRange = function(row) {
      const line = this.getLine(row), trim = line.trim(), max = this.getLength() - 1;
      if (trim.endsWith('{') || trim.endsWith('[')) {
        const open = trim.slice(-1), close = open === '{' ? '}' : ']', col = line.lastIndexOf(open) + 1;
        let depth = 0;
        for (let r = row; r <= max; r++) {
          const l = this.getLine(r);
          for (let c = (r === row ? col - 1 : 0); c < l.length; c++) {
            if (l.charAt(c) === open) depth++;
            else if (l.charAt(c) === close && --depth === 0) return new Range(row, col, r, c);
          }
        }
      }
      const cur = line.search(/\S/);
      if (cur >= 0 && row < max) {
        let end = row;
        for (let r = row + 1; r <= max; r++) {
          const l = this.getLine(r);
          if (!l.trim()) continue;
          if (l.search(/\S/) <= cur) break;
          end = r;
        }
        if (end > row) return new Range(row, line.length, end, this.getLine(end).length);
      }
      return null;
    };
    ed.renderer.updateFull(true);
  };

  const aceOpts = {
    useWorker: false,
    showPrintMargin: false,
    tabSize: 2,
    fontSize: '12px',
    fontFamily: "monospace",
    showFoldWidgets: true,
    displayIndentGuides: true,
    fadeFoldWidgets: false
  };

  const bindAce = (rawId, boxId, winKey, allowEdit) => {
    const raw = document.getElementById(rawId), box = document.getElementById(boxId);
    if (!raw || !box) return null;
    const ed = ace.edit(boxId);
    window[winKey] = ed;
    const syncTheme = () => {
      const t = document.documentElement.getAttribute('data-bs-theme') || 'light';
      ed.setTheme(t === 'dark' ? 'ace/theme/nord_dark' : '');
    };
    syncTheme();
    new MutationObserver(syncTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-bs-theme'] });
    ed.setOptions(aceOpts);
    setupFolding(ed);
    let lock = false, prevVal = null, prevMode = '', prevRo = null;
    if (allowEdit) {
      ed.session.on('change', () => {
        if (!lock) {
          prevVal = ed.getValue();
          raw.value = prevVal;
          raw.dispatchEvent(new Event('input'));
        }
      });
    } else {
      ed.setReadOnly(true);
    }
    setInterval(() => {
      if (allowEdit && raw.readOnly !== prevRo) {
        prevRo = raw.readOnly;
        ed.setReadOnly(prevRo);
      }
      if (raw.value !== prevVal) {
        prevVal = raw.value;
        lock = true;
        const pos = ed.getCursorPosition();
        ed.setValue(prevVal, -1);
        if (allowEdit) ed.moveCursorToPosition(pos);
        lock = false;
      }
      const m = raw.value.trim().startsWith('{') ? 'ace/mode/json' : 'ace/mode/yaml';
      if (m !== prevMode) {
        prevMode = m;
        ed.session.setMode(m);
      }
    }, 200);
    return ed;
  };

  const edCfg = bindAce('raw-editor-config', 'ace-editor-config', 'aceConfigEd', true);
  const edCnv = bindAce('raw-converter-output', 'ace-converter-output', 'aceConvEd', false);
  window.formatAceConfig = () => { try { if (edCfg && edCfg.getValue().trim().startsWith('{')) edCfg.setValue(JSON.stringify(JSON.parse(edCfg.getValue()), null, 2), -1); } catch (e) {} };
  window.formatAceTarget = (t) => { try { const i = t === 'conv' ? edCnv : edCfg; if (i && i.getValue().trim().startsWith('{')) i.setValue(JSON.stringify(JSON.parse(i.getValue()), null, 2), -1); } catch (e) {} };
});
