// Captura a ESTRUTURA da tela atual do Emissor Nacional (campos, rótulos, botões, etapas),
// para programar o preenchimento automático. Senhas nunca são capturadas.
(function () {
  var txt = function (el) { return ((el && (el.innerText || el.textContent)) || '').replace(/\s+/g, ' ').trim().slice(0, 200); };
  var visivel = function (el) {
    var r = el.getBoundingClientRect(), s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
  };
  var esc = function (s) { return window.CSS && CSS.escape ? CSS.escape(s) : s; };
  function rotulo(el) {
    if (el.id) { var l = document.querySelector('label[for="' + esc(el.id) + '"]'); if (l) return txt(l); }
    var l2 = el.closest('label'); if (l2) return txt(l2);
    if (el.getAttribute('aria-label')) return el.getAttribute('aria-label');
    var lb = el.getAttribute('aria-labelledby');
    if (lb) return lb.split(' ').map(function (i) { return txt(document.getElementById(i)); }).join(' ');
    var p = el.parentElement;
    for (var i = 0; i < 4 && p; i++, p = p.parentElement) { var l3 = p.querySelector('label'); if (l3) return txt(l3); }
    return '';
  }
  function seletor(el) {
    if (el.id) return '#' + esc(el.id);
    var partes = [], e = el;
    while (e && e.nodeType === 1 && partes.length < 6) {
      var s = e.tagName.toLowerCase();
      if (e.id) { partes.unshift('#' + esc(e.id)); break; }
      var n = e.getAttribute('name'), f = e.getAttribute('formcontrolname');
      if (n) s += '[name="' + n + '"]';
      else if (f) s += '[formcontrolname="' + f + '"]';
      else if (e.parentElement) {
        var irmaos = Array.prototype.filter.call(e.parentElement.children, function (x) { return x.tagName === e.tagName; });
        if (irmaos.length > 1) s += ':nth-of-type(' + (irmaos.indexOf(e) + 1) + ')';
      }
      partes.unshift(s); e = e.parentElement;
    }
    return partes.join(' > ');
  }
  var sel = 'input,select,textarea,button,a,[role=combobox],[role=listbox],[role=option],[role=button],[role=tab],[role=radio],[role=checkbox],[contenteditable=true]';
  var campos = Array.prototype.slice.call(document.querySelectorAll(sel)).filter(visivel).slice(0, 500).map(function (el) {
    var tag = el.tagName.toLowerCase();
    var o = {
      tag: tag, tipo: el.type || el.getAttribute('role') || '', id: el.id || '',
      name: el.getAttribute('name') || '', formcontrolname: el.getAttribute('formcontrolname') || '',
      classe: (typeof el.className === 'string' ? el.className : '').slice(0, 150),
      rotulo: rotulo(el), placeholder: el.getAttribute('placeholder') || '',
      texto: (tag === 'button' || tag === 'a' || el.getAttribute('role')) ? txt(el) : '',
      href: tag === 'a' ? (el.getAttribute('href') || '') : '',
      seletor: seletor(el), obrigatorio: !!el.required || el.getAttribute('aria-required') === 'true',
      desabilitado: !!el.disabled, mascara: el.getAttribute('mask') || el.getAttribute('data-mask') || ''
    };
    if (el.type === 'password') o.valor = '(oculto)';
    else if ('value' in el && el.type !== 'hidden' && tag !== 'button') o.valor = String(el.value).slice(0, 200);
    if (tag === 'select') o.opcoes = Array.prototype.slice.call(el.options, 0, 120).map(function (x) { return [x.value, txt(x)]; });
    if (el.type === 'checkbox' || el.type === 'radio') o.marcado = el.checked;
    return o;
  });
  var titulos = Array.prototype.slice.call(document.querySelectorAll('h1,h2,h3,h4,h5,legend,.active,[aria-current],[aria-selected=true]'))
    .filter(visivel).map(txt).filter(Boolean).slice(0, 80);
  var raiz = document.querySelector('main') || document.querySelector('form') || document.body;
  var html = raiz.outerHTML
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<svg[\s\S]*?<\/svg>/gi, '<svg/>')
    .replace(/(<input[^>]*type="password"[^>]*value=")[^"]*/gi, '$1');
  if (html.length > 500000) html = html.slice(0, 500000) + '...(cortado)';
  return JSON.stringify({
    quando: new Date().toISOString(), url: location.href, tituloPagina: document.title, titulos: titulos,
    iframes: Array.prototype.map.call(document.querySelectorAll('iframe'), function (f) { return f.src; }),
    scripts: Array.prototype.map.call(document.scripts, function (s) { return s.src; }).filter(Boolean).slice(0, 40),
    largura: innerWidth, campos: campos, html: html
  });
})();
