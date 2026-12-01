// public\reader\shim.js
/* Adapter between the reader engine and the Lexi server (AI, progress sync, vocabulary sync, CSV export). */
(function () {
  var boot = JSON.parse(document.getElementById('boot').textContent);
  var leaving = false, pt = null, vt = null, lastDocs = null, lastVocab = null;
  function post(url, method, body) {
    return fetch(url, { method: method, credentials: 'same-origin', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  }
  function b64(blob) {
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(String(r.result).split(',')[1]); };
      r.onerror = rej;
      r.readAsDataURL(blob);
    });
  }
  var sample = {
    limits: function () { return Promise.resolve({ images: true }); },
    json: async function (prompt, opts) {
      opts = opts || {};
      var images = opts.images ? await Promise.all(opts.images.map(b64)) : [];
      var r = await fetch('/api/ai', {
        method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ prompt: prompt, images: images, tier: opts.modelTier === 'quick' ? 'quick' : 'default' })
      });
      if (r.status === 401) { location.href = '/login'; throw { code: 'not_granted' }; }
      if (r.status === 429) throw { code: 'rate_limited' };
      if (!r.ok) throw { code: 'error' };
      return (await r.json()).data;
    }
  };
  var downloads = {
    save: async function (o) {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['\ufeff' + o.data], { type: 'text/csv;charset=utf-8' }));
      a.download = o.filename; document.body.appendChild(a); a.click(); a.remove();
    }
  };
  // Word / phrase / sentence lookup: saved copy -> offline dictionary -> Google (server side). mode 'ai' = explain in context.
  window.LexiLookup = async function (kind, text, ctx, mode) {
    var r = await fetch('/api/lookup', {
      method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: text, ctx: ctx || '', mode: mode || 'auto' })
    });
    if (r.status === 401) { location.href = '/login'; throw { code: 'not_granted' }; }
    if (r.status === 429) throw { code: 'rate_limited' };
    if (!r.ok) throw { code: 'error' };
    return (await r.json()).result;
  };
  window.claude = { use: async function (n) { return n === 'sample' ? sample : n === 'downloads' ? downloads : null; } };

  function sendProg(v) {
    v = v || lastDocs; var d = v && v[boot.docId]; if (!d) return;
    post('/api/documents/' + boot.docId + '/progress', 'PUT', { page: d.page, frac: d.frac }).catch(function () {});
  }
  function sendVocab(v) {
    v = v || lastVocab; if (!v) return;
    post('/api/vocab/sync', 'POST', { items: v }).then(function (r) { if (!r.ok) throw 0; })
      .catch(function () { setTimeout(function () { sendVocab(v); }, 15000); });
  }
  window.LexiSync = {
    onSet: function (k, v) {
      var now = leaving || document.hidden;
      if (k === 'lx.docs') { lastDocs = v; clearTimeout(pt); if (now) sendProg(v); else pt = setTimeout(function () { pt = null; sendProg(v); }, 1500); }
      else if (k === 'lx.vocab') { lastVocab = v; clearTimeout(vt); if (now) sendVocab(v); else vt = setTimeout(function () { vt = null; sendVocab(v); }, 800); }
    }
  };
  addEventListener('pagehide', function () { leaving = true; });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) return;
    if (pt) { clearTimeout(pt); pt = null; sendProg(); }
    if (vt) { clearTimeout(vt); vt = null; sendVocab(); }
  });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(function () {});
})();
