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
    pt: {
      made: 'Exemplo feito com IA', back: 'Voltar ao site', backShort: 'Voltar', how: 'Como foi feito', howTitle: 'Como este exemplo foi feito', pack: 'Ver o pack', related: 'Pack relacionado', langLabel: 'Idioma', bar: 'Sobre este exemplo', close: 'Fechar',
      prompts: 'Os pedidos, em ordem', sent: 'Texto enviado, em inglês', sentNote: 'Só os caminhos de pasta foram encurtados.', translation: 'Tradução (não faz parte do prompt)', copy: 'Copiar', copied: 'Copiado', rules: 'Regras comuns aos quatro exemplos',
      tools: 'Skills e ferramentas', inPack: 'do pack', outPack: 'fora do pack', notUsed: 'Do pack, não usados', outside: 'Feito fora das skills', controls: 'Controles', image: 'Imagem', loading: 'Carregando a história…', failed: 'Não deu para carregar a história completa agora.', packLink: 'Ver o pack', where: 'Claude Code', ratio: 'proporção', native: 'tamanho original', top: 'Voltar ao topo',
    },
    en: {
      made: 'Example made with AI', back: 'Back to the site', backShort: 'Back', how: 'How it was made', howTitle: 'How this example was made', pack: 'See the pack', related: 'Related pack', langLabel: 'Language', bar: 'About this example', close: 'Close',
      prompts: 'The prompts, in order', sent: 'Text as sent, in English', sentNote: 'Only folder paths were shortened.', translation: 'Translation', copy: 'Copy', copied: 'Copied', rules: 'Rules shared by the four examples',
      tools: 'Skills and tools', inPack: 'in the pack', outPack: 'not in the pack', notUsed: 'In the pack, not used', outside: 'Done outside the skills', controls: 'Controls', image: 'Image', loading: 'Loading the story…', failed: "Couldn't load the full story right now.", packLink: 'See the pack', where: 'Claude Code', ratio: 'ratio', native: 'native size', top: 'Back to top',
    },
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
    labelTop()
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

  // ---------- "How it was made": a panel (a side sheet on a wide screen, a bottom sheet on a phone) with the story of the
  // example from /examples/making-of.json: the prompts in order, the skills and tools, and what was done outside them.
  // It opens from the bar's button or when the address ends with #how-it-was-made.
  var ANCHOR = 'how-it-was-made'
  var slug = (location.pathname.match(/\/examples\/([^/]+)\//) || [])[1] || ''
  var story = null
  var storyFailed = false
  var asked = null
  var dialog = null
  var returnTo = null

  function load() {
    if (!asked) {
      asked = fetch('/examples/making-of.json', { credentials: 'same-origin' })
        .then(function (r) {
          if (!r.ok) throw new Error(String(r.status))
          return r.json()
        })
        .then(function (j) {
          story = j
          return j
        })
        .catch(function () {
          storyFailed = true
          return null
        })
    }
    return asked
  }

  function pick(pair) {
    return pair ? (lang === 'en' ? pair[1] : pair[0]) || pair[0] : ''
  }
  function longDate(iso) {
    try {
      return new Date(iso + 'T12:00:00').toLocaleDateString(lang === 'en' ? 'en' : 'pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })
    } catch (e) {
      return iso
    }
  }
  var COPY = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="5.25" y="5.25" width="8" height="8" rx="1.75" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M10.75 3.25A1.5 1.5 0 0 0 9.25 2H4a2 2 0 0 0-2 2v5.25a1.5 1.5 0 0 0 1.25 1.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>'
  var CLOSE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>'

  function promptHtml(p, i, t) {
    var img = p.image
    var head =
      '<div class="sa-step-head"><span class="sa-num" aria-hidden="true">' + (i + 1) + '</span><span class="sa-who">' + esc(pick(p.who)) + '</span></div>'
    if (img) {
      var ratio = img.ratio.replace(':', ' / ')
      return (
        '<li class="sa-step sa-step-img">' + head +
        '<div class="sa-img-row"><img src="/examples/' + esc(slug) + '/img/' + esc(img.file) + '-720.webp" alt="" loading="lazy" decoding="async" style="aspect-ratio:' + ratio + '">' +
        '<p class="sa-img-meta"><span>' + esc(t.ratio) + ' ' + esc(img.ratio) + '</span><span>' + esc(t.native) + ' ' + esc(img.size) + '</span></p></div>' +
        '<blockquote class="sa-quote" lang="en">' + esc(p.text) + '</blockquote>' +
        (lang === 'pt' && p.translation ? '<p class="sa-tr"><span>' + esc(t.translation) + '</span>' + esc(p.translation) + '</p>' : '') +
        '<button type="button" class="sa-copy" data-copy="' + i + '">' + COPY + '<span>' + esc(t.copy) + '</span></button>' +
        '</li>'
      )
    }
    return (
      '<li class="sa-step">' + head +
      (p.summary ? '<p class="sa-summary">' + esc(pick(p.summary)) + '</p>' : '') +
      '<details class="sa-more"><summary>' + esc(t.sent) + '</summary>' +
      '<p class="sa-note">' + esc(t.sentNote) + '</p>' +
      '<pre class="sa-pre" lang="en" tabindex="0">' + esc(p.text) + '</pre>' +
      '<button type="button" class="sa-copy" data-copy="' + i + '">' + COPY + '<span>' + esc(t.copy) + '</span></button>' +
      '</details>' +
      '</li>'
    )
  }

  function storyHtml(x, t) {
    var made = (document.getElementById('sa-bar') || { getAttribute: function () { return '' } }).getAttribute('data-made-' + lang) || ''
    var href = '/packs?lang=' + lang + '#pack-' + encodeURIComponent(x.pack.id)
    var hasPage = x.prompts.some(function (p) {
      return !p.image
    })
    var h = ''
    h += '<p class="sa-meta"><span>' + esc(longDate(x.date)) + '</span><span>' + esc(t.where) + '</span><a href="' + href + '">' + esc(x.related ? t.related : 'Pack') + ': ' + esc(pick(x.pack.name)) + '</a></p>'
    if (made) h += '<p class="sa-lede">' + esc(made) + '</p>'
    h += '<p class="sa-intro">' + esc(pick(story.intro)) + '</p>'
    h += '<section class="sa-sec" aria-labelledby="sa-h-prompts"><h3 id="sa-h-prompts">' + esc(t.prompts) + '</h3><ol class="sa-steps">'
    for (var i = 0; i < x.prompts.length; i++) h += promptHtml(x.prompts[i], i, t)
    h += '</ol>'
    if (hasPage) h += '<details class="sa-more sa-rules"><summary>' + esc(t.rules) + '</summary><p>' + esc(pick(story.rules)) + '</p></details>'
    h += '</section>'
    h += '<section class="sa-sec" aria-labelledby="sa-h-tools"><h3 id="sa-h-tools">' + esc(t.tools) + '</h3><ul class="sa-tools">'
    for (var j = 0; j < x.tools.length; j++) {
      var tool = x.tools[j]
      h +=
        '<li><p class="sa-tool-name"><span>' + esc(pick(tool.name)) + '</span><span class="sa-tag' + (tool.inPack ? ' sa-tag-in' : '') + '">' + esc(tool.inPack ? t.inPack : t.outPack) + '</span></p>' +
        '<p class="sa-tool-did">' + esc(pick(tool.did)) + '</p></li>'
    }
    h += '</ul>'
    if (x.notUsed && x.notUsed.length) {
      h += '<p class="sa-unused"><span>' + esc(t.notUsed) + ':</span> ' + esc(x.notUsed.map(pick).join(' · ')) + '</p>'
    }
    h += '</section>'
    if (x.controls && x.controls.length) {
      h += '<section class="sa-sec" aria-labelledby="sa-h-controls"><h3 id="sa-h-controls">' + esc(t.controls) + '</h3><dl class="sa-keys">'
      for (var k = 0; k < x.controls.length; k++) h += '<div><dt>' + esc(pick(x.controls[k].keys)) + '</dt><dd>' + esc(pick(x.controls[k].does)) + '</dd></div>'
      h += '</dl></section>'
    }
    h += '<section class="sa-sec" aria-labelledby="sa-h-outside"><h3 id="sa-h-outside">' + esc(t.outside) + '</h3><ul class="sa-list">'
    for (var o = 0; o < x.outside.length; o++) h += '<li>' + esc(pick(x.outside[o])) + '</li>'
    h += '</ul></section>'
    h += '<p class="sa-foot">' + esc(pick(story.demo)) + '</p>'
    return h
  }

  function renderHow() {
    if (!dialog) return
    var t = T[lang]
    var body = dialog.querySelector('.sa-dlg-body')
    dialog.querySelector('.sa-dlg-title').textContent = t.howTitle
    dialog.querySelector('.sa-dlg-kicker').textContent = t.how
    dialog.querySelector('.sa-dlg-x').setAttribute('aria-label', t.close)
    var x = story && story.examples && story.examples[slug]
    if (x) body.innerHTML = storyHtml(x, t)
    else {
      var made = (document.getElementById('sa-bar') || { getAttribute: function () { return '' } }).getAttribute('data-made-' + lang) || ''
      body.innerHTML = (made ? '<p class="sa-lede">' + esc(made) + '</p>' : '') + '<p class="sa-intro" role="status">' + esc(storyFailed || story ? t.failed : t.loading) + '</p>'
    }
    body.setAttribute('aria-busy', String(!x && !storyFailed && !story))
  }

  function ensureDialog() {
    if (dialog) return dialog
    dialog = document.createElement('dialog')
    dialog.id = 'sa-how-panel'
    dialog.className = 'sa-dlg'
    dialog.setAttribute('aria-labelledby', 'sa-dlg-title')
    dialog.innerHTML =
      '<div class="sa-dlg-in">' +
      '<header class="sa-dlg-head"><div><p class="sa-dlg-kicker"></p><h2 class="sa-dlg-title" id="sa-dlg-title"></h2></div>' +
      '<button type="button" class="sa-dlg-x">' + CLOSE + '</button></header>' +
      '<div class="sa-dlg-body"></div>' +
      '</div>'
    document.body.appendChild(dialog)
    // Keys typed in the panel stay in the panel (a game on the page listens to the window).
    dialog.addEventListener('keydown', function (e) {
      e.stopPropagation()
    })
    dialog.addEventListener('cancel', function (e) {
      e.preventDefault()
      closeHow()
    })
    dialog.addEventListener('click', function (e) {
      if (e.target === dialog) closeHow()
      var x = e.target.closest && e.target.closest('.sa-dlg-x')
      if (x) closeHow()
      var c = e.target.closest && e.target.closest('.sa-copy')
      if (c) copyPrompt(c)
    })
    return dialog
  }

  function copyPrompt(btn) {
    var x = story && story.examples[slug]
    var p = x && x.prompts[Number(btn.getAttribute('data-copy'))]
    if (!p || !navigator.clipboard) return
    navigator.clipboard.writeText(p.text).then(function () {
      var span = btn.querySelector('span')
      span.textContent = T[lang].copied
      btn.classList.add('sa-done')
      setTimeout(function () {
        span.textContent = T[lang].copy
        btn.classList.remove('sa-done')
      }, 1600)
    }, function () {})
  }

  function setExpanded(v) {
    var b = document.querySelector('#sa-bar .sa-how')
    if (b) b.setAttribute('aria-expanded', String(v))
  }

  function openHow() {
    var dlg = ensureDialog()
    if (dlg.open) return
    returnTo = document.activeElement
    renderHow()
    dlg.classList.remove('sa-closing')
    if (typeof dlg.showModal === 'function') dlg.showModal()
    else dlg.setAttribute('open', '')
    d.classList.add('sa-lock')
    setExpanded(true)
    window.dispatchEvent(new CustomEvent('sa:panel', { detail: { open: true } }))
    var body = dlg.querySelector('.sa-dlg-body')
    body.scrollTop = 0
    dlg.querySelector('.sa-dlg-x').focus()
    load().then(function () {
      if (dlg.open) renderHow()
    })
  }

  function closeHow() {
    if (!dialog || !dialog.open) return
    var dlg = dialog
    var done = function () {
      dlg.classList.remove('sa-closing')
      if (typeof dlg.close === 'function') dlg.close()
      else dlg.removeAttribute('open')
      d.classList.remove('sa-lock')
      setExpanded(false)
      if (location.hash === '#' + ANCHOR) history.replaceState(null, '', location.pathname + location.search)
      var b = returnTo && document.contains(returnTo) ? returnTo : document.querySelector('#sa-bar .sa-how')
      if (b && b.focus) b.focus()
      window.dispatchEvent(new CustomEvent('sa:panel', { detail: { open: false } }))
    }
    var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (still) return done()
    dlg.classList.add('sa-closing')
    setTimeout(done, 180)
  }

  function renderBar() {
    var bar = document.getElementById('sa-bar')
    if (!bar) return
    var t = T[lang]
    var pack = bar.getAttribute('data-pack') || ''
    var packName = bar.getAttribute('data-pack-' + lang) || ''
    var related = bar.getAttribute('data-relation') === 'related'
    var href = '/packs?lang=' + lang + '#pack-' + encodeURIComponent(pack)
    var open = !!(dialog && dialog.open)
    bar.setAttribute('aria-label', t.bar)
    bar.innerHTML =
      '<div class="sa-bar-row">' +
      '<a class="sa-home" href="/?lang=' + lang + '" aria-label="Specialist Agent">' + CUBE + '</a>' +
      '<p class="sa-what"><span class="sa-made">' + esc(t.made) + '</span>' +
      (packName ? '<span class="sa-dot" aria-hidden="true">·</span><a class="sa-pack" href="' + href + '">' + (related ? '<span class="sa-rel">' + esc(t.related) + ': </span>' : '') + esc(packName) + '</a>' : '') +
      '</p>' +
      '<button type="button" class="sa-how" aria-haspopup="dialog" aria-expanded="' + open + '" aria-controls="sa-how-panel">' + INFO + '<span>' + esc(t.how) + '</span></button>' +
      '<div class="sa-lang" role="group" aria-label="' + esc(t.langLabel) + '">' +
      '<button type="button" data-l="pt" aria-pressed="' + (lang === 'pt') + '">PT</button>' +
      '<button type="button" data-l="en" aria-pressed="' + (lang === 'en') + '">EN</button>' +
      '</div>' +
      '<a class="sa-back" href="/?lang=' + lang + '">' + ARROW + '<span class="sa-long">' + esc(t.back) + '</span><span class="sa-short">' + esc(t.backShort) + '</span></a>' +
      '</div>'
    var how = bar.querySelector('.sa-how')
    how.addEventListener('click', openHow)
    // Fetch the story ahead when the person shows interest, so the panel opens complete.
    how.addEventListener('pointerenter', load)
    how.addEventListener('focus', load)
    var langs = bar.querySelectorAll('.sa-lang button')
    for (var i = 0; i < langs.length; i++) {
      langs[i].addEventListener('click', function (e) {
        setLang(e.currentTarget.getAttribute('data-l'))
        var b = document.querySelector('#sa-bar .sa-lang button[data-l="' + lang + '"]')
        if (b) b.focus()
      })
    }
    if (open) renderHow()
  }

  // ---------- Back to top (docs/specs/site/back-to-top.md R8): the site's rules, on the example pages. It shows after
  // one screen of scroll, only while scrolling up or at the end of the page (the examples fill the width, so there is no
  // margin to rest in), scrolls to the top (instantly with reduced motion) and moves the focus to the page heading.
  // Never in the ?autoplay=1 recording.
  var UP = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 12.75v-9.5M3.75 7.5 8 3.25l4.25 4.25" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  var topBtn = null
  var topShown = false
  var lastY = 0
  var goingUp = false

  function setTopShown(v) {
    if (!topBtn || v === topShown) return
    topShown = v
    if (v) {
      topBtn.setAttribute('data-shown', '')
      topBtn.removeAttribute('aria-hidden')
      topBtn.removeAttribute('tabindex')
    } else {
      topBtn.removeAttribute('data-shown')
      topBtn.setAttribute('aria-hidden', 'true')
      topBtn.setAttribute('tabindex', '-1')
    }
  }
  function checkTop() {
    var y = window.scrollY || window.pageYOffset || 0
    if (Math.abs(y - lastY) > 4) {
      goingUp = y < lastY
      lastY = y
    }
    var end = y + window.innerHeight >= d.scrollHeight - 2
    setTopShown(y > window.innerHeight && (goingUp || end))
  }
  // The page heading or, when it is hidden (the game's start screen) or missing, the main area.
  function focusTop() {
    var main = document.querySelector('main')
    var h1 = main && main.querySelector('h1')
    var list = h1 ? [h1, main] : [main]
    for (var i = 0; i < list.length; i++) {
      var target = list[i]
      if (!target) continue
      if (!target.hasAttribute('tabindex')) {
        target.setAttribute('tabindex', '-1')
        target.classList.add('sa-landing')
      }
      target.focus({ preventScroll: true })
      if (document.activeElement === target) return
    }
  }
  function labelTop() {
    if (!topBtn) return
    topBtn.setAttribute('aria-label', T[lang].top)
    topBtn.setAttribute('title', T[lang].top)
  }
  function setupTop() {
    if (/[?&]autoplay=1(&|$)/.test(location.search) || topBtn) return
    topBtn = document.createElement('button')
    topBtn.type = 'button'
    topBtn.className = 'sa-top'
    topBtn.setAttribute('aria-hidden', 'true')
    topBtn.setAttribute('tabindex', '-1')
    topBtn.innerHTML = UP
    labelTop()
    topBtn.addEventListener('click', function () {
      var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      try {
        window.scrollTo({ top: 0, behavior: still ? 'instant' : 'smooth' })
      } catch (e) {
        window.scrollTo(0, 0)
      }
      focusTop()
    })
    document.body.appendChild(topBtn)
    lastY = window.scrollY || 0
    window.addEventListener('scroll', checkTop, { passive: true })
    window.addEventListener('resize', checkTop)
    checkTop()
  }

  function fromHash() {
    if (location.hash === '#' + ANCHOR) openHow()
  }
  window.addEventListener('hashchange', fromHash)

  function ready() {
    apply()
    renderBar()
    setupTop()
    d.classList.remove('sa-pending')
    fromHash()
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready)
  else ready()
})()
