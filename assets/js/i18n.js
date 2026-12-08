// Motor de internacionalización.
// Uso: I18n.init(), I18n.t('clave'), I18n.applyDOM() y I18n.setLang('en').

const I18n = (() => {
  let _strings = {};
  let _lang    = 'es';

  const SUPPORTED   = ['es', 'en', 'zh'];
  const STORAGE_KEY = 'rutasMallorca_lang';
  const TRANSLATIONS_BASE = 'assets/json/i18n/';

  async function _loadStrings(lang) {
    const resp = await fetch(`${TRANSLATIONS_BASE}${lang}.json`);
    if (!resp.ok) throw new Error(`i18n: no se pudo cargar ${lang}.json`);
    return resp.json();
  }

  function t(key, vars = {}) {
    const parts = key.split('.');
    let val = _strings;
    for (const p of parts) {
      if (val == null) break;
      val = val[p];
    }
    if (typeof val !== 'string') {
      console.warn(`i18n: clave no encontrada → "${key}"`);
      return key;
    }
    // Sustitución simple de variables: t('x', {nombre:'Pep'}) con "Hola {{nombre}}"
    return val.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? `{{${k}}}`);
  }

  // data-i18n="clave" aplica texto; data-i18n-attr="attr:clave" aplica atributos.
  function applyDOM() {
    document.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.dataset.i18n;
      el.textContent = t(key);
    });

    document.querySelectorAll('[data-i18n-html]').forEach(el => {
      el.innerHTML = t(el.dataset.i18nHtml);
    });

    document.querySelectorAll('[data-i18n-attr]').forEach(el => {
      el.dataset.i18nAttr.split(',').forEach(pair => {
        const [attr, key] = pair.trim().split(':');
        if (attr && key) el.setAttribute(attr, t(key));
      });
    });

    document.documentElement.lang = _lang;
    document.documentElement.dir  = _strings.dir || 'ltr';

    _updateLangSwitcher();

    document.dispatchEvent(new CustomEvent('i18nChanged', { detail: { lang: _lang } }));
  }

  function _updateLangSwitcher() {
    document.querySelectorAll('.lang-option').forEach(btn => {
      const isActive = btn.dataset.lang === _lang;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });
  }

  async function init(langOverride) {
    // Prioridad: argumento > localStorage > preferencia del navegador > 'es'
    let lang = langOverride
      || localStorage.getItem(STORAGE_KEY)
      || navigator.language?.slice(0, 2)
      || 'es';

    if (!SUPPORTED.includes(lang)) lang = 'es';
    _lang = lang;
    _strings = await _loadStrings(_lang);
    applyDOM();
  }

  async function setLang(lang) {
    if (!SUPPORTED.includes(lang)) return;
    if (lang === _lang) return;
    _lang    = lang;
    _strings = await _loadStrings(_lang);
    localStorage.setItem(STORAGE_KEY, _lang);
    applyDOM();
  }

  function getLang()     { return _lang; }
  function getSupported(){ return SUPPORTED; }

  return { init, setLang, getLang, getSupported, t, applyDOM };
})();

window.I18n = I18n;

document.addEventListener('DOMContentLoaded', () => {
  _inyectarSelectorIdioma();
  I18n.init();
});

function _inyectarSelectorIdioma() {
  const header = document.querySelector('#header .container');
  if (!header) return;
  if (document.getElementById('lang-switcher')) return;

  const switcher = document.createElement('div');
  switcher.id = 'lang-switcher';
  switcher.setAttribute('role', 'group');
  switcher.setAttribute('aria-label', 'Idioma / Language');
  switcher.innerHTML = `
    <button class="lang-option" data-lang="es" aria-pressed="true"  title="Español">ES</button>
    <button class="lang-option" data-lang="en" aria-pressed="false" title="English">EN</button>
    <button class="lang-option" data-lang="zh" aria-pressed="false" title="中文">ZH</button>
  `;

  const btnLogin = document.getElementById('btn-google-login');
  if (btnLogin) {
    header.insertBefore(switcher, btnLogin);
  } else {
    header.appendChild(switcher);
  }

  switcher.addEventListener('click', async e => {
    const btn = e.target.closest('.lang-option');
    if (btn) await I18n.setLang(btn.dataset.lang);
  });
}