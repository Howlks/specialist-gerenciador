// Shared by the example pages (/examples/<slug>/): the page language and the slim top bar.
// The language follows the site: ?lang=, then the choice saved by the site, then the browser (docs/specs/site/example-pages.md).
// Texts: the HTML is in Portuguese; an element with data-en gets that text in English, and data-en-<attribute>
// (aria-label, placeholder, alt, title, content) does the same for an attribute. Scripts listen to the "sa:lang" event.
(function () {
  var KEY = 'specialist-agent-v1'
  var BR = ['America/Sao_Paulo', 'America/Rio_Branco', 'America/Manaus', 'America/Cuiaba', 'America/Campo_Grande', 'America/Belem', 'America/Fortaleza', 'America/Recife', 'America/Maceio', 'America/Bahia', 'America/Araguaina', 'America/Santarem', 'America/Porto_Velho', 'America/Boa_Vista', 'America/Eirunepe', 'America/Noronha']
  var ATTRS = ['aria-label', 'placeholder', 'alt', 'title', 'content']
  var d = document.documentElement

  function norm(v) {
    v = String(v || '').trim().toLowerCase().slice(0, 2)
    return v === 'pt' || v === 'en' ? v : ''
  }
  function saved() {
    try {
      return norm((JSON.parse(localStorage.getItem(KEY) || '{}') || {}).lang)
    } catch (e) {
      return ''
    }
  }
  function detect() {
    var l = ''
    try {
      l = norm(new URLSearchParams(location.search).get('lang'))
    } catch (e) {}
    if (!l) l = saved()
    if (l) return l
    var ls = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || '']) || []
    for (var i = 0; i < ls.length; i++) if (norm(ls[i]) === 'pt') return 'pt'
    var tz = ''
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''
    } catch (e) {}
    return BR.indexOf(tz) >= 0 ? 'pt' : 'en'
  }

  var lang = detect()
  d.lang = lang === 'en' ? 'en' : 'pt-BR'
  d.setAttribute('data-lang', lang)
  if (lang === 'en') d.classList.add('sa-pending')

  var T = {
    pt: { made: 'Exemplo feito com IA', back: 'Voltar ao site', backShort: 'Voltar', how: 'Como foi feito', howTitle: 'Como este exemplo foi feito', pack: 'Ver o pack', related: 'Pack relacionado', langLabel: 'Idioma', bar: 'Sobre este exemplo', close: 'Fechar' },
    en: { made: 'Example made with AI', back: 'Back to the site', backShort: 'Back', how: 'How it was made', howTitle: 'How this example was made', pack: 'See the pack', related: 'Related pack', langLabel: 'Language', bar: 'About this example', close: 'Close' },
  }

  function apply() {
    var en = lang === 'en'
    var nodes = document.querySelectorAll('[data-en]')
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i]
      if (!el.hasAttribute('data-pt')) el.setAttribute('data-pt', el.textContent)
      el.textContent = en ? el.getAttribute('data-en') : el.getAttribute('data-pt')
    }
    for (var a = 0; a < ATTRS.length; a++) {
      var name = ATTRS[a]
      var list = document.querySelectorAll('[data-en-' + name + ']')
      for (var j = 0; j < list.length; j++) {
        var it = list[j]
        if (!it.hasAttribute('data-pt-' + name)) it.setAttribute('data-pt-' + name, it.getAttribute(name) || '')
        it.setAttribute(name, en ? it.getAttribute('data-en-' + name) : it.getAttribute('data-pt-' + name))
      }
    }
    var title = document.querySelector('title')
    if (title && title.hasAttribute('data-en')) document.title = title.textContent
  }

  function save(l) {
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || '{}') || {}
      s.lang = l
      localStorage.setItem(KEY, JSON.stringify(s))
    } catch (e) {}
  }

  function setLang(l) {
    if (l === lang) return
    lang = l
    d.lang = l === 'en' ? 'en' : 'pt-BR'
    d.setAttribute('data-lang', l)
    save(l)
    apply()
    renderBar()
    window.dispatchEvent(new CustomEvent('sa:lang', { detail: l }))
  }

  window.SAExample = {
    get lang() {
      return lang
    },
    setLang: setLang,
    /** Picks the text of the page language from {pt, en}. */
    t: function (o) {
      return (o && (o[lang] || o.pt)) || ''
    },
  }

  var CUBE =
    '<svg viewBox="5 10.9 54 54" aria-hidden="true"><polygon points="32,13 54,25.7 32,38.4 10,25.7" fill="#FFB25E" stroke="#FFB25E" stroke-width="2.4" stroke-linejoin="round"/><polygon points="10,25.7 32,38.4 32,62.8 10,50.1" fill="#F07B1F" stroke="#F07B1F" stroke-width="2.4" stroke-linejoin="round"/><polygon points="32,38.4 54,25.7 54,50.1 32,62.8" fill="#C7570F" stroke="#C7570F" stroke-width="2.4" stroke-linejoin="round"/><polygon points="10,31.9 32,44.6 32,48.8 10,36.1" fill="#FFF4E8"/><polygon points="32,44.6 54,31.9 54,36.1 32,48.8" fill="#F1D4BB"/><polygon points="10,39.3 32,52 32,56.2 10,43.5" fill="#FFF4E8"/><polygon points="32,52 54,39.3 54,43.5 32,56.2" fill="#F1D4BB"/></svg>'
  var ARROW = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  var INFO = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 7.2v3.6M8 5.1v.1" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>'

  function esc(s) {
    return String(s || '').replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]
    })
  }

  var open = false
  function renderBar() {
    var bar = document.getElementById('sa-bar')
    if (!bar) return
    var t = T[lang]
    var pack = bar.getAttribute('data-pack') || ''
    var packName = bar.getAttribute('data-pack-' + lang) || ''
    var made = bar.getAttribute('data-made-' + lang) || ''
    var related = bar.getAttribute('data-relation') === 'related'
    var href = '/packs?lang=' + lang + '#pack-' + encodeURIComponent(pack)
    bar.setAttribute('aria-label', t.bar)
    bar.innerHTML =
      '<div class="sa-bar-row">' +
      '<a class="sa-home" href="/?lang=' + lang + '" aria-label="Specialist Agent">' + CUBE + '</a>' +
      '<p class="sa-what"><span class="sa-made">' + esc(t.made) + '</span>' +
      (packName ? '<span class="sa-dot" aria-hidden="true">·</span><a class="sa-pack" href="' + href + '">' + (related ? '<span class="sa-rel">' + esc(t.related) + ': </span>' : '') + esc(packName) + '</a>' : '') +
      '</p>' +
      '<button type="button" class="sa-how" aria-expanded="' + open + '" aria-controls="sa-how-panel">' + INFO + '<span>' + esc(t.how) + '</span></button>' +
      '<div class="sa-lang" role="group" aria-label="' + esc(t.langLabel) + '">' +
      '<button type="button" data-l="pt" aria-pressed="' + (lang === 'pt') + '">PT</button>' +
      '<button type="button" data-l="en" aria-pressed="' + (lang === 'en') + '">EN</button>' +
      '</div>' +
      '<a class="sa-back" href="/?lang=' + lang + '">' + ARROW + '<span class="sa-long">' + esc(t.back) + '</span><span class="sa-short">' + esc(t.backShort) + '</span></a>' +
      '</div>' +
      '<div class="sa-panel" id="sa-how-panel" role="region" aria-label="' + esc(t.howTitle) + '"' + (open ? '' : ' hidden') + '>' +
      '<p class="sa-panel-title">' + esc(t.howTitle) + '</p>' +
      '<p class="sa-panel-text">' + esc(made) + '</p>' +
      (packName ? '<a class="sa-panel-link" href="' + href + '">' + esc(t.pack) + ': ' + esc(packName) + ' →</a>' : '') +
      '</div>'
    var how = bar.querySelector('.sa-how')
    how.addEventListener('click', function () {
      open = !open
      renderBar()
      bar.querySelector('.sa-how').focus()
    })
    var langs = bar.querySelectorAll('.sa-lang button')
    for (var i = 0; i < langs.length; i++) {
      langs[i].addEventListener('click', function (e) {
        setLang(e.currentTarget.getAttribute('data-l'))
        var b = document.querySelector('#sa-bar .sa-lang button[data-l="' + lang + '"]')
        if (b) b.focus()
      })
    }
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && open) {
      open = false
      renderBar()
      var b = document.querySelector('#sa-bar .sa-how')
      if (b) b.focus()
    }
  })
  document.addEventListener('click', function (e) {
    if (!open) return
    var bar = document.getElementById('sa-bar')
    if (bar && !bar.contains(e.target)) {
      open = false
      renderBar()
    }
  })

  function ready() {
    apply()
    renderBar()
    d.classList.remove('sa-pending')
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready)
  else ready()
})()
