/* Space Chat — app (celular y computadora). Sin librerías: todo en este archivo.
 * v2: abre al instante con lo guardado en el aparato, actualiza por detrás, mensajes al momento
 * y se refresca sola cuando llega algo nuevo. */
(function () {
  'use strict';
  var CFG = window.SPACE_CONFIG || {};
  var DEMO = !CFG.API_URL;
  var LENTO = /[?&]lento=1/.test(location.search); // para probar en demo cómo se siente con internet lento
  var app = document.getElementById('app');
  var ETAPAS = ['Nuevo', 'Contactado', 'Interesado', 'Llamada pendiente', 'Cita', 'Apartado', 'Vendido', 'BAJA'];
  var E = {
    eq: { lista: [], cargado: false },
    medios: {},
    sesion: null, chats: [], contactos: [], convs: {}, filtroChat: 'Todos', filtroEtapa: '', buscaChat: '', buscaContacto: '',
    lote: 20, previa: null, semaforo: null, telSel: '', vista: '', cargandoConv: false, listos: {}, mostrarContactos: 80,
    marco: { propuestas: {}, cargado: 0 } // sugerencias pendientes de Marco, por teléfono
  };

  // ------------------------------------------------------------------ utilidades
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(id) { return document.getElementById(id); }
  function toast(t, tipo) {
    var el = $('toast'); el.textContent = t; el.className = 'ver' + (tipo ? ' ' + tipo : '');
    clearTimeout(toast._t); toast._t = setTimeout(function () { el.className = ''; }, Math.max(3200, String(t).length * 55));
  }
  function esCompu() { return window.matchMedia('(min-width: 900px)').matches; }
  function nombreDe(c) { return ((c.titulo ? c.titulo + ' ' : '') + (c.nombre || '') + ' ' + (c.apellido || '')).trim() || telBonito(c.telefono); }
  function iniciales(c) { var n = ((c.nombre || '') + ' ' + (c.apellido || '')).trim().split(/\s+/); return ((n[0] || '?')[0] + ((n[1] || '')[0] || '')).toUpperCase(); }
  var COLORES = ['#2E7D64', '#3B6EA5', '#7A5BA6', '#A65B5B', '#4E8BA6', '#8A7A3B', '#4F7F3F'];
  function color(c) { var s = String(c.telefono || ''), h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 997; return COLORES[h % COLORES.length]; }
  function avatar(c, clase) { return '<div class="avatar' + (clase ? ' ' + clase : '') + '" style="background:' + color(c) + '">' + esc(iniciales(c)) + '</div>'; }
  function hora(iso) { return new Date(iso).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' }); }
  function horaCorta(iso) {
    if (!iso) return '';
    var d = new Date(iso), hoy = new Date();
    if (d.toDateString() === hoy.toDateString()) return hora(iso);
    var ayer = new Date(); ayer.setDate(hoy.getDate() - 1);
    if (d.toDateString() === ayer.toDateString()) return 'Ayer';
    if (hoy - d < 6 * 864e5) return d.toLocaleDateString('es-MX', { weekday: 'short' });
    return d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
  }
  function dia(iso) {
    var d = new Date(iso), hoy = new Date(), ayer = new Date(); ayer.setDate(hoy.getDate() - 1);
    if (d.toDateString() === hoy.toDateString()) return 'Hoy';
    if (d.toDateString() === ayer.toDateString()) return 'Ayer';
    return d.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
  }
  function restante(iso) {
    var ms = new Date(iso) - new Date();
    if (!(ms > 0)) return null;
    var h = Math.floor(ms / 3600e3), m = Math.floor((ms % 3600e3) / 60e3);
    return h ? h + ' h ' + m + ' min' : m + ' min';
  }
  function telBonito(t) {
    var d = String(t || '').replace(/\D/g, '');
    if (d.length === 12 && d.indexOf('52') === 0) return '+52 ' + d.slice(2, 4) + ' ' + d.slice(4, 8) + ' ' + d.slice(8);
    return d ? '+' + d : '';
  }
  // Meta manda los estados en inglés; aquí se traducen.
  function estadoPlantilla(x) { return { APPROVED: 'Aprobada', PENDING: 'En revisión', PENDIENTE: 'En revisión', REJECTED: 'Rechazada', PAUSED: 'Pausada', DISABLED: 'Desactivada', FLAGGED: 'Marcada por Meta', IN_APPEAL: 'En apelación' }[String(x || '').toUpperCase()] || x || '—'; }
  function calidadNumero(x) { return { GREEN: 'Buena', YELLOW: 'Media', RED: 'Baja', UNKNOWN: 'Sin datos todavía', FLAGGED: 'Marcado por Meta', DOWNGRADE: 'Bajó de nivel' }[String(x || '').toUpperCase()] || x || '—'; }
  function sinAcentos(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function firma(x) { try { return JSON.stringify(x); } catch (e) { return String(Math.random()); } }
  var ICON = {
    estrella: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>',
    marco: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="8" width="16" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9.5 16h5"/></svg>',
    ubicame: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M20.3 3.7a1 1 0 00-1.1-.2L3.6 10.1a1 1 0 00.1 1.9l6.6 1.7 1.7 6.6a1 1 0 001.9.1l6.6-15.6a1 1 0 00-.2-1.1z"/></svg>',
    play: '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8 5.5v13a1 1 0 001.5.86l11-6.5a1 1 0 000-1.72l-11-6.5A1 1 0 008 5.5z"/></svg>',
    basura: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
    mas: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    camara: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5A2.5 2.5 0 015.5 6h1.8l1.5-2h6.4l1.5 2h1.8A2.5 2.5 0 0121 8.5v9a2.5 2.5 0 01-2.5 2.5h-13A2.5 2.5 0 013 17.5z"/><circle cx="12" cy="13" r="3.6"/></svg>',
    micro: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11.5" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0013 0M12 18v3"/></svg>',
    fotos: '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="8.5" cy="10" r="1.6"/><path d="M21 15.5l-5-5L7 19"/></svg>',
    camara2: '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5A2.5 2.5 0 015.5 6h1.8l1.5-2h6.4l1.5 2h1.8A2.5 2.5 0 0121 8.5v9a2.5 2.5 0 01-2.5 2.5h-13A2.5 2.5 0 013 17.5z"/><circle cx="12" cy="13" r="3.6"/></svg>',
    ubicacion: '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0114 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
    contacto: '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="10" r="3"/><path d="M6.6 18.4a6.5 6.5 0 0110.8 0"/></svg>',
    documento: '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
    chat: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg>',
    personas: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6"/><path d="M17 4a4 4 0 010 8M22 21c0-3-2-5-4-6"/></svg>',
    enviar: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4z"/></svg>',
    semaforo: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="7" y="2" width="10" height="20" rx="3"/><circle cx="12" cy="7" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="17" r="1.5"/></svg>',
    atras: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    reloj: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    campana: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 8a6 6 0 0112 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10 21a2 2 0 004 0"/></svg>',
    info: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
    palomita: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>',
    alto: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 7v6M12 16.5v.5"/></svg>',
    mandar: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3.4 20.4l17.45-7.48a1 1 0 000-1.84L3.4 3.6a1 1 0 00-1.39.91L2 9.12c0 .5.37.93.87.99L17 12 2.87 13.88c-.5.07-.87.5-.87 1l.01 4.61c0 .71.73 1.2 1.39.91z"/></svg>',
    logo: '<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#0B6B4F" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/><path d="M8 10h8"/><path d="M8 13h5"/></svg>',
    salir: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11"/></svg>'
  };
  // Palomitas tipo WhatsApp (SVG para que se vean igual en todos los teléfonos).
  var CHECK1 = '<svg class="check" width="16" height="11" viewBox="0 0 16 11" aria-hidden="true"><path d="M1 6l3 3 6-7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var CHECK2 = '<svg class="check" width="18" height="11" viewBox="0 0 18 11" aria-hidden="true"><path d="M1 6l3 3 6-7M7.5 8.5l.5.5 6-7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  // ------------------------------------------------------------------ memoria en el aparato (para abrir al instante)
  var CLAVE_CACHE = 'sc_cache_v2';
  function cargarCache() {
    try {
      var c = JSON.parse(localStorage.getItem(CLAVE_CACHE) || 'null');
      if (c && c.correo === (E.sesion && E.sesion.correo)) { E.chats = c.chats || []; E.contactos = c.contactos || []; E.convs = c.convs || {}; }
    } catch (e) {}
  }
  function guardarCache() {
    clearTimeout(guardarCache._t);
    guardarCache._t = setTimeout(function () {
      try {
        var tels = Object.keys(E.convs).sort(function (a, b) { return (E.convs[b]._t || 0) - (E.convs[a]._t || 0); }).slice(0, 40), convs = {};
        tels.forEach(function (t) { convs[t] = E.convs[t]; });
        localStorage.setItem(CLAVE_CACHE, JSON.stringify({ correo: E.sesion && E.sesion.correo, chats: E.chats, contactos: E.contactos, convs: convs }, function (k, v) { if (k === 'local' || k === '_reenviar') return undefined;
          // Lo de arriba: solo lo más reciente (el resto llega del cerebro en segundos). Antes se guardaban ~2.7 MB cada vez.
          if (this && this.chats !== undefined && this.convs !== undefined) {
            if (k === 'chats' && v && v.length > 300) return v.slice(0, 300);
            if (k === 'contactos' && v && v.length > 400) return v.slice(0, 400);
            return v;
          }
          // De cada contacto no se guardan las partes largas que la lista no usa (llegan completas al abrir).
          if (k === 'notas' || k === 'link' || k === 'creado' || k === 'fuenteCorreo' || k === 'instagram' || k === 'whatsapp' || (k === 'correo' && this && this.telefono !== undefined)) return undefined;
          return v; }));
      } catch (e) {}
    }, 2500);
  }

  // ------------------------------------------------------------------ conexión con el cerebro
  // ---------- "Igual que antes" (11 dic): en cada consulta de información la app manda la huella de lo último que recibió.
  // Si en el cerebro nada cambió, contesta { __igual: true } (unos bytes) y aquí se usa lo que ya teníamos.
  // Así ya no se vuelven a bajar los 810 KB de chats cada 12 s ni 1.7 MB de contactos cada vez.
  var LECTURA_FIRMA = { resumen: 1, listarChats: 1, conversacion: 1, sincronizar: 1, listarContactos: 1, vistaPreviaLote: 1, semaforo: 1,
    marcoEstado: 1, correoEstado: 1, propuestasMarco: 1, plantillasAprobadas: 1, verListaLote: 1, listarCapturas: 1, equipoLista: 1 };
  var RESPUESTAS = {};
  // El Semáforo se guarda en el aparato para enseñarlo al instante la próxima vez (se actualiza solo).
  try { var semGuardado = JSON.parse(localStorage.getItem('sc_resp_semaforo') || 'null'); if (semGuardado && !E.semaforo) E.semaforo = semGuardado; } catch (e) {}
  // Copia ligera (dos niveles) para que lo que la app modifique no ensucie lo guardado.
  function copiaLigera(x) {
    if (Array.isArray(x)) return x.slice();
    if (!x || typeof x !== 'object') return x;
    var o = {};
    Object.keys(x).forEach(function (k) {
      var v = x[k];
      if (Array.isArray(v)) o[k] = v.slice();
      else if (v && typeof v === 'object') { var w = {}; Object.keys(v).forEach(function (j) { w[j] = Array.isArray(v[j]) ? v[j].slice() : v[j]; }); o[k] = w; }
      else o[k] = v;
    });
    return o;
  }
  function marcarIgual(x) { if (x && typeof x === 'object') { try { Object.defineProperty(x, '__igual', { value: true }); } catch (e) {} } return x; }
  // Cosas que casi no cambian: se reutilizan unos minutos sin volver a preguntar (al instante).
  var VIGENCIA = { listarCapturas: 300000, plantillasAprobadas: 120000, correoEstado: 60000 };
  // Consultas que llegan en montón (una por doctor): máximo 3 a la vez para no atorar a las demás.
  var EN_FILA = { listarCapturas: 3 }, filas = {};
  function enFila(fn, hacer) {
    var max = EN_FILA[fn]; if (!max) return hacer();
    var f = filas[fn] || (filas[fn] = { activos: 0, cola: [] });
    return new Promise(function (ok, mal) {
      function correr() { f.activos++; hacer().then(ok, mal).then(function () { f.activos--; var sig = f.cola.shift(); if (sig) sig(); }); }
      if (f.activos < max) correr(); else f.cola.push(correr);
    });
  }
  function api(fn) {
    var args = Array.prototype.slice.call(arguments, 1);
    if (DEMO || !LECTURA_FIRMA[fn]) return apiBase.apply(null, arguments);
    var clave = fn + '|' + JSON.stringify(args), prev = RESPUESTAS[clave];
    if (prev && VIGENCIA[fn] && Date.now() - prev.t < VIGENCIA[fn]) return Promise.resolve(copiaLigera(prev.d));
    return enFila(fn, function () { return apiBase.apply(null, [fn].concat(args, [{ __firma: prev ? prev.f : '' }])); }).then(function (r) {
      if (r && r.__igual) {
        if (prev) {
          prev.t = Date.now(); var c = copiaLigera(prev.d);
          if (r.__extra && c && typeof c === 'object') Object.keys(r.__extra).forEach(function (k) { c[k] = r.__extra[k]; });
          return marcarIgual(c);
        }
        delete RESPUESTAS[clave];
        return apiBase.apply(null, [fn].concat(args, [{ __firma: '' }])).then(function (r2) { return r2 && r2.__datos !== undefined ? r2.__datos : r2; });
      }
      if (r && typeof r === 'object' && r.__firma !== undefined && r.__datos !== undefined) {
        RESPUESTAS[clave] = { f: r.__firma, d: r.__datos, t: Date.now() };
        if (fn === 'semaforo') { try { localStorage.setItem('sc_resp_semaforo', JSON.stringify(r.__datos)); } catch (e) {} }
        return copiaLigera(r.__datos);
      }
      return r; // cerebro viejo: respuesta normal
    });
  }
  function apiBase(fn) {
    var args = Array.prototype.slice.call(arguments, 1);
    if (DEMO) {
      return new Promise(function (ok, mal) {
        setTimeout(function () { try { ok(JSON.parse(JSON.stringify(Demo[fn].apply(null, args)))); } catch (e) { mal(e); } }, LENTO ? 1800 : 150);
      });
    }
    var cuerpo = { fn: fn, args: args };
    if (E.sesion && E.sesion.sesion) cuerpo.sesion = E.sesion.sesion;
    // Tiempo límite: si el cerebro no contesta, se avisa en vez de quedarse cargando para siempre.
    var limite = /^mandarLote/.test(fn) ? 330000 : /^(enviarArchivo|equipoEnviarArchivo|reenviarArchivo|equipoEnviarArchivo|archivo|importarContactos|guardarCaptura)$/.test(fn) ? 120000 : 45000;
    var ctl = window.AbortController ? new AbortController() : null, reloj = ctl ? setTimeout(function () { ctl.abort(); }, limite) : null;
    return fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(cuerpo), signal: ctl ? ctl.signal : undefined })
      .then(function (r) { clearTimeout(reloj); return r.json(); }, function (e) { clearTimeout(reloj); throw new Error(e && e.name === 'AbortError' ? 'Tardó demasiado en contestar: revisa si sí se hizo antes de reintentar.' : 'Sin conexión. Revisa tu internet.'); })
      .then(function (j) {
        if (!j.ok) {
          if (/Sesión|Inicia sesión/.test(j.mensaje)) { cerrarSesion(); toast('Tu sesión venció: vuelve a entrar con Google.', 'error'); }
          throw new Error(j.mensaje || 'Error');
        }
        return j.data;
      });
  }

  // ------------------------------------------------------------------ datos de ejemplo (modo demo)
  var Demo = (function () {
    var ahora = Date.now();
    function hace(min) { return new Date(ahora - min * 60e3).toISOString(); }
    var cs = [
      { titulo: 'Dra.', nombre: 'Zaira', apellido: 'Escobedo', especialidad: 'Ginecología', ciudad: 'Guadalajara', telefono: '523300000001', etapa: 'Interesado', lote: 1, ultimoMsg: 'Sí, quiero información', ultimaHora: hace(20), sinLeer: 1, ventanaHasta: new Date(ahora + 23.6 * 3600e3).toISOString(), notas: '' },
      { titulo: 'Dr.', nombre: 'Ejemplo', apellido: 'Martínez', especialidad: 'Pediatría', ciudad: 'Zapopan', telefono: '523300000002', etapa: 'Interesado', lote: 1, ultimoMsg: '¿Qué metros tiene el más chico?', ultimaHora: hace(47), sinLeer: 2, ventanaHasta: new Date(ahora + 23 * 3600e3).toISOString(), notas: '' },
      { titulo: 'Dra.', nombre: 'Ejemplo', apellido: 'García', especialidad: 'Dermatología', ciudad: 'Guadalajara', telefono: '523300000003', etapa: 'Cita', lote: 1, ultimoMsg: 'Tú: Le comparto el plano del piso 9', ultimaHora: hace(60 * 26), sinLeer: 0, ventanaHasta: '', notas: 'Busca piso alto\n— Marco · 22/11: 🔥 Caliente · Pidió visita el jueves · Siguiente: confirmar hora' },
      { titulo: 'Dr.', nombre: 'Ejemplo', apellido: 'Hernández', especialidad: 'Cardiología', ciudad: 'Guadalajara', telefono: '523300000004', etapa: 'BAJA', lote: 1, ultimoMsg: 'No me interesa', ultimaHora: hace(60 * 28), sinLeer: 0, ventanaHasta: '', notas: '' },
      { titulo: 'Dra.', nombre: 'Ejemplo', apellido: 'López', especialidad: 'Oftalmología', ciudad: 'Zapopan', telefono: '523300000005', etapa: 'Llamada pendiente', lote: 1, ultimoMsg: 'Quiero más información', ultimaHora: hace(60 * 5), sinLeer: 0, ventanaHasta: '', notas: '' },
      { titulo: 'Dr.', nombre: 'Ejemplo', apellido: 'Ramírez', especialidad: 'Ortopedia', ciudad: 'Tlaquepaque', telefono: '523300000006', etapa: 'Contactado', lote: 1, ultimoMsg: 'Tú: Plantilla de primer contacto', ultimaHora: hace(60 * 51), sinLeer: 0, ventanaHasta: '', notas: '' }
    ];
    for (var i = 7; i <= 260; i++) {
      var esp = ['Pediatría', 'Nutrición', 'Urología', 'Cardiología', 'Psicología', 'Ginecología'][i % 6];
      cs.push({ titulo: i % 2 ? 'Dr.' : 'Dra.', nombre: 'Ejemplo', apellido: 'Contacto ' + i, especialidad: esp, ciudad: i % 3 ? 'Guadalajara' : 'Zapopan', telefono: '5233000' + String(i).padStart(5, '0'), etapa: 'Nuevo', lote: '', ultimoMsg: '', ultimaHora: '', sinLeer: 0, ventanaHasta: '', notas: '' });
    }
    var plantilla = 'Dr(a). {apellido}:\n\nEspero que se encuentre bien. Le escribo en nombre de Alto Espacio, colaborador de MÉDICA COUNTRY, un nuevo desarrollo médico en la colonia Country Club de Guadalajara…';
    var msgs = {
      '523300000001': [
        { direccion: 'salida', tipo: 'plantilla', texto: plantilla.replace('{apellido}', 'Escobedo'), estado: 'read', hora: hace(60 * 25) },
        { direccion: 'entrada', tipo: 'button', texto: 'Sí, quiero información', estado: 'recibido', hora: hace(20) }
      ],
      '523300000002': [
        { direccion: 'salida', tipo: 'plantilla', texto: plantilla.replace('{apellido}', 'Martínez'), estado: 'read', hora: hace(90) },
        { direccion: 'entrada', tipo: 'button', texto: 'Sí, quiero información', estado: 'recibido', hora: hace(60) },
        { direccion: 'entrada', tipo: 'text', texto: '¿Qué metros tiene el más chico?', estado: 'recibido', hora: hace(47) }
      ]
    };
    var archivosDemo = { n: 0 };
    var capturasDemo = {};
    var marcoPedido = false;
    var propuestasDemo = [
      { id: 'p1', telefono: '523300000002', etapaPropuesta: 'Interesado', nivel: 'caliente', resumen: 'Preguntó los metros del consultorio más chico. Respondió rápido.', siguientePaso: 'Mandarle el plano con metros y precio del más chico.', estado: 'pendiente' },
      { id: 'p2', telefono: '523300000005', etapaPropuesta: 'Contactado', nivel: 'frío', resumen: 'No ha respondido a la plantilla.', siguientePaso: 'Esperar; no volver a escribir hasta que responda.', estado: 'pendiente' },
      { id: 'p3', telefono: '523300000001', etapaPropuesta: 'Cita', nivel: 'tibio', resumen: 'Dijo que sí quiere información, sin preguntar nada concreto. (Ejemplo para probar Aplicar.)', siguientePaso: 'Proponerle visita esta semana.', estado: 'pendiente' }
    ];
    function buscar(tel) { for (var i = 0; i < cs.length; i++) if (cs[i].telefono === tel) return cs[i]; return null; }
    function chats() { return cs.filter(function (c) { return c.ultimaHora; }).sort(function (a, b) { return new Date(b.ultimaHora) - new Date(a.ultimaHora); }); }
    function conv(tel, sinMarcar) {
      var c = buscar(tel); if (c && !sinMarcar) c.sinLeer = 0;
      var lista = msgs[tel] || (c && c.ultimaHora ? [{ direccion: 'salida', tipo: 'plantilla', texto: plantilla.replace('{apellido}', c.apellido), estado: 'delivered', hora: c.ultimaHora }] : []);
      return { contacto: c, mensajes: lista, ventanaAbierta: !!(c && c.ventanaHasta && new Date(c.ventanaHasta) > new Date()) };
    }
    return {
      entrar: function () { return { sesion: 'demo', correo: 'demo', exp: Date.now() + 30 * 864e5 }; },
      listarChats: chats,
      sincronizar: function (tel) { var cv = tel ? conv(tel) : null; return { chats: chats(), conv: cv }; },
      listarContactos: function () { return cs.slice(); },
      conversacion: conv,
      enviarTexto: function (tel, texto) {
        var c = buscar(tel);
        if (c.etapa === 'BAJA') throw new Error('Este contacto pidió BAJA: no se le puede escribir');
        if (!(c.ventanaHasta && new Date(c.ventanaHasta) > new Date())) throw new Error('Pasaron más de 24 h: solo se puede mandar plantilla');
        if (/error/i.test(texto)) throw new Error('Meta: error de prueba');
        var h = new Date().toISOString();
        (msgs[tel] = msgs[tel] || []).push({ direccion: 'salida', tipo: 'texto', texto: texto, estado: 'enviado', hora: h });
        c.ultimoMsg = 'Tú: ' + texto; c.ultimaHora = h;
        return { estado: 'enviado', hora: h };
      },
      cambiarEtapa: function (tel, etapa) { buscar(tel).etapa = etapa; return true; },
      guardarNotas: function (tel, notas) { buscar(tel).notas = notas; return true; },
      pedirMarco: function () { var ya = marcoPedido; marcoPedido = true; return { yaHabia: ya }; },
      propuestasMarco: function () { return propuestasDemo.filter(function (p) { return p.estado === 'pendiente'; }); },
      decidirPropuestaMarco: function (id, decision) {
        if (['aplicada', 'descartada'].indexOf(decision) < 0) throw new Error('Decisión no válida');
        var p = propuestasDemo.filter(function (x) { return x.id === id; })[0]; if (!p) throw new Error('No existe');
        if (decision === 'aplicada' && p.etapaPropuesta !== buscar(p.telefono).etapa) buscar(p.telefono).etapa = p.etapaPropuesta;
        p.estado = decision; return true;
      },
      importarContactos: function () { return { nuevos: 0, repetidos: 0, sinTelefono: 0 }; },
      plantillasAprobadas: function () {
        return [
          { nombre: 'primer_contacto_medica_country', idioma: 'es_MX', encabezado: 'IMAGE', cuerpo: 'Dr(a). {{1}}:\n\nEspero que se encuentre bien. Le escribo en nombre de Alto Espacio, colaborador de MÉDICA COUNTRY, un nuevo desarrollo médico en la colonia Country Club de Guadalajara…', botones: ['Sí, quiero información', 'No me interesa'], variables: ['1'], resultados: { enviados: 67, interesados: 4, baja: 1 } },
          { nombre: 'mensualidades_country', idioma: 'es_MX', encabezado: 'IMAGE', cuerpo: 'Hola {{1}}, acceda a su propio consultorio en Country Club con *mensualidades sin intereses desde $5,750 al mes.*\n\nAparte su lugar con *$50,000 reembolsables*. *MÉDICA COUNTRY*, desarrollo 100% médico.\n\n¿Gusta que le agendemos una cita con uno de nuestros asesores?', botones: ['Sí, agendar cita', 'No me interesa'], variables: ['1'], resultados: null },
          { nombre: 'seguimiento_preventa_country', idioma: 'es_MX', encabezado: 'IMAGE', cuerpo: 'Hola {{1}}, le escribimos de nuevo de *MÉDICA COUNTRY*. ¿Le gustaría agendar una visita para conocer los consultorios?', botones: ['Sí, agendar cita', 'Ya no me interesa'], variables: ['1'], resultados: null }
        ];
      },
      vistaPreviaLote: function (cuantos, opc) {
        opc = opc || {};
        var nuevos = cs.filter(function (c) { return c.etapa === 'Nuevo'; }), base = opc.fuente === 'lista' ? nuevos.slice(0, 100) : nuevos, lista = base.slice(0, cuantos);
        var pl = Demo.plantillasAprobadas().filter(function (t) { return t.nombre === opc.plantilla; })[0];
        var ej = lista[0], txt = '';
        if (pl && ej) txt = pl.cuerpo.replace('{{1}}', /Dr\(a\)/.test(pl.cuerpo) ? ej.apellido : (ej.titulo || 'Dr(a).') + ' ' + ej.apellido);
        return { plantilla: opc.plantilla, cuantos: lista.length, disponibles: base.length, lista: { total: 100, nota: '100 médicos únicos · 72 especialidades' }, enviadosHoy: 0, tope: 250, costoAprox: Math.round(lista.length * 0.7298 * 1.16), excluidosBaja: 1, ejemplo: ej || null, textoEjemplo: txt, semaforo: 'Verde' };
      },
      mandarLote: function () { throw new Error('Modo demo: no manda mensajes'); },
      armarLote: function (cuantos, opc) {
        var pl = Demo.plantillasAprobadas().filter(function (t) { return t.nombre === opc.plantilla; })[0] || {};
        var seg = /seguimiento/i.test(pl.nombre || '');
        var base = cs.filter(function (c) { return seg ? (c.etapa === 'Contactado' || c.etapa === 'Interesado') : c.etapa === 'Nuevo'; });
        var el = base.slice(0, cuantos);
        return { modo: seg ? 'seguimiento' : 'primer', plantilla: pl.nombre, idioma: pl.idioma, nota: el.length + ' médicos (demo)', disponibles: base.length, imagen: '', encabezado: pl.encabezado, botones: pl.botones,
          contactos: el.map(function (c) { return { id: c.telefono, telefono: c.telefono, nombre: (c.titulo + ' ' + c.nombre + ' ' + c.apellido).trim(), especialidad: c.especialidad, ciudad: c.ciudad, etapa: c.etapa, texto: pl.cuerpo.replace('{{1}}', /Dr\(a\)/.test(pl.cuerpo) ? c.apellido : c.titulo + ' ' + c.apellido) }; }) };
      },
      mandarLoteSeguimiento: function () { throw new Error('Modo demo: no manda mensajes'); },
      mandarmePrueba: function () { return { tel: '…4236' }; },
      verListaLote: function () { var n = cs.filter(function (c) { return c.etapa === 'Nuevo'; }).slice(0, 100); return { total: n.length, nota: 'Lote 3', contactos: n.map(function (c, i) { return { telefono: c.telefono, nombre: (c.titulo + ' ' + c.nombre + ' ' + c.apellido).trim(), especialidad: c.especialidad, ciudad: c.ciudad, listo: i !== 3, motivo: i === 3 ? 'Ya contactado' : '' }; }) }; },
      quitarDeListaLote: function () { return 99; },
      enviarCorreo: function () { throw new Error('Modo demo: no manda correos'); },
      reenviarArchivo: function () { return { estado: 'enviado', hora: new Date().toISOString() }; },
      semaforo: function () { return { calidadMeta: 'Sin avisos', estadoPlantilla: 'En revisión', tope: 250, lotes: [{ lote: 1, fecha: hace(60 * 52), enviados: 20, entregados: 19, si: 4, baja: 1, fallidos: 1, semaforo: 'Verde' }] }; },
      guardarSuscripcion: function () { return true; },
      asignarAsesor: function (tel, id) { var c = cs.filter(function (x) { return x.telefono === tel; })[0] || {}; var p = {}; try { p = JSON.parse(c.perfil || '{}'); } catch (e) {} p.asesor = id; c.perfil = JSON.stringify(p); return c; },
      guardarCaptura: function (tel, d) {
        if (!d || !d.base64) throw new Error('No llegó la imagen');
        var h = new Date().toISOString();
        (capturasDemo[tel] = capturasDemo[tel] || []).unshift({ hora: h, quien: 'Humberto', link: d.dataUrl || '' });
        return { ok: true, hora: h, quien: 'Humberto', link: '' };
      },
      listarCapturas: function (tel) { return capturasDemo[tel] || []; },
      enviarArchivo: function (tel, d) {
        var c = buscar(tel);
        if (!(c.ventanaHasta && new Date(c.ventanaHasta) > new Date())) throw new Error('Pasaron más de 24 h: solo se puede mandar plantilla');
        var id = 'demo-' + (++archivosDemo.n), h = new Date().toISOString(), tipo = d.tipo === 'imagen' ? 'image' : d.tipo === 'audio' ? 'audio' : 'document';
        archivosDemo[id] = { mime: d.mime, nombre: d.nombre, base64: d.base64 };
        (msgs[tel] = msgs[tel] || []).push({ direccion: 'salida', tipo: tipo, texto: d.pie || '', estado: 'enviado', hora: h, archivo: { id: id, mime: d.mime, nombre: d.nombre } });
        c.ultimoMsg = 'Tú: ' + (tipo === 'image' ? '📷 Foto' : tipo === 'audio' ? '🎤 Audio' : '📄 ' + d.nombre); c.ultimaHora = h;
        return { estado: 'enviado', hora: h, archivo: { id: id, mime: d.mime, nombre: d.nombre } };
      },
      enviarUbicacion: function (tel, lat, lng, nombre, direccion) {
        var c = buscar(tel), h = new Date().toISOString();
        (msgs[tel] = msgs[tel] || []).push({ direccion: 'salida', tipo: 'location', texto: nombre || '', estado: 'enviado', hora: h, archivo: { lat: lat, lng: lng, nombre: nombre || '', direccion: direccion || '' } });
        c.ultimoMsg = 'Tú: 📍 Ubicación'; c.ultimaHora = h; return { estado: 'enviado', hora: h };
      },
      enviarContacto: function (tel, nombre, t) {
        var c = buscar(tel), h = new Date().toISOString();
        (msgs[tel] = msgs[tel] || []).push({ direccion: 'salida', tipo: 'contacts', texto: '', estado: 'enviado', hora: h, archivo: { nombre: nombre, tel: t } });
        c.ultimoMsg = 'Tú: 👤 ' + nombre; c.ultimaHora = h; return { estado: 'enviado', hora: h };
      },
      equipoLista: function () { return (window._eqDemo = window._eqDemo || []).slice(); },
      equipoEnviar: function (t) {
        var l = (window._eqDemo = window._eqDemo || []);
        l.push({ hora: Date.now(), quien: miNombreEq() || 'Yo', texto: t, fila: l.length + 2 });
        l.push({ hora: Date.now() + 1, quien: 'Marco', texto: 'Modo demo: aquí contestaría Marco.', fila: l.length + 2 });
        return l.slice();
      },
      equipoEnviarArchivo: function (d) {
        var l = (window._eqDemo = window._eqDemo || []), id = 'demo-' + (++archivosDemo.n);
        archivosDemo[id] = { mime: d.mime, nombre: d.nombre, base64: d.base64 };
        l.push({ hora: Date.now(), quien: miNombreEq() || 'Yo', texto: d.tipo === 'audio' ? '🎤 (demo) aquí iría lo que dijiste en la nota de voz' : (d.pie || (d.tipo === 'imagen' ? '📷 Foto' : '📄 ' + d.nombre)), fila: l.length + 2, archivo: { id: id, mime: d.mime, nombre: d.nombre, tipo: d.tipo } });
        l.push({ hora: Date.now() + 1, quien: 'Marco', texto: 'Modo demo: ya vi lo que mandaste.', fila: l.length + 2 });
        return l.slice();
      },
      pausarMarco: function (id, quien) { var c = buscar(id); if (!c) throw new Error('Contacto no encontrado'); var p = {}; try { p = typeof c.perfil === 'string' ? JSON.parse(c.perfil || '{}') : (c.perfil || {}); } catch (e) {} p.pausa = quien === 'humberto' ? 'humberto' : 'diego'; c.perfil = p; return { pausa: p.pausa }; },
      retomarMarco: function (id) { var c = buscar(id); if (!c) throw new Error('Contacto no encontrado'); var p = {}; try { p = typeof c.perfil === 'string' ? JSON.parse(c.perfil || '{}') : (c.perfil || {}); } catch (e) {} delete p.pausa; c.perfil = p; return { pausa: '' }; },
      seguimientoLista: function () {
        var st = (window._segDemo = window._segDemo || {});
        return { items: cs.filter(function (c) { return c.etapa === 'Interesado' || c.etapa === 'Cita' || c.etapa === 'Llamada pendiente' || st[c.telefono]; }).map(function (c) {
          var s = st[c.telefono] || {}, p = {};
          try { p = typeof c.perfil === 'string' ? JSON.parse(c.perfil || '{}') : (c.perfil || {}); } catch (e) {}
          var auto = c.etapa === 'Cita' ? 'caliente' : (msgs[c.telefono] || []).some(function (m) { return m.direccion === 'entrada' && m.tipo === 'text'; }) ? 'tibio' : 'frio';
          return { id: c.telefono, telefono: c.telefono, titulo: c.titulo, nombre: c.nombre, apellido: c.apellido, especialidad: c.especialidad, lote: String(c.lote || ''), etapa: c.etapa,
            ultimoMsg: c.ultimoMsg, ultimaHora: c.ultimaHora, ultimaEntrada: c.ultimaHora, pidio: c.ultimoMsg, pausa: p.pausa || '', prioridadAuto: auto, prioridad: s.prioridad || auto,
            prioridadManual: !!s.prioridad, estado: s.estado || '', proximoPaso: s.proximoPaso || '', fechaProxima: s.fechaProxima || '', motivoDescarte: s.motivoDescarte || '', citaCuando: s.citaCuando || '',
            llamadaEstado: s.llamadaEstado || (c.etapa === 'Llamada pendiente' ? 'pendiente' : ''), llamadaPedida: c.etapa === 'Llamada pendiente' || s.llamadaEstado ? c.ultimaHora : '', llamadaIntentos: s.llamadaIntentos || 0, llamadaUltimo: s.llamadaUltimo || '', llamadaVolver: s.llamadaVolver || '' };
        }), vistos: window._segVistos || {} };
      },
      llamadasLista: function () { var n = cs.filter(function (c) { return c.etapa === 'Llamada pendiente'; }).length; return { pendientes: [], hechas: [], stats: { pidieron: n + 3, logradas: 2, citas: 1, noInteresa: 1 } }; },
      llamadaResultado: function (id, r, d) {
        var c = buscar(id); if (!c) throw new Error('No encontré a ese doctor.');
        var st = (window._segDemo = window._segDemo || {}), s = st[c.telefono] || (st[c.telefono] = {}), ch = { quien: d.quien };
        if (r === 'cita') { ch.estado = 'cita'; ch.citaFecha = d.fecha; ch.citaHora = d.hora; ch.citaTipo = d.tipo; }
        else if (r === 'nointeresa') { ch.estado = 'descartado'; ch.motivoDescarte = 'No le interesa (llamada)'; }
        else if (r === 'volver') { ch.estado = 'contacto'; ch.proximoPaso = 'Volver a llamar'; ch.fechaProxima = d.volver; }
        else { ch.estado = 'nocontesto'; ch.proximoPaso = 'Volver a marcar'; }
        s.llamadaEstado = r === 'cita' || r === 'nointeresa' ? 'hecha' : 'pendiente'; s.llamadaIntentos = (s.llamadaIntentos || 0) + 1; s.llamadaUltimo = r; s.llamadaVolver = r === 'volver' ? d.volver : '';
        var it = Demo.seguimientoGuardar(id, ch);
        it.llamada = { estado: s.llamadaEstado, intentos: s.llamadaIntentos, ultimo: r, volver: s.llamadaVolver };
        return it;
      },
      citasDoctor: function (id) {
        var c = buscar(id); if (!c) return [];
        var s = ((window._segDemo = window._segDemo || {})[c.telefono]) || {};
        var m = /^(\d{4}-\d{2}-\d{2}) (\d{1,2}):(\d{2})(?: · (.+))?$/.exec(s.citaCuando || '');
        if (m) return [{ eventoId: 'ev-' + c.telefono, fecha: m[1], hora: ('0' + m[2]).slice(-2) + ':' + m[3], tipo: m[4] || 'Presencial' }];
        return c.etapa === 'Cita' ? [{ eventoId: 'ev-' + c.telefono, fecha: new Date(ahora + 2 * 864e5).toISOString().slice(0, 10), hora: '17:00', tipo: 'Presencial' }] : [];
      },
      citaCambiar: function (id, d) {
        var c = buscar(id); if (!c) throw new Error('No encontré a ese doctor.');
        if (!d.fecha || !d.hora) throw new Error('Falta el día o la hora');
        var s = ((window._segDemo = window._segDemo || {})[c.telefono] = (window._segDemo[c.telefono] || {}));
        s.estado = 'cita'; s.citaCuando = d.fecha + ' ' + d.hora + ' · ' + (d.tipo || 'Presencial');
        var r = Demo.seguimientoLista().items.filter(function (x) { return x.telefono === c.telefono; })[0] || {};
        r.avisos = ['cita movida en el calendario']; return r;
      },
      citaCancelar: function (id) {
        var c = buscar(id); if (!c) throw new Error('No encontré a ese doctor.');
        var s = ((window._segDemo = window._segDemo || {})[c.telefono] = (window._segDemo[c.telefono] || {}));
        s.estado = 'contacto'; s.citaCuando = ''; s.proximoPaso = 'Reagendar cita'; c.etapa = 'Interesado';
        var r = Demo.seguimientoLista().items.filter(function (x) { return x.telefono === c.telefono; })[0] || {};
        r.avisos = ['cita borrada del calendario', 'etapa Interesado']; return r;
      },
      seguimientoVisto: function (q) { window._segVistos = window._segVistos || {}; window._segVistos[q] = Date.now(); return { quien: q, visto: Date.now() }; },
      seguimientoGuardar: function (id, ch) {
        var c = buscar(id); if (!c) throw new Error('No encontré a ese doctor.');
        var st = (window._segDemo = window._segDemo || {}), s = st[c.telefono] || (st[c.telefono] = {}), av = [], p = {};
        ['prioridad', 'estado', 'proximoPaso', 'fechaProxima', 'motivoDescarte'].forEach(function (k) { if (ch[k] !== undefined) s[k] = ch[k]; });
        try { p = typeof c.perfil === 'string' ? JSON.parse(c.perfil || '{}') : (c.perfil || {}); } catch (e) {}
        if (ch.estado === 'cita') { s.citaCuando = ch.citaFecha + ' ' + ch.citaHora + ' · ' + (ch.citaTipo || ''); c.etapa = 'Cita'; av.push('etapa Cita'); }
        if (ch.estado === 'descartado') { c.etapa = 'BAJA'; p.pausa = ch.quien || 'diego'; av.push('etapa BAJA', 'Marco en pausa'); }
        if (ch.atiendo) { p.pausa = ch.atiendo; av.push('Marco en pausa'); }
        c.perfil = p;
        var r = Demo.seguimientoLista().items.filter(function (x) { return x.telefono === c.telefono; })[0] || {};
        r.avisos = av; return r;
      },
      archivo: function (id) { var a = archivosDemo[id]; if (!a) throw new Error('No existe'); return a; },
      // Simula que un doctor escribe (solo demo): llamar desde la consola con Demo.llega()
      _llega: function () { var c = cs[1], h = new Date().toISOString(); (msgs[c.telefono] = msgs[c.telefono] || []).push({ direccion: 'entrada', tipo: 'text', texto: '¿Tienen estacionamiento?', estado: 'recibido', hora: h }); c.ultimoMsg = '¿Tienen estacionamiento?'; c.ultimaHora = h; c.sinLeer = (c.sinLeer || 0) + 1; c.ventanaHasta = new Date(Date.now() + 24 * 3600e3).toISOString(); }
    };
  })();
  if (DEMO) window.SpaceDemo = Demo;

  // ------------------------------------------------------------------ sesión
  function guardarSesion(s) { E.sesion = s; try { localStorage.setItem('sc_sesion2', JSON.stringify(s)); } catch (e) {} }
  function cargarSesion() {
    try {
      var s = JSON.parse(localStorage.getItem('sc_sesion2') || 'null');
      if (s && s.sesion && s.exp > Date.now()) E.sesion = s;
      localStorage.removeItem('sc_sesion'); // sesión vieja (token de Google de 1 hora)
    } catch (e) {}
  }
  function cerrarSesion() {
    E.sesion = null; E.chats = []; E.contactos = []; E.convs = {};
    try { localStorage.removeItem('sc_sesion2'); localStorage.removeItem(CLAVE_CACHE); } catch (e) {}
    pintar();
  }

  function pantallaLogin() {
    E.vista = 'login';
    app.innerHTML =
      '<main class="login">' +
      '<div class="login-logo"><div class="login-icono">' + ICON.logo + '</div><h1>Space Chat</h1><p>Prospectos y chats de<br>Alto Espacio Hábitat</p></div>' +
      '<div class="login-acciones">' +
      (DEMO ? '<button class="login-boton" id="entrarDemo">Entrar (modo demo)</button>' : '<div id="botonGoogle" class="boton-google"></div><p id="entrando" class="oculto-suave">Entrando…</p>') +
      '<p style="font-size:13px">' + (DEMO ? 'Modo demo: datos de ejemplo, no manda mensajes.' : 'Solo entran las cuentas autorizadas.') + '</p>' +
      '</div></main>';
    if (DEMO) {
      $('entrarDemo').onclick = function () { guardarSesion({ sesion: 'demo', correo: 'demo', nombre: 'Demo', exp: Date.now() + 30 * 864e5 }); ir('chats'); };
      return;
    }
    cargarGoogle(function () {
      google.accounts.id.initialize({
        client_id: CFG.GOOGLE_CLIENT_ID,
        callback: function (resp) {
          var info = JSON.parse(decodeURIComponent(escape(atob(resp.credential.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))));
          var aviso = $('entrando'); if (aviso) aviso.className = '';
          api('entrar', resp.credential).then(function (s) {
            guardarSesion({ sesion: s.sesion, correo: s.correo, nombre: info.given_name || info.name, exp: s.exp });
            ir('chats');
          }).catch(function (e) { if (aviso) aviso.className = 'oculto-suave'; toast(e.message, 'error'); });
        },
        auto_select: true
      });
      google.accounts.id.renderButton($('botonGoogle'), { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', locale: 'es', width: 280 });
      google.accounts.id.prompt();
    });
  }
  function cargarGoogle(listo) {
    if (window.google && google.accounts) return listo();
    var s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = listo; document.head.appendChild(s);
  }

  // ------------------------------------------------------------------ hojas (ventanas que suben desde abajo) y confirmaciones
  function abrirHoja(html, alAbrir) {
    cerrarHoja(true);
    var fondo = document.createElement('div');
    fondo.className = 'hoja-fondo'; fondo.id = 'hoja';
    fondo.innerHTML = '<div class="hoja" role="dialog" aria-modal="true"><div class="hoja-asa"></div>' + html + '</div>';
    document.body.appendChild(fondo);
    requestAnimationFrame(function () { fondo.classList.add('abierta'); });
    fondo.addEventListener('click', function (ev) { if (ev.target === fondo) cerrarHoja(); });
    if (alAbrir) alAbrir(fondo.querySelector('.hoja'));
    return fondo;
  }
  function cerrarHoja(rapido) {
    var h = $('hoja'); if (!h) return;
    if (rapido) return h.remove();
    h.classList.remove('abierta'); setTimeout(function () { h.remove(); }, 220);
  }
  function confirmar(titulo, texto, boton, peligro) {
    return new Promise(function (resolver) {
      abrirHoja('<h2 class="hoja-titulo">' + esc(titulo) + '</h2><p class="hoja-texto">' + esc(texto) + '</p>' +
        '<div class="hoja-botones"><button class="boton-sec" data-r="no">Cancelar</button><button class="boton' + (peligro ? ' peligro' : '') + '" data-r="si">' + esc(boton) + '</button></div>', function (h) {
        h.querySelectorAll('[data-r]').forEach(function (b) { b.onclick = function () { cerrarHoja(); resolver(b.getAttribute('data-r') === 'si'); }; });
      });
    });
  }

  // ------------------------------------------------------------------ navegación
  function ir(r) { if (location.hash !== '#' + r) location.hash = r; else pintar(); }
  function ruta() { var h = location.hash.replace(/^#/, ''); return h || 'chats'; }
  window.addEventListener('hashchange', function () { cerrarHoja(true); pintar(); });
  window.matchMedia('(min-width: 900px)').addEventListener('change', function () { E.vista = ''; pintar(); });
  function seccion() { var r = ruta(); return r.indexOf('chat/') === 0 ? 'chats' : r; }
  function totalSinLeer() { var mio = enMarco() ? null : yo().id; return E.chats.reduce(function (n, c) { return n + (!mio || asesorDe(c) === mio ? (Number(c.sinLeer) || 0) : 0); }, 0); }

  function tabs() {
    var s = seccion(), n = totalSinLeer();
    function t(id, txt, ic, extra) { return '<a class="tab' + (s === id ? ' activo' : '') + '" href="#' + id + '">' + ic + '<span>' + txt + '</span>' + (extra || '') + '</a>'; }
    return '<nav class="tabs solo-cel" style="grid-template-columns:repeat(6,minmax(0,1fr))" aria-label="Secciones">' +
      t('chats', 'Chats', ICON.chat, n ? '<span class="punto">' + n + '</span>' : '') +
      t('seguimiento', 'Seguimiento', ICON.estrella, nSeg() ? '<span class="punto">' + nSeg() + '</span>' : '') + t('contactos', 'Contactos', ICON.personas) + t('equipo', 'Equipo', ICON.marco, nEq() ? '<span class="punto">' + nEq() + '</span>' : '') + t('campanas', 'Campañas', ICON.enviar) + t('semaforo', 'Semáforo', ICON.semaforo) + '</nav>';
  }
  function barraEscritorio() {
    var s = seccion(), n = totalSinLeer();
    function b(id, txt, extra) { return '<a class="' + (s === id ? 'activo' : '') + '" href="#' + id + '">' + txt + (extra || '') + '</a>'; }
    return '<header class="barra escritorio solo-escritorio">' +
      '<div class="marca-app"><div class="login-icono chico">' + ICON.chat.replace('currentColor', '#0B6B4F') + '</div><b>Space Chat</b>' + (DEMO ? '<span class="badge demo">Demo</span>' : '') + '</div>' +
      '<nav class="nav-escritorio" aria-label="Secciones">' + b('chats', 'Chats', n ? ' <span class="contador mini">' + n + '</span>' : '') + b('seguimiento', 'Seguimiento', nSeg() ? ' <span class="contador mini">' + nSeg() + '</span>' : '') + b('contactos', 'Contactos') + b('equipo', 'Equipo', nEq() ? ' <span class="contador mini">' + nEq() + '</span>' : '') + b('campanas', 'Campañas') + b('semaforo', 'Semáforo') + '</nav>' +
      '<div class="barra-der"><button class="icono-btn" data-accion="marco" aria-label="Pedirle a Marco que revise" title="Pedirle a Marco que revise">' + ICON.marco + '</button><button class="icono-btn" data-accion="notif" aria-label="Activar notificaciones" title="Activar notificaciones">' + ICON.campana + '</button>' +
      '<span class="quien">' + esc(E.sesion.nombre || E.sesion.correo) + '</span><button class="icono-btn" data-accion="salir" aria-label="Cerrar sesión" title="Cerrar sesión">' + ICON.salir + '</button></div></header>';
  }
  function enlazarComunes(raiz) {
    (raiz || app).querySelectorAll('[data-accion="notif"]').forEach(function (b) { b.onclick = activarNotificaciones; });
    (raiz || app).querySelectorAll('[data-accion="marco"]').forEach(function (b) { b.onclick = pedirAMarco; });
    (raiz || app).querySelectorAll('[data-accion="salir"]').forEach(function (b) {
      b.onclick = function () { confirmar('¿Cerrar sesión?', 'Tendrás que volver a entrar con tu cuenta de Google.', 'Cerrar sesión').then(function (si) { if (si) cerrarSesion(); }); };
    });
  }
  function actualizarTitulo() { var n = totalSinLeer(); document.title = (n ? '(' + n + ') ' : '') + 'Space Chat'; }

  // ------------------------------------------------------------------ pintar
  // ---------- Transiciones (como WhatsApp). Hechas con animaciones sencillas para que funcionen en cualquier celular.
  // - Entre pestañas: el contenido aparece con un fundido cortito; la barra de pestañas no se mueve.
  // - Al regresar de un chat a la lista: el chat se va deslizando a la derecha y la lista aparece detrás.
  // - Cada lista recuerda hasta dónde bajaste.
  (function () {
    var st = document.createElement('style');
    st.textContent =
      '@keyframes scLado{from{opacity:.25;transform:translateY(6px)}to{opacity:1;transform:none}}' +
      '@keyframes scSale{from{transform:none}to{transform:translateX(100%)}}' +
      '@keyframes scDetras{from{transform:translateX(-22%);opacity:.6}to{transform:none;opacity:1}}' +
      '.sc-lado{animation:scLado .17s ease-out both}' +
      '@keyframes scFondo{from{transform:none;opacity:1}to{transform:translateX(-25%);opacity:.55}}' +
      '.sc-fondo{position:fixed;z-index:40;pointer-events:none;overflow:hidden;animation:scFondo .26s cubic-bezier(.2,.8,.2,1) both}.sc-encima{position:relative;z-index:60}' +
      '.sc-detras{animation:scDetras .24s cubic-bezier(.2,.8,.2,1) both}' +
      '.sc-sale{position:fixed;z-index:50;pointer-events:none;animation:scSale .24s cubic-bezier(.4,0,.6,1) both;box-shadow:-8px 0 24px rgba(0,0,0,.12);overflow:hidden}' +
      '.barra>h1{min-height:42px;display:flex;align-items:center;margin:0}.barra-fila{min-height:42px}' +
      '.tab,.icono-btn,.extra-btn,.enviar,.boton,.boton-sec,.chip,.adjuntar-op{transition:transform .08s ease,opacity .08s ease;-webkit-tap-highlight-color:transparent}' +
      '.tab:active,.icono-btn:active,.extra-btn:active,.enviar:active,.chip:active,.adjuntar-op:active{transform:scale(.92)}' +
      '.boton:active,.boton-sec:active{transform:scale(.97)}' +
      '.fila{-webkit-tap-highlight-color:transparent}.fila:active{background:rgba(0,0,0,.06)}' +
      '@media (prefers-reduced-motion: reduce){.sc-lado,.sc-detras,.sc-sale{animation:none}}' +
      // 21 dic: botón "trabajando": no se pone clarito; se queda de su color con una ruedita girando (y, al mandar lote, una barrita que avanza).
      '@keyframes scGira{to{transform:rotate(360deg)}}@keyframes scBarra{from{width:3%}to{width:95%}}@keyframes scBrillo{from{transform:translateX(-100%)}to{transform:translateX(100%)}}' +
      '.boton.btn-cargando,.boton.btn-cargando:disabled{background:var(--verde);color:#fff;opacity:1;cursor:progress;position:relative;overflow:hidden}' +
      '.boton-sec.btn-cargando,.boton-sec.btn-cargando:disabled{opacity:1;cursor:progress;position:relative;overflow:hidden}' +
      '.btn-cargando::before{content:"";display:inline-block;flex:none;width:16px;height:16px;border:2.5px solid currentColor;border-right-color:transparent;border-radius:50%;margin-right:9px;vertical-align:-3px;animation:scGira .7s linear infinite}' +
      '.btn-cargando::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,transparent,rgba(255,255,255,.22),transparent);animation:scBrillo 1.4s ease-in-out infinite;pointer-events:none}' +
      '.btn-barra{position:absolute;left:0;bottom:0;height:4px;background:rgba(255,255,255,.75);border-radius:0 2px 2px 0;animation-name:scBarra;animation-timing-function:cubic-bezier(.3,.6,.4,1);animation-fill-mode:both}' +
      '@media (prefers-reduced-motion: reduce){.btn-cargando::before{animation-duration:2s}.btn-cargando::after{animation:none}}' +
      '.seg-cita-actual{background:#EAF5EF;border-radius:10px;padding:9px 11px;font-size:14px;color:#1F2A25;margin:2px 0 10px}.seg-cita-actual b{color:#0B6B4F}';
    document.head.appendChild(st);
  })();
  var rutaPintada = null, scrollGuardado = {};
  function claveSeccion(r) { return r.indexOf('chat/') === 0 || (r === 'equipo' && !esCompu()) ? 'chat' : r; }
  function scrollerDe() { return $('listaChats') || $('listaC') || app.querySelector('.contenido'); }
  function pintar() {
    var r = E.sesion ? ruta() : 'login', antes = rutaPintada;
    rutaPintada = r; E.rutaAnterior = antes;
    var cambio = antes !== null && antes !== r && E.sesion;
    if (!cambio) return pintarYa();
    var deA = claveSeccion(antes), aB = claveSeccion(r), compu = esCompu();
    // Guarda hasta dónde bajaste en la lista que dejas.
    if (deA !== 'chat' && deA !== 'equipo') { var sc0 = scrollerDe(); if (sc0) scrollGuardado[deA] = sc0.scrollTop; }
    var sinMov = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var tipo = deA === 'chat' && aB !== 'chat' && !compu ? 'salir' : (deA !== 'chat' && aB !== 'chat' ? 'lado' : '');
    if (compu && (deA === 'chat' || aB === 'chat') && deA !== aB && (deA === 'chats' || aB === 'chats')) tipo = '';
    // Regresar del chat: una "foto" del chat se desliza a la derecha encima de la lista.
    var foto = null, pc = $('panelConv') || $('eqPanel');
    if (tipo === 'salir' && pc && !sinMov && !/100%/.test(pc.style.transform || '')) {
      var rc = pc.getBoundingClientRect(), mm = $('mensajes') || $('eqMsgs'), top = mm ? mm.scrollTop : 0;
      foto = pc.cloneNode(true);
      foto.removeAttribute('id'); Array.prototype.forEach.call(foto.querySelectorAll('[id]'), function (x) { x.removeAttribute('id'); });
      foto.classList.remove('entra', 'eq-entra', 'sc-encima'); foto.style.animation = '';
      foto.style.cssText = 'left:' + rc.left + 'px;top:' + rc.top + 'px;width:' + rc.width + 'px;height:' + rc.height + 'px;background:var(--chat,#efeae2)';
      foto.className += ' sc-sale';
      var mmFoto = foto.querySelector('.mensajes');
      document.body.appendChild(foto);
      if (mmFoto) mmFoto.scrollTop = top;
      setTimeout(function () { foto.remove(); }, 320);
    }
    // Entrar a un chat (o al de Marco) en el celular: "foto" de la pantalla anterior debajo, que se recorre a la izquierda.
    var fondo = null;
    if (!compu && !sinMov && deA !== 'chat' && aB === 'chat' && app.firstElementChild) {
      var ra = app.getBoundingClientRect();
      fondo = app.cloneNode(true); fondo.removeAttribute('id');
      Array.prototype.forEach.call(fondo.querySelectorAll('[id]'), function (x) { x.removeAttribute('id'); });
      var scs = scrollerDe(), topS = scs ? scs.scrollTop : 0;
      fondo.className = 'sc-fondo'; fondo.style.cssText = 'left:' + ra.left + 'px;top:' + ra.top + 'px;width:' + ra.width + 'px;height:' + ra.height + 'px;display:flex;flex-direction:column;background:var(--fondo,#fff)';
      document.body.appendChild(fondo);
      if (topS) { var l2 = fondo.querySelector('.contenido, .blanco'); if (l2) l2.scrollTop = topS; }
      setTimeout(function () { fondo.remove(); }, 320);
    }
    var res = pintarYa();
    if (fondo) { var nuevo = $('panelConv') || $('eqPanel'); if (nuevo) { nuevo.classList.add('sc-encima'); setTimeout(function () { nuevo.classList.remove('sc-encima'); }, 340); } }
    if (!sinMov) {
      if (foto) Array.prototype.forEach.call(app.children, function (el) { if (!el.classList.contains('tabs')) { el.classList.remove('sc-detras'); void el.offsetWidth; el.classList.add('sc-detras'); } });
      else if (tipo === 'lado') Array.prototype.forEach.call(app.children, function (el) {
        if (el.classList.contains('tabs') || el.classList.contains('escritorio')) return;
        el.classList.remove('sc-lado'); void el.offsetWidth; el.classList.add('sc-lado');
      });
      setTimeout(function () { Array.prototype.forEach.call(app.querySelectorAll('.sc-lado,.sc-detras'), function (el) { el.classList.remove('sc-lado', 'sc-detras'); }); }, 400);
    }
    // Regresa a donde ibas en esa lista (otra vez un momento después, por si los datos llegaron después).
    if (aB !== 'chat' && aB !== 'equipo' && scrollGuardado[aB]) {
      var pos = scrollGuardado[aB], volver = function () { var sc = scrollerDe(); if (sc && sc.scrollTop < pos) sc.scrollTop = pos; };
      volver(); setTimeout(volver, 60); setTimeout(volver, 450);
    }
    return res;
  }
  function pintarYa() {
    if (!E.sesion) return pantallaLogin();
    var r = ruta();
    if (r === 'contactos') return vistaContactos();
    if (r === 'campanas') return vistaCampanas();
    if (r === 'semaforo') return vistaSemaforo();
    if (r === 'interesados') { location.replace('#seguimiento'); return; }
    if (r === 'seguimiento') return vistaSeguimiento();
    if (r === 'equipo') return vistaEquipo();
    if (r.indexOf('chat/') === 0) return vistaChats(decodeURIComponent(r.slice(5)));
    return vistaChats('');
  }

  // ---------- Marco (prospectador): perfil del doctor que llena Marco
  var TEMP = { caliente: '🔥 Caliente', tibio: '🌤️ Tibio', frio: '❄️ Frío' };
  function perfilMarco(c) { try { return c && c.perfil ? JSON.parse(c.perfil) : null; } catch (e) { return null; } }
  function tempIcono(c) { var p = perfilMarco(c); return p && TEMP[p.temperatura] ? ' ' + TEMP[p.temperatura].split(' ')[0] : ''; }
  function marcoResumen(c) {
    var p = perfilMarco(c); if (!p || !(p.resumen || p.temperatura)) return '';
    var datos = [p.especialidad, p.uso, p.metros, p.presupuesto, p.formaPago, p.cuando].filter(Boolean).join(' · ');
    // Una sola línea; al picarla se abre el resumen (se recuerda abierto o cerrado).
    return '<details class="ventana marco-resumen"' + (E.resumenAbierto ? ' open' : '') + '><summary><b>' + (TEMP[p.temperatura] || 'Marco') + '</b>' + (p.pausa ? ' · lo atiendes tú' : '') + ' · <u>' + (E.resumenAbierto ? 'ocultar' : 'ver resumen') + '</u></summary>' +
      (p.resumen ? '<div class="mr-texto">' + esc(p.resumen) + '</div>' : '') + (datos ? '<div class="mr-datos">' + esc(datos) + '</div>' : '') + (p.cita ? '<div class="mr-texto">📅 ' + esc(p.cita) + '</div>' : '') + '</details>';
  }
  document.addEventListener('toggle', function (e) {
    var d = e.target;
    if (!d.classList || !d.classList.contains('marco-resumen')) return;
    E.resumenAbierto = d.open;
    var u = d.querySelector('summary u'); if (u) u.textContent = d.open ? 'ocultar' : 'ver resumen';
  }, true);
  function fichaMarco(c) {
    var p = perfilMarco(c); if (!p) return '';
    var filas = [['Interés', TEMP[p.temperatura]], ['Uso', p.uso], ['Metros', p.metros], ['Presupuesto', p.presupuesto], ['Pago', p.formaPago], ['Para cuándo', p.cuando], ['Cita', p.cita]].filter(function (d) { return d[1]; });
    return '<span class="rotulo">Lo que sabe Marco</span><div class="ficha-datos">' + filas.map(function (d) { return '<div class="fila-dato"><span>' + d[0] + '</span><b>' + esc(d[1]) + '</b></div>'; }).join('') + '</div>' +
      (p.resumen ? '<p class="nota">' + esc(p.resumen) + '</p>' : '') +
      (p.pausa ? '<button class="boton-sec ancho" data-marco-retomar>Devolver chat a Marco</button>' : '');
  }

  // ---------- Perfiles: Marco (prospectador, ve todo) y cada asesor (ve solo sus doctores)
  var ASESORES = { 'mcdiego426@gmail.com': { id: 'diego', nombre: 'Diego McGregor', corto: 'Diego' }, 'betozepro@gmail.com': { id: 'humberto', nombre: 'Humberto Zepeda', corto: 'Humberto' } };
  var NOMBRE_ASESOR = { diego: 'Diego', humberto: 'Humberto' };
  function yo() { return ASESORES[String(E.sesion && E.sesion.correo || '').toLowerCase()] || null; }
  (function () { try { E.vistaPerfil = localStorage.getItem('sc_perfil') || 'marco'; } catch (e) { E.vistaPerfil = 'marco'; } })();
  function enMarco() { return E.vistaPerfil !== 'yo' || !yo(); }
  function asesorDe(c) { var p = perfilMarco(c); return p && p.asesor || ''; }
  function perfilBarra() {
    var y = yo(), m = E.marco;
    var on = !!(m && m.auto);
    var piloto = enMarco() ? '<button type="button" id="btnPiloto" role="switch" aria-checked="' + on + '" title="Marco contesta solo a los doctores" style="display:inline-flex;align-items:center;gap:8px;border:0;background:none;font:inherit;font-size:14px;font-weight:600;color:inherit;padding:4px 2px;cursor:pointer' + (m ? '' : ';opacity:.5') + '">✈️ Piloto' +
      '<span style="position:relative;display:inline-block;width:44px;height:26px;border-radius:13px;background:' + (on ? '#34C759' : '#C9D1CD') + ';transition:background .2s"><span style="position:absolute;top:3px;left:' + (on ? '21px' : '3px') + ';width:20px;height:20px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.3);transition:left .2s"></span></span></button>' : '';
    return '<div id="perfilBarra" class="chips' + (esCompu() ? ' claros' : '') + '" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0;padding:0">' +
      (y ? '<button type="button" class="chip' + (enMarco() ? ' activo' : '') + '" data-perfil="marco">🤖 Marco</button><button type="button" class="chip' + (enMarco() ? '' : ' activo') + '" data-perfil="yo">👤 ' + esc(y.corto || y.nombre) + '</button>' : '') +
      piloto + '</div>';
  }
  function enlazarPerfil() {
    app.querySelectorAll('[data-perfil]').forEach(function (b) { b.onclick = function () {
      E.vistaPerfil = b.getAttribute('data-perfil'); try { localStorage.setItem('sc_perfil', E.vistaPerfil); } catch (e) {}
      refrescarListaChats();
    }; });
    var bp = $('btnPiloto');
    if (bp) bp.onclick = function () {
      if (!E.marco || E.marcoGuardando) return;
      var antes = E.marco.auto; E.marco.auto = !antes; E.marcoGuardando = true; refrescarListaChats();   // cambia al instante
      api('marcoActivar', E.marco.auto).then(function (r) { E.marco.auto = r.auto; toast(r.auto ? 'Piloto automático encendido: Marco contesta solo' : 'Piloto automático apagado'); })
        .catch(function (e) { E.marco.auto = antes; toast(e.message, 'error'); })
        .then(function () { E.marcoGuardando = false; refrescarListaChats(); });
    };
  }
  // Guarda el estado de Marco (piloto prendido o apagado) sin borrar sus sugerencias.
  function ponerEstadoMarco(r) {
    var antes = E.marco || {};
    E.marco = r || {};
    E.marco.propuestas = antes.propuestas || {};
    E.marco.cargado = antes.cargado || 0;
  }
  function cargarEstadoMarco() {
    if (E.marcoPedido || DEMO) return; E.marcoPedido = true;
    api('marcoEstado').then(function (r) { ponerEstadoMarco(r); refrescarListaChats(); }).catch(function () { E.marcoPedido = false; });
  }

  // ================================================================== CHATS
  // 16 dic: doctores que llegaron por la campaña de correo (el cerebro les pone "Origen: correo" en las notas).
  function esCorreo(c) { return /Origen: correo/i.test(String((c && c.notas) || '')); }
  function filaChatBase(c, sel) {
    var nueva = Number(c.sinLeer) > 0;
    return '<a class="fila' + (sel ? ' sel' : '') + (nueva ? ' nueva' : '') + '" href="#chat/' + esc(c.telefono) + '" data-tel="' + esc(c.telefono) + '">' + avatar(c) +
      '<div class="fila-info"><div class="fila-arriba"><span class="nombre">' + esc(nombreDe(c)) + tempIcono(c) + '</span><span class="hora">' + esc(horaCorta(c.ultimaHora)) + '</span></div>' +
      '<div class="fila-abajo"><span class="ultimo">' + esc(c.ultimoMsg) + '</span>' + (nueva ? '<span class="contador">' + Number(c.sinLeer) + '</span>' : '') + '</div>' +
      '<span class="etapa t-' + esc(c.etapa) + '">' + (esCorreo(c) ? '📧 Correo · ' : '') + esc(c.etapa) + (c.especialidad ? ' · ' + esc(c.especialidad) : '') + (enMarco() && asesorDe(c) ? ' · 👤 ' + esc(NOMBRE_ASESOR[asesorDe(c)] || '') : '') + '</span>' +
      (E.marco.propuestas[c.telefono] ? '<span class="marco-pill">Marco sugiere</span>' : '') + '</div></a>';
  }
  function chatsFiltrados() {
    var q = sinAcentos(E.buscaChat);
    var mio = enMarco() ? null : yo().id;
    return E.chats.filter(function (c) {
      if (mio && asesorDe(c) !== mio) return false;
      if (E.filtroChat === 'Sin leer' && !(Number(c.sinLeer) > 0)) return false;
      if (E.filtroChat === 'Interesados' && ['Interesado', 'Llamada pendiente', 'Cita'].indexOf(c.etapa) < 0) return false; // 21 dic: también los que piden llamada y los que tienen cita
      if (E.filtroChat === '📧 Correo' && !esCorreo(c)) return false;
      if (q && sinAcentos(nombreDe(c) + ' ' + c.especialidad + ' ' + c.telefono).indexOf(q) === -1) return false;
      return true;
    });
  }
  function esqueletoLista(n) {
    var s = ''; for (var i = 0; i < n; i++) s += '<div class="fila esqueleto"><div class="avatar"></div><div class="fila-info"><span class="linea l1"></span><span class="linea l2"></span></div></div>';
    return s;
  }
  // Al acercarte al final de la lista de chats, se agregan 100 más.
  var cargandoMasChats = false;
  document.addEventListener('scroll', function (e) {
    var l = e.target;
    if (cargandoMasChats || !l || l.id !== 'listaChats' || !$('masChats')) return;
    if (l.scrollHeight - l.scrollTop - l.clientHeight > 1200) return;
    cargandoMasChats = true;
    requestAnimationFrame(function () {
      E.mostrarChats = Math.max(E.mostrarChats || 60, 60) + 100;
      var st = l.scrollTop; l.innerHTML = listaChatsHtml(); l.scrollTop = st;
      cargandoMasChats = false;
    });
  }, true);
  function listaChatsHtml() {
    if (!E.listos.chats && !E.chats.length) return esqueletoLista(7);
    var l = chatsFiltrados();
    if (l.length) {
      // Se dibujan por partes (como WhatsApp): primero 60 y más conforme bajas. Antes se dibujaban todos (más de 1,000) cada vez.
      var n = Math.max(E.mostrarChats || 60, 60), vis = l.slice(0, n);
      return vis.map(function (c) { return filaChat(c, c.telefono === E.telSel); }).join('') + (l.length > n ? '<div class="mas" id="masChats">Cargando más chats…</div>' : '');
    }
    if (E.buscaChat) return '<p class="vacio">No hay chats con «' + esc(E.buscaChat) + '».<br><a href="#contactos" data-buscar-contacto style="color:var(--verde);font-weight:600">Buscarlo en Contactos →</a></p>';
    if (E.filtroChat !== 'Todos') return '<p class="vacio">No hay chats con ese filtro.</p>';
    if (!enMarco()) return '<p class="vacio">Todavía no tienes doctores asignados.<br>Marco te los pasa cuando agendan cita contigo.</p>';
    return '<p class="vacio">Todavía no hay chats.<br>Cuando mandes un lote o un doctor te escriba, aparecerá aquí.</p>';
  }
  // "Buscarlo en Contactos": lleva lo que escribiste al buscador de Contactos.
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-buscar-contacto]')) { E.buscaContacto = E.buscaChat; E.filtroEtapa = ''; } }, true);
  function chipsChat(oscuro) {
    var mio = enMarco() ? null : yo().id;
    var sinLeer = E.chats.filter(function (c) { return Number(c.sinLeer) > 0 && (!mio || asesorDe(c) === mio); }).length;
    return '<div class="chips' + (oscuro ? '' : ' claros') + '" id="chipsChat">' + ['Todos', 'Sin leer', 'Interesados', '📧 Correo'].map(function (f) {
      return '<button class="chip' + (E.filtroChat === f ? ' activo' : '') + '" data-filtro="' + f + '">' + f + (f === 'Sin leer' && sinLeer ? ' · ' + sinLeer : '') + '</button>';
    }).join('') + '</div>';
  }
  function refrescarListaChats() {
    var l = $('listaChats'); if (l) l.innerHTML = listaChatsHtml();
    var ch = $('chipsChat'); if (ch) { var oscuro = !ch.classList.contains('claros'); ch.outerHTML = chipsChat(oscuro); enlazarChips(); }
    var pb = $('perfilBarra'); if (pb) { pb.outerHTML = perfilBarra(); enlazarPerfil(); }
    var tb = app.querySelector('.tabs'); if (tb) tb.outerHTML = tabs();
    var nv = app.querySelector('.nav-escritorio'); if (nv) { var nb = document.createElement('div'); nb.innerHTML = barraEscritorio(); nv.outerHTML = nb.querySelector('.nav-escritorio').outerHTML; }
    actualizarTitulo();
  }
  function enlazarChips() {
    app.querySelectorAll('[data-filtro]').forEach(function (b) { b.onclick = function () { E.filtroChat = b.getAttribute('data-filtro'); refrescarListaChats(); }; });
  }

  function vistaChats(tel) {
    var compu = esCompu();
    var antes = E.telSel;
    E.telSel = tel;
    // Si ya está pintada la estructura correcta, solo cambiamos lo necesario (no se reconstruye toda la pantalla).
    var clave = compu ? 'chats-compu' : (tel ? 'conv-cel' : 'chats-cel');
    if (!compu && E.vista === 'chats-cel' && tel) { var lc = $('listaChats'); E.scrollLista = lc ? lc.scrollTop : 0; E.vengoDeLista = true; E.vengoDeContactos = false; }
    // Si abriste al doctor desde Contactos, "Volver" regresa a Contactos (con tu búsqueda y en el mismo lugar).
    if (!compu && E.vista === 'contactos-cel' && tel) { var lcc = $('listaC'); E.scrollContactos = lcc ? lcc.scrollTop : 0; E.vengoDeContactos = true; E.vengoDeLista = false; }
    if (!compu && !tel) { E.vengoDeLista = false; E.vengoDeContactos = false; }
    if (E.vista !== clave) {
      E.vista = clave;
      if (compu) {
        app.innerHTML = barraEscritorio() +
          '<div class="marco"><section class="panel panel-lista"><div class="lista-cab">' + perfilBarra() + '<label class="oculto" for="buscaChat">Buscar chat</label><input id="buscaChat" class="buscar borde" type="search" placeholder="Buscar chat" value="' + esc(E.buscaChat) + '">' + chipsChat(false) + '</div><div class="contenido" id="listaChats"></div></section>' +
          '<section class="panel panel-conv" id="panelConv"></section>' +
          '<aside class="panel panel-ficha" id="panelFicha"></aside></div>';
      } else if (tel) {
        app.innerHTML = '<div class="conv entra" id="panelConv"></div>';
      } else {
        app.innerHTML = '<header class="barra"><div class="barra-fila"><h1>Space Chat' + (DEMO ? ' <span class="badge demo">Demo</span>' : '') + '</h1><div class="barra-der"><button class="icono-btn" data-accion="marco" aria-label="Pedirle a Marco que revise" title="Pedirle a Marco que revise">' + ICON.marco + '</button><button class="icono-btn" data-accion="notif" aria-label="Activar notificaciones">' + ICON.campana + '</button><button class="icono-btn" data-accion="salir" aria-label="Cerrar sesión">' + ICON.salir + '</button></div></div>' +
          perfilBarra() + '<label class="oculto" for="buscaChat">Buscar chat</label><input id="buscaChat" class="buscar" type="search" placeholder="Buscar chat" value="' + esc(E.buscaChat) + '">' + chipsChat(true) + '</header>' +
          '<div class="contenido blanco" id="listaChats"></div>' + tabs();
      }
      enlazarComunes();
      var bc = $('buscaChat');
      if (bc) bc.oninput = function () { E.buscaChat = bc.value; var l = $('listaChats'); if (l) l.innerHTML = listaChatsHtml(); };
      enlazarChips();
      enlazarPerfil();
    }
    cargarEstadoMarco();
    var l = $('listaChats');
    if (l) {
      l.innerHTML = listaChatsHtml();
      if (!compu && !tel && E.scrollLista) { l.scrollTop = E.scrollLista; }
      if (!compu && !tel) activarJalarParaActualizar(l);
      if (compu && antes !== tel) { var s = l.querySelector('.fila.sel'); if (s && s.scrollIntoViewIfNeeded) s.scrollIntoViewIfNeeded(false); }
    }
    actualizarTitulo();
    if (tel) {
      if (antes !== tel || !$('mensajes')) pintarConv(true);
    } else if (compu) {
      $('panelConv').innerHTML = '<div class="vacio grande">' + ICON.chat + '<p>Elige un chat de la lista.</p></div>';
      $('panelFicha').innerHTML = '<span class="rotulo">Ficha</span><p class="nota">Elige un chat para ver la ficha del doctor.</p>';
    }
    sincronizar();
    cargarMarco();
  }

  // Trae del cerebro, en UNA sola llamada, la lista de chats y la conversación abierta.
  var sincronizando = null, telEnCurso = null;
  function sincronizar() {
    if (!E.sesion) return Promise.resolve();
    var tel = E.telSel;
    // Si ya hay una actualización en curso para el mismo chat, espera a esa; si abriste otro chat, no lo hace esperar.
    if (sincronizando && telEnCurso === tel) { sincronizar.pendiente = true; return sincronizando; }
    telEnCurso = tel;
    var esta = api('sincronizar', tel || '').then(function (d) {
      var cambioLista = !d.__igual && firma(d.chats) !== firma(E.chats);
      E.chats = d.chats || []; E.listos.chats = true;
      if (d.conv && d.conv.contacto) {
        var previo = E.convs[tel];
        var pendientes = previo ? previo.mensajes.filter(function (m) { return m._tmp && m.estado !== 'enviado'; }) : [];
        d.conv.mensajes = d.conv.mensajes.concat(pendientes);
        d.conv._t = Date.now();
        var cambioConv = !previo || firma(previo.mensajes) !== firma(d.conv.mensajes) || firma(previo.contacto) !== firma(d.conv.contacto);
        E.convs[tel] = d.conv;
        if (cambioConv && E.telSel === tel) pintarConv(false);
        // El chat abierto ya está leído.
        E.chats.forEach(function (c) { if (c.telefono === tel) c.sinLeer = 0; });
      } else if (tel && E.telSel === tel && !E.convs[tel]) {
        pintarConv(false, 'No encontré este contacto.');
      }
      if (cambioLista) refrescarListaChats(); else actualizarTitulo();
      guardarCache();
      precargar();
    }).catch(function (e) {
      if (!E.chats.length) { var l = $('listaChats'); if (l) l.innerHTML = '<p class="vacio">' + esc(e.message) + '<br><button class="boton-sec" id="reintentar" style="margin-top:12px">Reintentar</button></p>'; var r = $('reintentar'); if (r) r.onclick = sincronizar; }
      else toast(e.message, 'error');
    }).then(function () {
      if (sincronizando === esta) { sincronizando = null; telEnCurso = null; }
      if (sincronizar.pendiente) { sincronizar.pendiente = false; sincronizar(); }
    });
    sincronizando = esta;
    return esta;
  }

  // Baja por detrás las conversaciones de los chats más recientes para que abran al instante (sin marcarlas como leídas).
  var precargando = false;
  function precargar() {
    if (precargando) return;
    var faltan = E.chats.slice(0, 15).filter(function (c) {
      var cv = E.convs[c.telefono];
      return !cv || (cv.contacto && cv.contacto.ultimaHora !== c.ultimaHora);
    }).map(function (c) { return c.telefono; });
    if (!faltan.length) return;
    precargando = true;
    (function siguiente() {
      var tel = faltan.shift();
      if (!tel || !E.sesion) { precargando = false; guardarCache(); return; }
      api('conversacion', tel, true).then(function (cv) {
        if (cv && cv.contacto && tel !== E.telSel) { cv._t = Date.now() - 1; E.convs[tel] = cv; }
      }).catch(function () {}).then(siguiente);
    })();
  }

  function contactoDe(tel) {
    var cv = E.convs[tel];
    if (cv && cv.contacto) return cv.contacto;
    for (var i = 0; i < E.chats.length; i++) if (E.chats[i].telefono === tel) return E.chats[i];
    for (var j = 0; j < E.contactos.length; j++) if (E.contactos[j].telefono === tel) return E.contactos[j];
    return null;
  }

  // ---------- Fotos, audios, documentos, ubicación y contactos dentro del chat
  var TIPOS_MEDIO = { image: 'foto', sticker: 'foto', audio: 'audio', document: 'doc', video: 'doc', location: 'ubicacion', contacts: 'contacto' };
  function esMedio(m) { return !!TIPOS_MEDIO[m.tipo]; }
  function medioHtml(m) {
    var t = TIPOS_MEDIO[m.tipo]; if (!t) return '';
    var a = m.archivo || {};
    if (a.error) return '<div class="medio doc"><span class="medio-ic">' + ICON.documento + '</span><span class="medio-nombre">No se pudo bajar el archivo</span></div>';
    if (t === 'foto') {
      var src = m.local || (a.id && E.medios[a.id] && E.medios[a.id].url) || '';
      return '<button type="button" class="medio foto" data-arch="' + esc(a.id || '') + '">' + (src ? '<img src="' + src + '" alt="Foto">' : '<span class="medio-cargando"></span>') + '</button>';
    }
    if (t === 'audio') {
      var au = m.local || (a.id && E.medios[a.id] && E.medios[a.id].url) || '';
      return au ? '<audio class="medio-audio" controls src="' + au + '"></audio>'
        : '<button type="button" class="medio audio" data-arch="' + esc(a.id || '') + '" data-abrir="audio"><span class="medio-play">' + ICON.play + '</span><span class="medio-nombre">Audio · toca para escuchar</span></button>';
    }
    if (t === 'doc') {
      return '<button type="button" class="medio doc" data-arch="' + esc(a.id || '') + '" data-abrir="doc"><span class="medio-ic">' + ICON.documento + '</span><span class="medio-nombre">' + esc(a.nombre || (m.tipo === 'video' ? 'Video' : 'Documento')) + '</span></button>';
    }
    if (t === 'ubicacion') {
      var q = encodeURIComponent(a.lat + ',' + a.lng);
      return '<a class="medio ubic" href="https://www.google.com/maps/search/?api=1&query=' + q + '" target="_blank" rel="noopener"><span class="medio-ic">' + ICON.ubicacion + '</span><span class="medio-textos"><b>' + esc(a.nombre || 'Ubicación') + '</b>' + (a.direccion ? '<small>' + esc(a.direccion) + '</small>' : '') + '<span>Abrir en Mapas</span></span></a>';
    }
    if (t === 'contacto') {
      return '<a class="medio contacto" href="tel:' + esc(a.tel || '') + '"><span class="medio-ic">' + ICON.contacto + '</span><span class="medio-textos"><b>' + esc(a.nombre || 'Contacto') + '</b><span>' + esc(a.tel || '') + '</span></span></a>';
    }
    return '';
  }
  // Los archivos se piden al cerebro una sola vez y se guardan mientras la app está abierta.
  function obtenerMedio(id) {
    if (!E.medios[id]) {
      E.medios[id] = { promesa: api('archivo', id).then(function (r) {
        var bin = atob(r.base64), arr = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        var url = URL.createObjectURL(new Blob([arr], { type: r.mime }));
        E.medios[id].url = url; E.medios[id].nombre = r.nombre; E.medios[id].mime = r.mime;
        return E.medios[id];
      }).catch(function (e) { delete E.medios[id]; throw e; }) };
    }
    return E.medios[id].promesa;
  }
  function cargarMedios() {
    app.querySelectorAll('.medio.foto[data-arch]').forEach(function (b) {
      var id = b.getAttribute('data-arch');
      if (!id || b.querySelector('img')) return;
      obtenerMedio(id).then(function (r) {
        var mm = $('mensajes'), alFinal = mm && mm.scrollHeight - mm.scrollTop - mm.clientHeight < 80;
        b.innerHTML = '<img src="' + r.url + '" alt="Foto">';
        b.querySelector('img').onload = function () { if (alFinal && mm) mm.scrollTop = mm.scrollHeight; };
      }).catch(function () { b.innerHTML = '<span class="medio-nombre">No se pudo cargar la foto</span>'; });
    });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.medio[data-arch]');
    if (!b) return;
    var id = b.getAttribute('data-arch'), que = b.getAttribute('data-abrir');
    if (b.classList.contains('foto')) {
      var img = b.querySelector('img'); if (!img) return;
      var v = document.createElement('div'); v.className = 'visor'; v.innerHTML = '<img src="' + img.src + '" alt="Foto"><button class="visor-cerrar" aria-label="Cerrar">✕</button>';
      v.onclick = function () { v.remove(); }; document.body.appendChild(v); return;
    }
    if (!id) return;
    var nom = b.querySelector('.medio-nombre'), antes = nom && nom.textContent;
    if (nom) nom.textContent = 'Cargando…';
    obtenerMedio(id).then(function (r) {
      if (que === 'audio') { b.outerHTML = '<audio class="medio-audio" controls autoplay src="' + r.url + '"></audio>'; return; }
      if (nom) nom.textContent = antes;
      var a = document.createElement('a'); a.href = r.url; a.target = '_blank'; a.rel = 'noopener'; a.download = r.nombre || 'archivo';
      document.body.appendChild(a); a.click(); a.remove();
    }).catch(function (err) { if (nom) nom.textContent = antes; toast('No se pudo abrir: ' + err.message, 'error'); });
  });

  // Texto completo de la plantilla aprobada (en la hoja solo se guarda "Plantilla de primer contacto").
  var TEXTO_PLANTILLA = 'Dr(a). {apellido}:\n\nEspero que se encuentre bien. Le escribo en nombre de Alto Espacio, colaborador de MÉDICA COUNTRY, un nuevo desarrollo médico en la colonia Country Club de Guadalajara. Le invitamos a unirse a nuestra lista de preventa fase 0.\n\nMÉDICA COUNTRY, desarrollado por GRUPO OPERA y GRUPO INVERTI grupos responsables de Médica Acueducto, tendrá 15 niveles de consultorios y clínicas especializadas, sanitarios, elevadores y recepción en cada piso. Comedor, cafetería, laboratorio, gimnasio y valet parking para profesionales de la salud y 6 niveles de estacionamiento.\n\nLa entrega es en diciembre de 2029. Tenemos promociones como meses sin intereses, crédito interno y las mensualidades más bajas. Enganche desde el 10%, 20% en mensualidades durante obra y 70% contra entrega, opción de crédito bancario preferencial. Unidades con vista panorámica desde $1,182,067.00, apartado con solo $50,000.00, reembolsables.\n\nQuedo a su disposición para brindarle más información.\n\nMarco Smith\nAlto Espacio';
  function textoPlantilla(m, c) {
    var t = m.texto || '';
    if (!t || /^Plantilla de primer contacto$/i.test(t) || /…$/.test(t)) t = TEXTO_PLANTILLA.replace('{apellido}', (c && c.apellido) || '');
    return t;
  }
  // ---------- Canales: WhatsApp, Instagram y Correo (cada uno con su pestaña dentro del chat)
  function canalDe(m) { return m.tipo === 'correo' ? 'correo' : m.tipo === 'instagram' ? 'instagram' : 'wa'; }
  function canalActual(tel) { E.canales = E.canales || {}; return E.canales[tel] || 'wa'; }
  function igLink(h) { h = String(h || '').trim().replace(/^@/, ''); return h ? 'https://www.instagram.com/' + encodeURIComponent(h) + '/' : ''; }
  function pestanasCanal(c, cv) {
    var act = canalActual(c.telefono), n = { wa: 0, instagram: 0, correo: 0 };
    ((cv && cv.mensajes) || []).forEach(function (m) { n[canalDe(m)]++; });
    return '<div class="canales" id="canales">' + [['wa', 'WhatsApp'], ['instagram', 'Instagram'], ['correo', 'Correo']].map(function (k) {
      return '<button type="button" class="canal c-' + k[0] + (act === k[0] ? ' activo' : '') + '" data-canal="' + k[0] + '">' + k[1] + (n[k[0]] ? ' <span class="canal-n">' + n[k[0]] + '</span>' : '') + '</button>';
    }).join('') + '</div>';
  }
  function datosCorreo(m) { var a = leerArch(m.archivo); return a || {}; }
  function leerArch(a) { if (!a) return null; if (typeof a === 'object') return a; try { return JSON.parse(a); } catch (e) { return null; } }
  function burbujas(mensajes, c) {
    var html = '', ultimoDia = '';
    mensajes.forEach(function (m, i) {
      var mi = m._idx != null ? m._idx : i;
      var d = dia(m.hora);
      if (d !== ultimoDia) { html += '<div class="aviso-centro">' + esc(d) + '</div>'; ultimoDia = d; }
      if (m.direccion === 'salida') {
        var est = m.estado, vista;
        if (est === 'pendiente') vista = '<span class="estado reloj">' + ICON.reloj + '</span>';
        else if (est === 'error') vista = '';
        else if (est === 'read') vista = '<span class="estado leido">' + CHECK2 + '</span>';
        else if (est === 'delivered') vista = '<span class="estado">' + CHECK2 + '</span>';
        else if (est === 'failed') vista = '<span class="estado fallo">No se entregó</span>';
        else vista = '<span class="estado">' + CHECK1 + '</span>';
        if (m.tipo === 'correo' || m.tipo === 'instagram') {
          var dc = m.tipo === 'correo' ? datosCorreo(m) : {};
          html += '<div data-m="' + mi + '" class="globo salida canal-' + m.tipo + (est === 'pendiente' ? ' pendiente' : '') + (est === 'error' ? ' con-error' : '') + '">' +
            (m.tipo === 'correo' ? '<span class="marca">✉️ ' + esc(dc.asunto || 'Correo') + '</span><span class="txt plegado">' + esc(m.texto) + '</span>' + (String(m.texto || '').length > 280 ? '<button type="button" class="ver-plantilla">Ver correo completo</button>' : '') : '<span class="txt">' + esc(m.texto) + '</span>') +
            '<span class="meta">' + hora(m.hora) + ' ' + (est === 'pendiente' ? vista : est === 'error' ? '' : '<span class="estado">' + CHECK1 + '</span>') + '</span></div>' +
            (est === 'error' ? (m._reenviar ? '<button class="reintentar-msg" data-i="' + mi + '">No se envió · ' + esc(m.error || '') + ' <b>Reintentar</b></button>' : '<div class="aviso-centro">No se envió: ' + esc(m.error || '') + '</div>') : '');
          return;
        }
        html += '<div data-m="' + mi + '" class="globo salida' + (esMedio(m) ? ' con-medio' : '') + (est === 'pendiente' ? ' pendiente' : '') + (est === 'error' ? ' con-error' : '') + '">' +
          (m.tipo === 'plantilla'
            ? '<span class="marca">' + (/Espero que se encuentre bien/.test(textoPlantilla(m, c)) ? 'Plantilla · primer contacto' : 'Plantilla') + '</span><span class="txt plegado">' + esc(textoPlantilla(m, c)) + '</span><button type="button" class="ver-plantilla">Ver mensaje completo</button>'
            : medioHtml(m) + (m.texto && m.tipo !== 'location' && m.tipo !== 'contacts' ? '<span class="txt">' + esc(m.texto) + '</span>' : '')) +
          '<span class="meta">' + hora(m.hora) + ' ' + vista + '</span></div>' +
          (est === 'error' ? '<button class="reintentar-msg" data-i="' + (m._idx != null ? m._idx : i) + '">No se envió · ' + esc(m.error || '') + ' <b>Reintentar</b></button>' : '');
      } else {
        if (m.tipo === 'correo') {
          var de = datosCorreo(m);
          html += '<div data-m="' + mi + '" class="globo entrada canal-correo"><span class="marca">✉️ ' + esc(de.asunto || 'Correo') + '</span><span class="txt plegado">' + esc(m.texto) + '</span>' + (String(m.texto || '').length > 280 ? '<button type="button" class="ver-plantilla">Ver correo completo</button>' : '') + '<span class="meta">' + hora(m.hora) + '</span></div>';
          return;
        }
        html += '<div data-m="' + mi + '" class="globo entrada' + (m.tipo === 'instagram' ? ' canal-instagram' : '') + (esMedio(m) ? ' con-medio' : '') + '">' + (m.tipo === 'button' || m.tipo === 'interactive' ? '<span class="marca">Tocó el botón</span>' : '') + medioHtml(m) + (m.texto && m.tipo !== 'location' && m.tipo !== 'contacts' ? '<span class="txt">' + esc(m.texto) + '</span>' : '') + '<span class="meta">' + hora(m.hora) + '</span></div>';
      }
    });
    return html;
  }

  /** Pinta la conversación. "inicial" = recién abierta: se arma toda la pantalla con lo que haya en memoria. */
  function pintarConvBase(inicial, error) {
    var tel = E.telSel, panel = $('panelConv');
    if (!panel || !tel) return;
    var cv = E.convs[tel], c = contactoDe(tel);
    if (!c) {
      panel.innerHTML = '<header class="conv-barra"><a class="icono-btn volver" href="#chats" aria-label="Volver">' + ICON.atras + '</a><div class="conv-nombre">Cargando…</div></header>' +
        '<div class="mensajes">' + (error ? '<p class="vacio">' + esc(error) + '</p>' : '<div class="cargando-msgs"><span></span><span></span><span></span></div>') + '</div>';
      return;
    }
    var m = $('mensajes');
    var cercaDelFinal = m ? (m.scrollHeight - m.scrollTop - m.clientHeight < 120) : true;
    var sub = [c.especialidad, c.ciudad].filter(Boolean).join(' · ') || telBonito(c.telefono);
    var resto = c.ventanaHasta ? restante(c.ventanaHasta) : null;
    var canal = canalActual(tel);
    var puede, aviso, ph;
    if (canal === 'correo') {
      puede = !!c.correo && c.etapa !== 'BAJA';
      aviso = c.etapa === 'BAJA' ? '<div class="ventana cerrada">Pidió BAJA: no se le puede volver a escribir.</div>'
        : c.correo ? '<div class="ventana v-correo"><span>✉️ Correo: <b>' + esc(c.correo) + '</b></span></div>'
          : '<div class="ventana cerrada">Este doctor no tiene correo registrado.</div>';
      ph = puede ? 'Escribe el correo' : (c.etapa === 'BAJA' ? 'Pidió BAJA' : 'Sin correo registrado');
    } else if (canal === 'instagram') {
      puede = false;
      aviso = c.instagram
        ? '<div class="ventana v-instagram"><span>Escríbele desde la app de Instagram con @altoespacio: <a href="' + esc(igLink(c.instagram)) + '" target="_blank" rel="noopener"><b>' + esc(c.instagram) + '</b></a>. Sus mensajes aparecerán aquí cuando conectemos Instagram.</span></div>'
        : '<div class="ventana cerrada">Este doctor no tiene Instagram registrado.</div>';
      ph = 'Se contesta desde Instagram';
    } else {
      puede = !!resto && c.etapa !== 'BAJA';
      aviso = c.etapa === 'BAJA'
        ? '<div class="ventana cerrada">Pidió BAJA: no se le puede volver a escribir.</div>'
        : resto ? '<div class="ventana">' + ICON.reloj + '<span><b>Puedes escribirle libre</b> por ' + resto + '</span></div>'
          : (cv ? (cv.mensajes.some(function (x) { return x.direccion === 'entrada' && canalDe(x) === 'wa'; })
            ? '<div class="ventana cerrada">Pasaron más de 24 h desde su último mensaje: solo se puede mandar plantilla.</div>'
            : '<div class="ventana cerrada">' + (cv.mensajes.some(function (x) { return canalDe(x) === 'wa'; }) ? 'Todavía no te ha contestado' : 'Todavía no le has escrito') + ': por WhatsApp solo se le puede mandar plantilla.</div>' + (puedePlantilla(c, cv) ? '<button type="button" class="boton" id="btnPlantilla" style="display:block;width:calc(100% - 16px);margin:6px 8px;height:42px;font-size:15px">📨 Mandarle la plantilla</button>' : '')) : '');
      ph = puede ? 'Escribe un mensaje' : (c.etapa === 'BAJA' ? 'Pidió BAJA' : 'Solo con plantilla');
    }
    aviso += marcoResumen(c);
    var delCanal = cv ? cv.mensajes.filter(function (x, k) { x._idx = k; return canalDe(x) === canal; }) : [];
    var vacioTxt = canal === 'correo' ? 'Sin correos todavía.' : canal === 'instagram' ? 'Sin mensajes de Instagram todavía.' : 'Sin mensajes todavía.';
    var cuerpoMsgs = cv ? (delCanal.length ? burbujas(delCanal, c) : '<p class="vacio">' + vacioTxt + '</p>')
      : '<div class="cargando-msgs"><span></span><span></span><span></span></div>';

    if (inicial || !$('formMsg')) {
      panel.innerHTML =
        '<div class="conv-arriba"><header class="conv-barra"><a class="icono-btn volver" href="#chats" aria-label="Volver a chats">' + ICON.atras + '</a>' +
        '<button class="conv-quien" id="verFicha" aria-label="Ver ficha">' + avatar(c, 'chico') +
        '<span class="conv-textos"><span class="conv-nombre" id="convNombre">' + esc(nombreDe(c)) + '</span><span class="conv-sub" id="convSub">' + esc(sub) + '</span></span></button>' +
        '<button class="icono-btn" id="verFicha2" aria-label="Ver ficha">' + ICON.info + '</button></header>' +
        '<div class="conv-cab-escritorio solo-escritorio"><div class="conv-cab-quien">' + avatar(c, 'chico') + '<div><div class="cab-nombre" id="cabNombre">' + esc(nombreDe(c)) + '</div><div class="nota" id="cabSub">' + esc(sub) + '</div></div></div><div class="cab-der"><button class="badge e-' + esc(c.etapa) + ' badge-btn" id="cabEtapa" title="Cambiar etapa">' + esc(c.etapa) + ' ▾</button><button class="icono-btn oscuro ficha-btn" id="verFicha3" aria-label="Ver ficha" title="Ver ficha">' + ICON.info + '</button></div></div>' +
        pestanasCanal(c, cv) + '<div id="avisoVentana">' + aviso + '</div></div>' +
        '<div class="mensajes" id="mensajes">' + cuerpoMsgs + '</div>' +
        '<form class="redactar canal-' + canal + '" id="formMsg" autocomplete="off"><div class="marco-barra" style="display:flex;justify-content:flex-start;padding:0 4px 6px"><button type="button" class="boton-sec chico-btn" id="btnMarco" style="font-size:13px;padding:6px 12px"' + (puede ? '' : ' disabled') + '>✨ Sugerir respuesta (Marco)</button></div><div class="escribir">' +
        '<button type="button" class="extra-btn" id="btnMas" aria-label="Adjuntar"' + (puede ? '' : ' disabled') + '>' + ICON.mas + '</button>' +
        '<label class="oculto" for="msg">Escribe un mensaje</label><textarea id="msg" rows="1" placeholder="' + ph + '"' + (puede ? '' : ' disabled') + '></textarea>' +
        '<button type="button" class="extra-btn solo-cel" id="btnCamara" aria-label="Cámara"' + (puede ? '' : ' disabled') + '>' + ICON.camara + '</button>' +
        '<button type="button" class="extra-btn micro" id="btnMicro" aria-label="Grabar audio"' + (puede ? '' : ' disabled') + '>' + ICON.micro + '</button>' +
        '<button class="enviar" id="btnEnviar" aria-label="Enviar"' + (puede ? '' : ' disabled') + '>' + ICON.mandar + '</button></div></form>';
      enlazarConv();
      medirConv(panel);
      var mm = $('mensajes'); mm._html = cuerpoMsgs; mm.scrollTop = mm.scrollHeight;
    } else {
      $('avisoVentana').innerHTML = aviso;
      var cn = $('canales'); if (cn) { cn.outerHTML = pestanasCanal(c, cv); enlazarCanales(); }
      $('formMsg').className = 'redactar canal-' + canal;
      ['convNombre', 'cabNombre'].forEach(function (id) { var x = $(id); if (x) x.textContent = nombreDe(c); });
      ['convSub', 'cabSub'].forEach(function (id) { var x = $(id); if (x) x.textContent = sub; });
      var ce = $('cabEtapa'); if (ce) { ce.className = 'badge e-' + c.etapa + ' badge-btn'; ce.textContent = c.etapa + ' ▾'; }
      if (ponerMensajes(m, cuerpoMsgs) && cercaDelFinal) m.scrollTop = m.scrollHeight;
      var inp = $('msg'), btn = $('btnEnviar');
      inp.disabled = !puede; btn.disabled = !puede || !inp.value.trim();
      ['btnMas', 'btnCamara', 'btnMicro', 'btnMarco'].forEach(function (id) { var x = $(id); if (x) x.disabled = !puede; });
      inp.placeholder = ph;
    }
    var bpl = $('btnPlantilla'); if (bpl) bpl.onclick = function () { elegirPlantillaPara(tel); };
    enlazarReintentos();
    cargarMedios();
    pintarFicha(c);
  }

  // Cambia los mensajes en pantalla solo si hay algo distinto. Conserva lo que estabas viendo:
  // la plantilla abierta ("Ver mensaje completo") y el audio que estés escuchando.
  function ponerMensajes(m, html) {
    if (m._html === html) return false;
    var abiertas = [], sonando = [];
    m.querySelectorAll('.globo.abierta[data-m]').forEach(function (g) { abiertas.push(g.getAttribute('data-m')); });
    m.querySelectorAll('audio').forEach(function (a) { var g = a.closest('.globo[data-m]'); if (g && !a.paused) sonando.push([g.getAttribute('data-m'), a]); });
    m.innerHTML = html; m._html = html;
    abiertas.forEach(function (k) {
      var g = m.querySelector('.globo[data-m="' + k + '"]'); if (!g) return;
      g.classList.add('abierta');
      var b = g.querySelector('.ver-plantilla'); if (b) { b.setAttribute('data-t', b.textContent); b.textContent = 'Ver menos'; }
    });
    sonando.forEach(function (x) {
      var g = m.querySelector('.globo[data-m="' + x[0] + '"]'), nuevo = g && g.querySelector('audio, .medio.audio');
      if (nuevo) nuevo.replaceWith(x[1]);
    });
    return true;
  }

  // En el celular, el encabezado y la barra de escribir flotan sobre los mensajes (como WhatsApp):
  // se mide cuánto ocupan para que el primer y el último mensaje no queden tapados.
  function medirConv(panel) {
    if (!window.ResizeObserver) return;
    var arriba = panel.querySelector('.conv-arriba'), abajo = panel.querySelector('.redactar'), mm = $('mensajes');
    var ro = new ResizeObserver(function () {
      var alFinal = mm.scrollHeight - mm.scrollTop - mm.clientHeight < 60;
      panel.style.setProperty('--arriba', arriba.offsetHeight + 'px');
      panel.style.setProperty('--abajo', abajo.offsetHeight + 'px');
      if (alFinal) mm.scrollTop = mm.scrollHeight;
    });
    ro.observe(arriba); ro.observe(abajo);
  }

  function volverALista(ev) {
    if (ev) ev.preventDefault();
    if (E.vengoDeLista || E.vengoDeContactos) history.back(); else ir('chats');
  }
  function enlazarCanales() {
    app.querySelectorAll('[data-canal]').forEach(function (b) {
      b.onclick = function () {
        E.canales = E.canales || {}; E.canales[E.telSel] = b.getAttribute('data-canal');
        pintarConv(true);
      };
    });
  }
  function enlazarConv() {
    enlazarCanales();
    var inp = $('msg'), btn = $('btnEnviar');
    app.querySelectorAll('.volver').forEach(function (a) { a.onclick = volverALista; });
    // Lo que escribes se guarda por chat y por pestaña (WhatsApp / Correo), como en WhatsApp.
    function claveBorrador() { return E.telSel + '|' + canalActual(E.telSel); }
    function ajustar() {
      if (!inp.disabled) { E.borradores = E.borradores || {}; if (inp.value) E.borradores[claveBorrador()] = inp.value; else delete E.borradores[claveBorrador()]; }
      inp.style.height = 'auto'; inp.style.height = Math.min(inp.scrollHeight, 120) + 'px'; btn.disabled = inp.disabled || !inp.value.trim();
      // Como WhatsApp: con texto se ve el botón de enviar; sin texto, cámara y micrófono.
      inp.parentNode.classList.toggle('con-texto', !!inp.value.trim());
    }
    // "+", cámara y micrófono: mandar fotos, documentos, ubicación, contactos y audios.
    $('btnMas').onclick = function () {
      var ops = [['fotos', 'Fotos', 'fotos'], ['camara2', 'Cámara', 'camara'], ['ubicacion', 'Ubicación', 'ubicacion'], ['contacto', 'Contacto', 'contacto'], ['documento', 'Documento', 'documento']];
      abrirHoja('<div class="adjuntar">' + ops.map(function (o) {
        return '<button type="button" class="adjuntar-op" data-op="' + o[2] + '"><span class="adjuntar-ic ' + o[2] + '">' + ICON[o[0]] + '</span><span>' + o[1] + '</span></button>';
      }).join('') + '</div>', function (h) {
        h.querySelectorAll('.adjuntar-op').forEach(function (b) {
          b.onclick = function () {
            var op = b.getAttribute('data-op'); cerrarHoja();
            if (op === 'fotos') elegirArchivo('image/*', false, prepararFotos, true);
            else if (op === 'camara') elegirArchivo('image/*', true, prepararFoto);
            else if (op === 'documento') elegirArchivo('', false, prepararDocumento);
            else if (op === 'ubicacion') prepararUbicacion();
            else if (op === 'contacto') prepararContacto();
          };
        });
      });
    };
    $('btnCamara').onclick = function () { elegirArchivo('image/*', true, prepararFoto); };
    $('btnMicro').onclick = grabarAudio;
    // Marco (Gemini) sugiere la respuesta; tú la revisas y la mandas.
    $('btnMarco').onclick = function () {
      var b = $('btnMarco'), antes = b.textContent, tel = E.telSel;
      b.disabled = true; b.textContent = 'Marco está escribiendo…';
      api('sugerirRespuesta', tel).then(function (t) {
        if (E.telSel !== tel) return;
        inp.value = t || ''; ajustar(); inp.focus();
        toast('Revisa la sugerencia antes de mandarla');
      }).catch(function (e) { toast(e.message, 'error'); })
        .then(function () { var x = $('btnMarco'); if (x) { x.disabled = inp.disabled; x.textContent = antes; } });
    };
    if (!inp.disabled) inp.value = (E.borradores || {})[claveBorrador()] || '';
    inp.oninput = ajustar; ajustar();
    inp.onkeydown = function (ev) { if (ev.key === 'Enter' && !ev.shiftKey && esCompu()) { ev.preventDefault(); $('formMsg').requestSubmit ? $('formMsg').requestSubmit() : $('formMsg').onsubmit(ev); } };
    $('formMsg').onsubmit = function (ev) {
      ev.preventDefault();
      var txt = inp.value.trim();
      if (!txt || inp.disabled) return;
      if (canalActual(E.telSel) === 'correo') { prepararCorreo(E.telSel, txt, function () { inp.value = ''; ajustar(); }); return; }
      inp.value = ''; ajustar();
      if (esCompu()) inp.focus();
      enviar(E.telSel, txt);
    };
    var vf = function () { if (!esCompu() || window.innerWidth < 1200) abrirFichaCel(); };
    $('verFicha').onclick = vf; $('verFicha2').onclick = vf; $('verFicha3').onclick = vf;
    var ce = $('cabEtapa'); if (ce) ce.onclick = function () { elegirEtapa(contactoDe(E.telSel)); };
  }
  function enlazarReintentos() {
    app.querySelectorAll('.reintentar-msg').forEach(function (b) {
      b.onclick = function () {
        var cv = E.convs[E.telSel], m = cv && cv.mensajes[Number(b.getAttribute('data-i'))];
        if (!m) return;
        if (m._reenviar) { m.estado = 'pendiente'; m.error = ''; pintarConv(false); m._reenviar(); return; }
        cv.mensajes.splice(cv.mensajes.indexOf(m), 1);
        enviar(E.telSel, m.texto);
      };
    });
  }

  // ---------- Mandar archivos
  function elegirArchivo(accept, camara, alElegir, varios) {
    var inp = document.createElement('input');
    inp.type = 'file'; if (accept) inp.accept = accept; if (camara) inp.setAttribute('capture', 'environment');
    if (varios) inp.multiple = true;
    inp.style.display = 'none';
    inp.onchange = function () {
      var fs = Array.prototype.slice.call(inp.files || []); inp.remove();
      if (!fs.length) return;
      if (varios) alElegir(fs); else alElegir(fs[0]);
    };
    document.body.appendChild(inp); inp.click();
  }
  function leerBase64(blob) {
    return new Promise(function (ok, mal) {
      var r = new FileReader();
      r.onload = function () { var s = String(r.result); ok({ dataUrl: s, base64: s.slice(s.indexOf(',') + 1) }); };
      r.onerror = function () { mal(new Error('No se pudo leer el archivo')); };
      r.readAsDataURL(blob);
    });
  }
  // Las fotos se achican (máx. 1600 px) para que suban rápido.
  // Achica una foto (máx. 1600 px) y dice de qué tamaño quedó.
  function achicarFoto(file) {
    return new Promise(function (ok, mal) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var listo = function () {
          var w = img.naturalWidth || img.width, al = img.naturalHeight || img.height;
          var k = Math.min(1, 1600 / Math.max(w, al, 1));
          var cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(al * k));
          cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
          var s = cv.toDataURL('image/jpeg', 0.82), ancho = cv.width, alto = cv.height;
          cv.width = cv.height = 0; // libera la memoria del celular antes de la siguiente foto
          ok({ dataUrl: s, base64: s.slice(s.indexOf(',') + 1), mime: 'image/jpeg', nombre: 'foto.jpg', ancho: ancho, alto: alto });
        };
        if (img.decode) img.decode().then(listo, listo); else listo();   // espera a que la foto esté completa
      };
      img.onerror = function () { URL.revokeObjectURL(url); mal(new Error('No se pudo abrir la foto')); };
      img.src = url;
    });
  }
  // Una foto "sana" tiene un tamaño razonable; si el celular entrega un puntito (5 × 3 px), no se manda.
  function fotoSana(f) { return !!f && f.ancho >= 200 && f.alto >= 100 && f.base64.length > 6000; }
  // Prepara la foto: si sale diminuta, lo intenta otra vez; si sigue mal, usa la foto original (si WhatsApp la acepta);
  // si tampoco se puede, avisa y NO la manda.
  function comprimirFoto(file) {
    return achicarFoto(file).catch(function () { return null; }).then(function (f) {
      if (fotoSana(f)) return f;
      return new Promise(function (r) { setTimeout(r, 500); }).then(function () { return achicarFoto(file); }).catch(function () { return null; });
    }).then(function (f) {
      if (fotoSana(f)) return f;
      var tipo = String(file.type || '').toLowerCase();
      if ((tipo === 'image/jpeg' || tipo === 'image/png') && file.size > 6000 && file.size <= 5 * 1024 * 1024) {
        return leerBase64(file).then(function (o) { return { dataUrl: o.dataUrl, base64: o.base64, mime: tipo, nombre: tipo === 'image/png' ? 'foto.png' : 'foto.jpg', original: true }; });
      }
      throw new Error('Una foto no se pudo preparar bien y no se mandó. Vuelve a elegirla.');
    });
  }
  // Varias fotos: se preparan UNA POR UNA (no todas a la vez) para no quedarse sin memoria en el celular.
  function prepararEnFila(files) {
    var listas = [], fallas = 0;
    return files.reduce(function (p, file) {
      return p.then(function () { return comprimirFoto(file).then(function (f) { listas.push(f); }, function () { fallas++; }); });
    }, Promise.resolve()).then(function () {
      if (fallas) toast(fallas === 1 ? '1 foto no se pudo preparar bien y no se va a mandar.' : fallas + ' fotos no se pudieron preparar bien y no se van a mandar.', 'error');
      if (!listas.length) throw new Error('No se pudo preparar ninguna foto. Inténtalo de nuevo.');
      return listas;
    });
  }
  function hojaEnviar(html, alEnviar) {
    abrirHoja(html + '<div class="hoja-botones"><button class="boton-sec" data-r="no">Cancelar</button><button class="boton" data-r="si">Enviar</button></div>', function (h) {
      h.querySelector('[data-r="no"]').onclick = function () { cerrarHoja(); };
      h.querySelector('[data-r="si"]').onclick = function () { if (alEnviar(h) !== false) cerrarHoja(); };
    });
  }
  function prepararFoto(file) {
    var tel = E.telSel;
    comprimirFoto(file).then(function (f) {
      hojaEnviar('<h2 class="hoja-titulo">Mandar foto</h2><img class="vista-foto" src="' + f.dataUrl + '" alt="Foto">' +
        '<label class="oculto" for="pieFoto">Comentario</label><input id="pieFoto" class="campo" placeholder="Añade un comentario (opcional)">', function (h) {
        var pie = h.querySelector('#pieFoto').value.trim();
        enviarMedio(tel, { tipo: 'image', texto: pie, local: f.dataUrl, archivo: { mime: f.mime, nombre: f.nombre } }, 'Tú: 📷 Foto', function () {
          return api('enviarArchivo', tel, { tipo: 'imagen', nombre: f.nombre, mime: f.mime, base64: f.base64, pie: pie });
        });
      });
    }).catch(function (e) { toast(e.message, 'error'); });
  }
  // Varias fotos de una vez (como WhatsApp): se mandan en orden, una tras otra. El comentario va con la primera.
  function prepararFotos(files) {
    if (files.length === 1) return prepararFoto(files[0]);
    var tel = E.telSel;
    if (files.length > 10) { toast('Máximo 10 fotos a la vez: mando las primeras 10'); files = files.slice(0, 10); }
    prepararEnFila(files).then(function (fotos) {
      hojaEnviar('<h2 class="hoja-titulo">Mandar ' + fotos.length + ' fotos</h2><div class="vista-fotos">' + fotos.map(function (f) { return '<img src="' + f.dataUrl + '" alt="Foto">'; }).join('') + '</div>' +
        '<label class="oculto" for="pieFoto">Comentario</label><input id="pieFoto" class="campo" placeholder="Comentario para la primera foto (opcional)">', function (h) {
        var pie = h.querySelector('#pieFoto').value.trim(), cola = Promise.resolve();
        fotos.forEach(function (f, k) {
          var p = k === 0 ? pie : '';
          enviarMedio(tel, { tipo: 'image', texto: p, local: f.dataUrl, archivo: { mime: f.mime, nombre: f.nombre } }, 'Tú: 📷 Foto', function () {
            var paso = cola.then(function () { return api('enviarArchivo', tel, { tipo: 'imagen', nombre: f.nombre, mime: f.mime, base64: f.base64, pie: p }); });
            cola = paso.catch(function () {});
            return paso;
          });
        });
      });
    }).catch(function (e) { toast(e.message, 'error'); });
  }
  function prepararDocumento(file) {
    var tel = E.telSel;
    if (file.size > 15 * 1024 * 1024) return toast('El archivo pesa más de 15 MB', 'error');
    var mb = file.size > 1048576 ? (file.size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(file.size / 1024)) + ' KB';
    hojaEnviar('<h2 class="hoja-titulo">Mandar documento</h2><div class="medio doc grande"><span class="medio-ic">' + ICON.documento + '</span><span class="medio-textos"><b>' + esc(file.name) + '</b><span>' + mb + '</span></span></div>', function () {
      leerBase64(file).then(function (f) {
        var mime = file.type || 'application/octet-stream';
        enviarMedio(tel, { tipo: 'document', texto: '', archivo: { mime: mime, nombre: file.name } }, 'Tú: 📄 ' + file.name, function () {
          return api('enviarArchivo', tel, { tipo: 'documento', nombre: file.name, mime: mime, base64: f.base64 });
        });
      }).catch(function (e) { toast(e.message, 'error'); });
    });
  }
  // ---------- Mandar ubicación (como WhatsApp): mapa, "mi ubicación actual", lugares cercanos y buscador.
  // Mapa: Leaflet + mapa de OpenStreetMap. Lugares: OpenStreetMap (Overpass y Nominatim). Todo gratis, sin claves.
  function cargarMapa(listo, mal) {
    if (window.L) return listo();
    var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css'; document.head.appendChild(css);
    var s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js';
    s.onload = listo; s.onerror = function () { mal(new Error('No se pudo cargar el mapa')); }; document.head.appendChild(s);
  }
  function distancia(a, b, c, d) { var r = Math.PI / 180, x = (d - b) * r * Math.cos((a + c) / 2 * r), y = (c - a) * r; return Math.round(Math.sqrt(x * x + y * y) * 6371000); }
  function direccionOSM(t) {
    t = t || {};
    var calle = [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(' ');
    return [calle, t['addr:suburb'] || t['addr:neighbourhood'], t['addr:city']].filter(Boolean).join(', ');
  }
  // Pide a la vez a varios servidores de OpenStreetMap; se usa el primero que conteste (a veces alguno está saturado).
  function conTiempo(url, opciones, ms) {
    var c = window.AbortController ? new AbortController() : null;
    if (c) { opciones = opciones || {}; opciones.signal = c.signal; setTimeout(function () { c.abort(); }, ms); }
    return fetch(url, opciones).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  function primeroQueConteste(promesas) {
    return new Promise(function (ok, mal) {
      var fallas = 0;
      promesas.forEach(function (p) { p.then(function (l) { if (l && l.length) ok(l); else if (++fallas === promesas.length) ok([]); }, function () { if (++fallas === promesas.length) mal(new Error('sin lugares')); }); });
    });
  }
  function lugaresCercanos(lat, lng) {
    var a = '(around:400,' + lat + ',' + lng + ')';
    var q = '[out:json][timeout:8];(nwr' + a + '[amenity][name];nwr' + a + '[shop][name];nwr' + a + '[office][name];nwr' + a + '[healthcare][name];nwr' + a + '[leisure][name];nwr' + a + '[tourism][name];);out center 40;';
    function arreglar(l) { return l.filter(function (x) { return x.lat && x.nombre; }).map(function (x) { x.dist = distancia(lat, lng, x.lat, x.lng); return x; }).sort(function (a, b) { return a.dist - b.dist; }).slice(0, 25); }
    var overpass = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'].map(function (u) {
      return conTiempo(u, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }, 9000).then(function (j) {
        return arreglar((j.elements || []).map(function (e) {
          return { nombre: e.tags && e.tags.name, direccion: direccionOSM(e.tags), lat: e.lat || (e.center && e.center.lat), lng: e.lon || (e.center && e.center.lon) };
        }));
      });
    });
    var photon = conTiempo('https://photon.komoot.io/reverse?lat=' + lat + '&lon=' + lng + '&limit=25&radius=0.5', {}, 9000).then(function (j) {
      return arreglar((j.features || []).filter(function (f) { return /amenity|shop|office|healthcare|leisure|tourism/.test(f.properties.osm_key); }).map(function (f) {
        var p = f.properties;
        return { nombre: p.name, direccion: [[p.street, p.housenumber].filter(Boolean).join(' '), p.district, p.city].filter(Boolean).join(', '), lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] };
      }));
    });
    return primeroQueConteste(overpass.concat([photon]));
  }
  function buscarLugares(texto, lat, lng) {
    var u = 'https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=10&countrycodes=mx&accept-language=es&q=' + encodeURIComponent(texto);
    if (lat) u += '&viewbox=' + (lng - .4) + ',' + (lat + .4) + ',' + (lng + .4) + ',' + (lat - .4);
    return fetch(u).then(function (r) { return r.json(); }).then(function (l) {
      return l.map(function (x) {
        var nombre = x.name || String(x.display_name).split(',')[0];
        return { nombre: nombre, direccion: String(x.display_name).split(',').slice(1, 4).join(',').trim(), lat: +x.lat, lng: +x.lon };
      });
    });
  }
  function direccionDe(lat, lng) {
    return fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=es&lat=' + lat + '&lon=' + lng)
      .then(function (r) { return r.json(); }).then(function (x) { return String(x.display_name || '').split(',').slice(0, 3).join(',').trim(); }).catch(function () { return ''; });
  }
  function prepararUbicacion() {
    var tel = E.telSel;
    if (!navigator.geolocation) return toast('Tu teléfono no deja usar la ubicación aquí', 'error');
    var yo = null, mapa = null, punto = null, movida = false, buscando = 0;
    var h = abrirHoja(
      '<div class="ubic-cab"><button type="button" class="extra-btn" data-u="cerrar" aria-label="Cerrar">✕</button><h2>Enviar ubicación</h2><button type="button" class="extra-btn" data-u="recargar" aria-label="Volver a buscar">↻</button></div>' +
      '<div class="ubic-mapa"><div id="mapaUbic"></div><span class="ubic-centro"></span>' +
      '<label class="oculto" for="buscaUbic">Buscar lugar</label><input id="buscaUbic" class="ubic-buscar" type="search" placeholder="Buscar o escribir dirección" autocomplete="off">' +
      '<button type="button" class="extra-btn ubic-yo" data-u="yo" aria-label="Ir a mi ubicación">' + ICON.ubicame + '</button></div>' +
      '<div class="ubic-lista" id="listaUbic"><div class="ubic-op actual" data-u="actual"><span class="ubic-ic yo"><span></span></span><span class="medio-textos"><b>Enviar mi ubicación actual</b><span id="precUbic">Buscando tu ubicación…</span></span></div>' +
      '<div class="ubic-titulo" id="tituloUbic">Lugares cercanos</div><div id="cercanos"><p class="nota">Buscando lugares…</p></div></div>'
    ).querySelector('.hoja');
    h.classList.add('hoja-ubic');
    var lista = h.querySelector('#cercanos');
    function filaLugar(x) {
      return '<button type="button" class="ubic-op" data-lat="' + x.lat + '" data-lng="' + x.lng + '" data-nombre="' + esc(x.nombre) + '" data-dir="' + esc(x.direccion || '') + '"><span class="ubic-ic">' + ICON.ubicacion + '</span><span class="medio-textos"><b>' + esc(x.nombre) + '</b><span>' + esc(x.direccion || (x.dist != null ? 'A ' + x.dist + ' m' : '')) + '</span></span></button>';
    }
    function pintarLugares(l, vacio) { lista.innerHTML = l.length ? l.map(filaLugar).join('') : '<p class="nota">' + vacio + '</p>'; }
    var mandado = false;
    function mandar(lat, lng, nombre, direccion) {
      if (mandado) return; mandado = true;
      cerrarHoja();
      enviarMedio(tel, { tipo: 'location', texto: nombre || '', archivo: { lat: lat, lng: lng, nombre: nombre || '', direccion: direccion || '' } }, 'Tú: 📍 ' + (nombre || 'Ubicación'), function () {
        return api('enviarUbicacion', tel, lat, lng, nombre || '', direccion || '');
      });
    }
    function cercanosDe(lat, lng) {
      var n = ++buscando; lista.innerHTML = '<p class="nota">Buscando lugares…</p>';
      lugaresCercanos(lat, lng).then(function (l) { if (n === buscando) pintarLugares(l, 'No encontré lugares con nombre cerca.'); })
        .catch(function () { if (n === buscando) pintarLugares([], 'Ahorita no cargaron los lugares cercanos. Puedes buscar uno arriba o mandar tu ubicación actual.'); });
    }
    function ubicarme() {
      h.querySelector('#precUbic').textContent = 'Buscando tu ubicación…';
      navigator.geolocation.getCurrentPosition(function (pos) {
        yo = { lat: +pos.coords.latitude.toFixed(6), lng: +pos.coords.longitude.toFixed(6), prec: Math.round(pos.coords.accuracy) };
        movida = false; actualizarPrimera();
        if (mapa) { mapa.setView([yo.lat, yo.lng], 17); punto.setLatLng([yo.lat, yo.lng]); }
        cercanosDe(yo.lat, yo.lng);
      }, function () {
        h.querySelector('#precUbic').textContent = 'No se pudo obtener tu ubicación. Revisa el permiso.';
        lista.innerHTML = '<p class="nota">Puedes buscar un lugar arriba.</p>';
      }, { enableHighAccuracy: true, timeout: 15000 });
    }
    function actualizarPrimera() {
      var b = h.querySelector('.ubic-op.actual b'), p = h.querySelector('#precUbic');
      if (movida) { b.textContent = 'Enviar esta ubicación'; p.textContent = 'El punto del centro del mapa'; }
      else if (yo) { b.textContent = 'Enviar mi ubicación actual'; p.textContent = 'Margen de precisión: ' + yo.prec + ' m'; }
    }
    cargarMapa(function () {
      if (!document.body.contains(h)) return;
      var ini = yo ? [yo.lat, yo.lng] : [20.6736, -103.344];
      mapa = L.map('mapaUbic', { zoomControl: false, attributionControl: true }).setView(ini, yo ? 17 : 12);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(mapa);
      punto = L.circleMarker(ini, { radius: 9, color: '#fff', weight: 3, fillColor: '#23B07D', fillOpacity: 1 }).addTo(mapa);
      mapa.on('dragstart', function () { movida = true; h.classList.add('movida'); actualizarPrimera(); });
      mapa.on('moveend', function () { if (movida) { var c = mapa.getCenter(); cercanosDe(+c.lat.toFixed(6), +c.lng.toFixed(6)); } });
      setTimeout(function () { mapa.invalidateSize(); }, 250);
    }, function () { h.querySelector('.ubic-mapa').classList.add('sin-mapa'); });
    ubicarme();
    // Buscar un lugar o dirección.
    var tBusca, inp = h.querySelector('#buscaUbic');
    inp.oninput = function () {
      clearTimeout(tBusca);
      var q = inp.value.trim(), titulo = h.querySelector('#tituloUbic');
      if (q.length < 3) { titulo.textContent = 'Lugares cercanos'; var c = movida && mapa ? mapa.getCenter() : yo; if (c) cercanosDe(c.lat, c.lng); return; }
      titulo.textContent = 'Resultados';
      tBusca = setTimeout(function () {
        var n = ++buscando; lista.innerHTML = '<p class="nota">Buscando…</p>';
        buscarLugares(q, yo && yo.lat, yo && yo.lng).then(function (l) { if (n === buscando) pintarLugares(l, 'No encontré ese lugar.'); })
          .catch(function () { if (n === buscando) pintarLugares([], 'No se pudo buscar. Revisa tu internet.'); });
      }, 600);
    };
    h.addEventListener('click', function (e) {
      var b = e.target.closest('[data-u], .ubic-op'); if (!b) return;
      var u = b.getAttribute('data-u');
      if (u === 'cerrar') return cerrarHoja();
      if (u === 'recargar' || u === 'yo') { h.classList.remove('movida'); return ubicarme(); }
      if (u === 'actual') {
        if (mandado || h._preparando) return;
        if (movida || yo) { h._preparando = true; h.querySelector('#precUbic').textContent = 'Preparando la ubicación…'; }
        if (movida && mapa) { var c = mapa.getCenter(), la = +c.lat.toFixed(6), lo = +c.lng.toFixed(6); return direccionDe(la, lo).then(function (dir) { mandar(la, lo, '', dir); }); }
        if (!yo) return toast('Todavía no tengo tu ubicación');
        return direccionDe(yo.lat, yo.lng).then(function (dir) { mandar(yo.lat, yo.lng, '', dir); });
      }
      if (b.hasAttribute('data-lat')) mandar(+b.getAttribute('data-lat'), +b.getAttribute('data-lng'), b.getAttribute('data-nombre'), b.getAttribute('data-dir'));
    });
  }
  function prepararContacto() {
    var tel = E.telSel;
    hojaEnviar('<h2 class="hoja-titulo">Mandar un contacto</h2>' +
      '<label class="rotulo" for="nomContacto">Nombre</label><input id="nomContacto" class="campo" placeholder="Ej. Diego McGregor">' +
      '<label class="rotulo" for="telContacto">Teléfono</label><input id="telContacto" class="campo" type="tel" inputmode="tel" placeholder="33 1234 5678">', function (h) {
      var nombre = h.querySelector('#nomContacto').value.trim(), t = h.querySelector('#telContacto').value.replace(/[^\d+]/g, '');
      if (!nombre || t.replace(/\D/g, '').length < 10) { toast('Pon nombre y teléfono de 10 dígitos', 'error'); return false; }
      if (t.replace(/\D/g, '').length === 10) t = '+52' + t.replace(/\D/g, '');
      enviarMedio(tel, { tipo: 'contacts', texto: '', archivo: { nombre: nombre, tel: t } }, 'Tú: 👤 ' + nombre, function () {
        return api('enviarContacto', tel, nombre, t);
      });
    });
  }
  // Notas de voz: se toca el micrófono para grabar; luego "Enviar" o la basura para cancelar.
  function grabarAudio() {
    var tel = E.telSel, form = $('formMsg');
    if (!navigator.mediaDevices || !window.MediaRecorder) return toast('Tu teléfono no deja grabar audio aquí', 'error');
    var tipos = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/aac'], mime = '';
    for (var i = 0; i < tipos.length; i++) if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(tipos[i])) { mime = tipos[i]; break; }
    if (!mime) return toast('Este navegador no graba en un formato que acepte WhatsApp', 'error');
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      var rec = new MediaRecorder(stream, { mimeType: mime }), partes = [], inicio = Date.now(), cancelado = false;
      var barra = document.createElement('div'); barra.className = 'grabando';
      barra.innerHTML = '<button type="button" class="extra-btn" data-g="cancelar" aria-label="Cancelar">' + ICON.basura + '</button><span class="grab-punto"></span><span class="grab-tiempo">0:00</span><span class="grab-texto">Grabando…</span><button type="button" class="enviar" data-g="enviar" aria-label="Enviar audio">' + ICON.mandar + '</button>';
      form.appendChild(barra);
      var reloj = setInterval(function () { var s = Math.floor((Date.now() - inicio) / 1000); barra.querySelector('.grab-tiempo').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }, 500);
      rec.ondataavailable = function (e) { if (e.data && e.data.size) partes.push(e.data); };
      rec.onstop = function () {
        clearInterval(reloj); window.removeEventListener('hashchange', alSalir); stream.getTracks().forEach(function (t) { t.stop(); }); barra.remove();
        if (cancelado || !partes.length) return;
        var blob = new Blob(partes, { type: mime.split(';')[0] });
        var nombre = 'audio' + (mime.indexOf('ogg') > -1 ? '.ogg' : '.m4a');
        leerBase64(blob).then(function (f) {
          enviarMedio(tel, { tipo: 'audio', texto: '', local: URL.createObjectURL(blob), archivo: { mime: blob.type, nombre: nombre } }, 'Tú: 🎤 Audio', function () {
            return api('enviarArchivo', tel, { tipo: 'audio', nombre: nombre, mime: blob.type, base64: f.base64 });
          });
        });
      };
      // Si sales del chat mientras grabas, se cancela y se apaga el micrófono.
      var alSalir = function () { if (rec.state !== 'inactive') { cancelado = true; rec.stop(); } };
      window.addEventListener('hashchange', alSalir, { once: true });
      barra.querySelector('[data-g="cancelar"]').onclick = function () { cancelado = true; rec.stop(); };
      barra.querySelector('[data-g="enviar"]').onclick = function () { rec.stop(); };
      rec.start();
    }).catch(function () { toast('No hay permiso para usar el micrófono', 'error'); });
  }
  /** Igual que un texto: aparece al instante con relojito; luego palomita o "Reintentar". */
  function enviarMedio(tel, datos, vista, mandar) {
    var cv = E.convs[tel] || (E.convs[tel] = { contacto: contactoDe(tel), mensajes: [], ventanaAbierta: true, _t: Date.now() });
    var m = { direccion: 'salida', tipo: datos.tipo, texto: datos.texto || '', archivo: datos.archivo, local: datos.local, estado: 'pendiente', hora: new Date().toISOString(), _tmp: true };
    m._reenviar = function () {
      mandar().then(function (r) {
        m.estado = 'enviado'; if (r && r.hora) m.hora = r.hora;
        if (r && r.archivo) { m.archivo = r.archivo; if (m.local) E.medios[r.archivo.id] = { url: m.local, promesa: Promise.resolve({ url: m.local, nombre: r.archivo.nombre }) }; }
        if (E.telSel === tel) pintarConv(false);
        guardarCache();
        setTimeout(sincronizar, 1500);
      }).catch(function (e) {
        m.estado = 'error'; m.error = e.message.replace(/^Meta: /, '');
        if (E.telSel === tel) pintarConv(false); else toast('No se envió: ' + e.message, 'error');
      });
    };
    cv.mensajes.push(m);
    moverArriba(tel, vista, m.hora);
    pintarConv(false);
    var mm = $('mensajes'); if (mm) mm.scrollTop = mm.scrollHeight;
    m._reenviar();
  }

  /** Manda un texto: aparece al instante con relojito; luego palomita o "Reintentar". */
  function asuntoSugerido(tel, c) {
    var cv = E.convs[tel], ult = null;
    ((cv && cv.mensajes) || []).forEach(function (m) { if (m.tipo === 'correo') ult = m; });
    var a = ult ? (datosCorreo(ult).asunto || '') : '';
    if (a) return /^re:/i.test(a) ? a : 'Re: ' + a;
    return 'Consultorios en Médica Country' + (c && c.apellido ? ' – ' + (c.titulo || 'Dr(a).') + ' ' + c.apellido : '');
  }
  function prepararCorreo(tel, txt, listo) {
    var c = contactoDe(tel); if (!c || !c.correo) return;
    hojaEnviar('<h2 class="hoja-titulo">Mandar correo</h2><p class="nota">Para: <b>' + esc(c.correo) + '</b> · sale de altoespacio@outlook.com</p>' +
      '<label class="rotulo" for="asuntoCorreo">Asunto</label><input id="asuntoCorreo" class="campo" value="' + esc(asuntoSugerido(tel, c)) + '">' +
      '<label class="rotulo" for="cuerpoCorreo">Mensaje</label><textarea id="cuerpoCorreo" class="notas" style="min-height:180px">' + esc(txt) + '</textarea>', function (h) {
      var asunto = h.querySelector('#asuntoCorreo').value.trim(), cuerpo = h.querySelector('#cuerpoCorreo').value.trim();
      if (!asunto || !cuerpo) { toast('Pon asunto y mensaje', 'error'); return false; }
      if (listo) listo();
      var cv = E.convs[tel] || (E.convs[tel] = { contacto: c, mensajes: [], ventanaAbierta: false, _t: Date.now() });
      var m = { direccion: 'salida', tipo: 'correo', texto: cuerpo, archivo: { asunto: asunto, para: c.correo }, estado: 'pendiente', hora: new Date().toISOString(), _tmp: true };
      cv.mensajes.push(m);
      moverArriba(tel, 'Tú: ✉️ ' + asunto, m.hora);
      pintarConv(false);
      m._reenviar = function () {
        api('enviarCorreo', tel, asunto, cuerpo).then(function (r) {
          m.estado = 'enviado'; if (r && r.hora) m.hora = r.hora;
          if (E.telSel === tel) pintarConv(false);
          guardarCache(); toast('Correo enviado');
          setTimeout(sincronizar, 1500);
        }).catch(function (e) {
          m.estado = 'error'; m.error = e.message;
          if (E.telSel === tel) pintarConv(false); else toast('No se envió el correo: ' + e.message, 'error');
        });
      };
      m._reenviar();
    });
  }
  function enviar(tel, txt) {
    var cv = E.convs[tel] || (E.convs[tel] = { contacto: contactoDe(tel), mensajes: [], ventanaAbierta: true, _t: Date.now() });
    var m = { direccion: 'salida', tipo: 'texto', texto: txt, estado: 'pendiente', hora: new Date().toISOString(), _tmp: true };
    cv.mensajes.push(m);
    moverArriba(tel, 'Tú: ' + txt, m.hora);
    pintarConv(false);
    var mm = $('mensajes'); if (mm) mm.scrollTop = mm.scrollHeight;
    api('enviarTexto', tel, txt).then(function (r) {
      m.estado = 'enviado'; if (r && r.hora) m.hora = r.hora;
      if (E.telSel === tel) pintarConv(false);
      guardarCache();
      setTimeout(sincronizar, 1500);
    }).catch(function (e) {
      m.estado = 'error'; m.error = e.message.replace(/^Meta: /, '');
      if (E.telSel === tel) pintarConv(false); else toast('No se envió: ' + e.message, 'error');
    });
  }
  // ---------- Plantilla a UN solo doctor desde su chat (solo a quien nunca se le ha escrito).
  function puedePlantilla(c, cv) {
    if (!c || !cv || c.etapa !== 'Nuevo' || c.lote || String(c.tipo || '') === 'Clínica') return false;
    return !cv.mensajes.some(function (x) { return canalDe(x) === 'wa'; });
  }
  function textoPlantillaPara(p, c) {
    var ap = String(c.apellido || c.nombre || '').trim();
    var v = /Dr\(a\)\.?\s*\{\{/.test(p.cuerpo) ? ap : ((String(c.titulo || '').trim() || 'Dr(a).') + ' ' + ap).trim();
    return p.cuerpo.replace(/\{\{\s*[\w]+\s*\}\}/, v);
  }
  function elegirPlantillaPara(tel) {
    var c = contactoDe(tel); if (!c) return;
    abrirHoja('<h2 class="hoja-titulo">Mandar plantilla</h2><p class="hoja-texto">Cargando plantillas…</p>');
    (E.plantillas && E.plantillas.length ? Promise.resolve(E.plantillas) : api('plantillasAprobadas')).then(function (l) {
      l = l || []; E.plantillas = l;
      var h = $('hoja') && $('hoja').querySelector('.hoja'); if (!h) return;
      if (!l.length) { h.innerHTML = '<div class="hoja-asa"></div><h2 class="hoja-titulo">No hay plantillas aprobadas</h2><p class="hoja-texto">Cuando Meta apruebe una, aparece aquí.</p>'; return; }
      var sel = 0;
      function nombrePl(p) { var n = String(p.nombre || '').replace(/_/g, ' '); return n.charAt(0).toUpperCase() + n.slice(1); }
      function dibujarHoja() {
        h.innerHTML = '<div class="hoja-asa"></div><h2 class="hoja-titulo">Plantilla para ' + esc(nombreDe(c)) + '</h2>' +
          (l.length > 1 ? '<div class="chips claros" style="margin-bottom:10px">' + l.map(function (p, i) { return '<button type="button" class="chip' + (i === sel ? ' activo' : '') + '" data-pl="' + i + '">' + esc(nombrePl(p)) + '</button>'; }).join('') + '</div>' : '') +
          '<div class="globo salida" style="max-width:100%;margin:0 0 8px;max-height:40vh;overflow:auto"><span style="white-space:pre-wrap;font-size:14px">' + esc(textoPlantillaPara(l[sel], c)) + '</span></div>' +
          '<p class="nota">Cuesta como $0.85 y cuenta para el tope del día. No se puede deshacer.</p>' +
          '<div class="hoja-botones"><button class="boton-sec" data-r="no">Cancelar</button><button class="boton" data-r="si">Mandar</button></div>';
        h.querySelectorAll('[data-pl]').forEach(function (b) { b.onclick = function () { sel = Number(b.getAttribute('data-pl')); dibujarHoja(); }; });
        h.querySelector('[data-r="no"]').onclick = function () { cerrarHoja(); };
        h.querySelector('[data-r="si"]').onclick = function () { var p = l[sel]; cerrarHoja(); mandarPlantillaA(tel, p, textoPlantillaPara(p, c)); };
      }
      dibujarHoja();
    }).catch(function (e) { cerrarHoja(); toast(e.message, 'error'); });
  }
  function mandarPlantillaA(tel, p, txt) {
    var cv = E.convs[tel] || (E.convs[tel] = { contacto: contactoDe(tel), mensajes: [], ventanaAbierta: false, _t: Date.now() });
    var m = { direccion: 'salida', tipo: 'plantilla', texto: txt, estado: 'pendiente', hora: new Date().toISOString(), _tmp: true };
    m._reenviar = function () {
      api('enviarPlantillaA', tel, p.nombre, p.idioma).then(function (r) {
        m.estado = 'enviado'; if (r && r.hora) m.hora = r.hora; if (r && r.texto) m.texto = r.texto;
        toast('Plantilla enviada');
        aplicarEtapa(tel, 'Contactado');
        guardarCache();
        setTimeout(sincronizar, 1500);
      }).catch(function (e) {
        m.estado = 'error'; m.error = e.message.replace(/^Meta: /, '');
        if (E.telSel === tel) pintarConv(false); else toast('No se envió la plantilla: ' + e.message, 'error');
      });
    };
    cv.mensajes.push(m);
    moverArriba(tel, 'Tú: Plantilla', m.hora);
    pintarConv(false);
    m._reenviar();
  }
  function moverArriba(tel, ultimo, horaIso) {
    var i = -1;
    for (var k = 0; k < E.chats.length; k++) if (E.chats[k].telefono === tel) i = k;
    var c = i > -1 ? E.chats.splice(i, 1)[0] : contactoDe(tel);
    if (!c) return;
    c.ultimoMsg = ultimo; c.ultimaHora = horaIso;
    E.chats.unshift(c);
    refrescarListaChats();
  }

  // ---------- Ficha del doctor (en compu a la derecha; en celular como hoja que sube)
  function fichaHtml(c) {
    var datos = [['Etapa', c.etapa], ['Especialidad', c.especialidad || '—'], ['Ciudad', c.ciudad || '—'], ['Teléfono', telBonito(c.telefono)], ['Correo', c.correo ? { href: 'mailto:' + c.correo, txt: c.correo } : '—'], ['Instagram', c.instagram ? { href: igLink(c.instagram), txt: c.instagram } : '—'], ['Lote', c.lote || '—']];
    return '<div class="ficha-cab">' + avatar(c, 'grande') + '<div class="ficha-nombre">' + esc(nombreDe(c)) + '</div></div>' +
      '<div class="ficha-datos">' + datos.map(function (d) { var v = d[1] && d[1].href ? '<a href="' + esc(d[1].href) + '" target="_blank" rel="noopener">' + esc(d[1].txt) + '</a>' : esc(d[1]); return '<div class="fila-dato"><span>' + d[0] + '</span><b>' + v + '</b></div>'; }).join('') + '</div>' +
      '<a class="boton-sec ancho" href="https://wa.me/' + esc(c.telefono) + '" target="_blank" rel="noopener">Abrir en WhatsApp</a>' +
      '<span class="rotulo">Conversación de seguimiento</span>' +
      '<p class="nota" style="margin:0 0 8px">Sube aquí los screenshots de tu WhatsApp con este doctor. Quedan guardados para revisar el status.</p>' +
      '<button type="button" class="boton ancho" data-subir-captura>📷 Subir conversación</button>' +
      '<div class="ficha-datos" id="listaCapturas" style="margin-top:8px"><div class="fila-dato"><span>Cargando…</span><b></b></div></div>' +
      '<span class="rotulo">Asesor</span><div class="chips claros" style="margin-bottom:10px;flex-shrink:0;flex-wrap:wrap;min-height:34px">' + [['diego', 'Diego'], ['humberto', 'Humberto'], ['', 'Sin asignar']].map(function (a) { return '<button type="button" class="chip' + (asesorDe(c) === a[0] ? ' activo' : '') + '" data-asignar="' + a[0] + '">' + a[1] + '</button>'; }).join('') + '</div>' +
      marcoFichaHtml(c) +
      fichaMarco(c) +
      '<label class="rotulo" for="notas">Notas</label><textarea id="notas" class="notas" placeholder="Ej. busca consultorio con vista, piso alto">' + esc(c.notas) + '</textarea>' +
      '<span class="nota" id="estadoNotas"></span>' +
      '<button class="boton-sec ancho" data-cambiar-etapa>Cambiar etapa</button>' +
      (c.etapa !== 'BAJA' ? '<button class="boton-sec ancho peligro-sec" data-baja>Marcar BAJA</button>' : '');
  }
  function enlazarFicha(raiz, c) {
    var n = raiz.querySelector('#notas'), est = raiz.querySelector('#estadoNotas'), t;
    n.oninput = function () {
      est.textContent = 'Escribiendo…'; clearTimeout(t);
      t = setTimeout(function () {
        est.textContent = 'Guardando…';
        c.notas = n.value;
        api('guardarNotas', c.telefono, n.value).then(function () { est.textContent = 'Guardado ✓'; guardarCache(); }).catch(function (e) { est.textContent = 'No se guardó: ' + e.message; });
      }, 900);
    };
    raiz.querySelector('[data-cambiar-etapa]').onclick = function () { elegirEtapa(c); };
    enlazarCapturas(raiz, c);
    enlazarMarco(raiz, c);
    var b = raiz.querySelector('[data-baja]');
    if (b) b.onclick = function () { pedirBaja(c); };
    raiz.querySelectorAll('[data-asignar]').forEach(function (b) { b.onclick = function () {
      var id = b.getAttribute('data-asignar');
      api('asignarAsesor', c.telefono, id).then(function (nc) {
        c.perfil = nc.perfil;
        raiz.querySelectorAll('[data-asignar]').forEach(function (x) { x.classList.toggle('activo', x.getAttribute('data-asignar') === id); });
        toast(id ? 'Asignado a ' + NOMBRE_ASESOR[id] : 'Sin asesor'); refrescarListaChats();
      }).catch(function (e) { toast(e.message, 'error'); });
    }; });
    var mr = raiz.querySelector('[data-marco-retomar]');
    if (mr) mr.onclick = function () {
      mr.disabled = true;
      api('marcoRetomar', c.telefono).then(function (nc) { c.perfil = nc.perfil; mr.remove(); toast('Marco vuelve a atender este chat'); pintarConv(false); })
        .catch(function (e) { toast(e.message, 'error'); mr.disabled = false; });
    };
  }
  // ---------- Capturas de la conversación de seguimiento (WhatsApp Business del asesor, 30 nov)
  function pintarCapturas(raiz, lista) {
    var cont = raiz.querySelector('#listaCapturas'); if (!cont) return;
    if (!lista.length) { cont.innerHTML = '<div class="fila-dato"><span>Todavía no hay capturas</span><b></b></div>'; return; }
    cont.innerHTML = lista.map(function (x) {
      var d = new Date(x.hora), cuando = d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }) + ' · ' + hora(x.hora);
      var ver = x.link && /^https:\/\//.test(x.link) ? '<a href="' + esc(x.link) + '" target="_blank" rel="noopener">Ver</a>' : '✓';
      return '<div class="fila-dato"><span>' + esc(cuando) + ' · ' + esc(x.quien || '') + '</span><b>' + ver + '</b></div>';
    }).join('');
  }
  function cargarCapturas(raiz, c) {
    api('listarCapturas', c.telefono).then(function (l) { pintarCapturas(raiz, l || []); })
      .catch(function () { var cont = raiz.querySelector('#listaCapturas'); if (cont) cont.innerHTML = '<div class="fila-dato"><span>No se pudieron cargar</span><b></b></div>'; });
  }
  function enlazarCapturas(raiz, c) {
    var b = raiz.querySelector('[data-subir-captura]'); if (!b) return;
    cargarCapturas(raiz, c);
    b.onclick = function () {
      elegirArchivo('image/*', false, function (fs) {
        fs = fs.slice(0, 10);
        var total = fs.length, hechas = 0, fallas = 0, txt = b.textContent;
        b.disabled = true; b.textContent = 'Subiendo 0 de ' + total + '…';
        fs.reduce(function (p, f) {
          return p.then(function () {
            return comprimirFoto(f, 2400).then(function (x) {
              return api('guardarCaptura', c.telefono, { base64: x.base64, mime: x.mime, nombre: 'captura.jpg', dataUrl: DEMO ? x.dataUrl : undefined });
            }).then(function () { hechas++; }, function () { fallas++; })
              .then(function () { b.textContent = 'Subiendo ' + (hechas + fallas) + ' de ' + total + '…'; });
          });
        }, Promise.resolve()).then(function () {
          b.disabled = false; b.textContent = txt;
          toast(fallas ? hechas + ' guardadas, ' + fallas + ' no se pudieron subir' : (hechas === 1 ? 'Captura guardada ✓' : hechas + ' capturas guardadas ✓'), fallas ? 'error' : '');
          cargarCapturas(raiz, c);
        });
      }, true);
    };
  }
  // ---------- Pausar / Activar a Marco en cada chat (11 dic)
  // La pausa vive en el perfil del contacto (perfil.pausa = 'humberto' o 'diego'). Mientras está en pausa, Marco no le escribe.
  var NOMBRE_PAUSA = { humberto: 'Humberto', diego: 'Diego' };
  (function () {
    var st = document.createElement('style');
    st.textContent = '.marco-pausa{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:6px 12px;font-size:13px;line-height:1.3;background:#eaf5ef;color:#1d5a45;border-bottom:1px solid rgba(0,0,0,.06)}' +
      '.marco-pausa.en-pausa{background:#fff3d4;color:#6b4a00}' +
      '.marco-pausa b{font-weight:600}' +
      '.mp-btn{flex:none;border:0;border-radius:999px;padding:7px 13px;font:inherit;font-weight:600;background:#fff;color:#1d5a45;box-shadow:0 0 0 1px rgba(0,0,0,.14);white-space:nowrap;cursor:pointer}' +
      '.mp-btn.activa{background:#0B6B4F;color:#fff;box-shadow:none}.mp-btn:disabled{opacity:.6}' +
      '.mp-btn:active{transform:scale(.96)}' +
      '.pausa-ico{display:inline-block;font-size:11px;margin-right:3px;vertical-align:1px}' +
      '.mp-quien{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:6px 0 12px}' +
      '.mp-op{padding:14px 10px;border-radius:14px;border:2px solid #d9e2de;background:#fff;font:inherit;font-weight:600;font-size:16px;cursor:pointer}' +
      '.mp-op.sel{border-color:#0B6B4F;background:#eaf5ef;color:#0B6B4F}';
    document.head.appendChild(st);
  })();
  function perfilObj(c) { var p = c && c.perfil; if (typeof p === 'string') { try { p = JSON.parse(p || '{}'); } catch (e) { p = {}; } } return p || {}; }
  // Lo que acabas de cambiar manda por un rato, aunque llegue una actualización que ya venía en camino con datos de antes.
  var PAUSA_LOCAL = {};
  function pausaDe(c) { var o = c && PAUSA_LOCAL[c.telefono]; if (o && Date.now() < o.hasta) return o.v; var p = perfilObj(c); return p && p.pausa ? String(p.pausa).toLowerCase() : ''; }
  function ponerPausaLocal(tel, quien) {
    PAUSA_LOCAL[tel] = { v: quien || '', hasta: Date.now() + 60000 };
    function cambiar(x) {
      if (!x || x.telefono !== tel) return;
      var eraTexto = typeof x.perfil === 'string', p = perfilObj(x);
      if (quien) p.pausa = quien; else delete p.pausa;
      x.perfil = eraTexto ? JSON.stringify(p) : p;
    }
    E.chats.forEach(cambiar); E.contactos.forEach(cambiar);
    var cv = E.convs[tel]; if (cv && cv.contacto) cambiar(cv.contacto);
    guardarCache();
  }
  function filaChat(c, sel) {
    var h = filaChatBase(c, sel);
    if (pausaDe(c)) h = h.replace('<span class="nombre">', '<span class="nombre"><span class="pausa-ico" title="Marco en pausa">⏸</span>');
    return h;
  }
  function pintarConv(inicial, error) {
    var r = pintarConvBase(inicial, error);
    try { var c = contactoDe(E.telSel); if (c) pintarBarraPausa(c); } catch (e) {}
    return r;
  }
  function pintarBarraPausa(c) {
    var arriba = app.querySelector('.conv-arriba'); if (!arriba) return;
    var b = $('barraPausa');
    if (c.etapa === 'BAJA') { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('div'); b.id = 'barraPausa'; arriba.insertBefore(b, $('avisoVentana')); }
    var q = pausaDe(c), html = q
      ? '<div class="marco-pausa en-pausa"><span>⏸ <b>Marco en pausa</b> · lo atiende ' + esc(NOMBRE_PAUSA[q] || q) + '</span><button type="button" class="mp-btn activa" data-mp="activar">▶ Activar a Marco</button></div>'
      : '<div class="marco-pausa"><span>🤖 Marco atiende este chat</span><button type="button" class="mp-btn" data-mp="pausar">⏸ Pausar a Marco</button></div>';
    if (b.getAttribute('data-html') === html) return;
    b.setAttribute('data-html', html); b.innerHTML = html;
    var btn = b.querySelector('[data-mp]');
    btn.onclick = function () { if (btn.getAttribute('data-mp') === 'pausar') pedirPausa(contactoDe(E.telSel) || c); else activarMarcoEn(contactoDe(E.telSel) || c, btn); };
  }
  function trasCambioPausa(tel) {
    var f = $('panelFicha'); if (f) f.removeAttribute('data-tel');
    if (E.telSel === tel) pintarConv(false);
    refrescarListaChats();
    if (typeof cargarEquipo === 'function') setTimeout(function () { cargarEquipo().catch(function () {}); }, 800);
    setTimeout(function () { if (E.telSel === tel) sincronizar(); }, 2500);
  }
  function pedirPausa(c) {
    if (!c) return;
    var yoN = sinAcentos(miNombreEq() || ''), elegido = /humberto|beto/.test(yoN) ? 'humberto' : 'diego';
    abrirHoja('<h2 class="hoja-titulo">Pausar a Marco con ' + esc(nombreDe(c)) + '</h2>' +
      '<p class="hoja-texto">Marco no le va a escribir hasta que lo actives otra vez. ¿Quién lo atiende?</p>' +
      '<div class="mp-quien"><button type="button" class="mp-op" data-q="humberto">Humberto</button><button type="button" class="mp-op" data-q="diego">Diego</button></div>' +
      '<label class="oculto" for="mpMotivo">Razón (opcional)</label><input id="mpMotivo" class="campo" placeholder="Razón (opcional)">' +
      '<div class="hoja-botones"><button class="boton-sec" data-r="no">Cancelar</button><button class="boton" data-r="si">⏸ Pausar a Marco</button></div>', function (h) {
      function marcar() { h.querySelectorAll('.mp-op').forEach(function (o) { o.classList.toggle('sel', o.getAttribute('data-q') === elegido); }); }
      h.querySelectorAll('.mp-op').forEach(function (o) { o.onclick = function () { elegido = o.getAttribute('data-q'); marcar(); }; });
      marcar();
      h.querySelector('[data-r="no"]').onclick = function () { cerrarHoja(); };
      h.querySelector('[data-r="si"]').onclick = function () {
        var motivo = h.querySelector('#mpMotivo').value.trim(), tel = c.telefono, bt = this;
        bt.disabled = true; bt.textContent = 'Pausando…';
        api('pausarMarco', c.telefono || c.id, elegido, motivo).then(function (r) {
          cerrarHoja(); ponerPausaLocal(tel, (r && r.pausa) || elegido); trasCambioPausa(tel);
          toast('Listo: Marco en pausa con ' + nombreDe(c));
        }).catch(function (e) { bt.disabled = false; bt.textContent = '⏸ Pausar a Marco'; toast('No se pudo pausar: ' + e.message, 'error'); });
      };
    });
  }
  function activarMarcoEn(c, btn) {
    if (!c) return;
    var tel = c.telefono; if (btn) { btn.disabled = true; btn.textContent = 'Activando…'; }
    api('retomarMarco', c.telefono || c.id).then(function () {
      ponerPausaLocal(tel, ''); trasCambioPausa(tel);
      toast('Listo: Marco vuelve a atender a ' + nombreDe(c));
    }).catch(function (e) { if (btn) { btn.disabled = false; btn.textContent = '▶ Activar a Marco'; } toast('No se pudo activar: ' + e.message, 'error'); });
  }
  function pintarFicha(c) {
    var f = $('panelFicha'); if (!f || !c) return;
    if (f.getAttribute('data-tel') === c.telefono && f.querySelector('#notas') === document.activeElement) return; // no interrumpir mientras escribe
    f.setAttribute('data-tel', c.telefono);
    f.innerHTML = fichaHtml(c);
    enlazarFicha(f, c);
  }
  function abrirFichaCel() {
    var c = contactoDe(E.telSel); if (!c) return;
    abrirHoja('<div class="hoja-ficha">' + fichaHtml(c) + '</div>', function (h) { enlazarFicha(h, c); });
  }

  function elegirEtapa(c) {
    if (!c) return;
    abrirHoja('<h2 class="hoja-titulo">Etapa de ' + esc(nombreDe(c)) + '</h2><div class="etapas">' + ETAPAS.map(function (e) {
      return '<button class="etapa-op e-' + e + (e === c.etapa ? ' actual' : '') + '" data-e="' + e + '">' + e + (e === c.etapa ? ' <small>actual</small>' : '') + '</button>';
    }).join('') + '</div>', function (h) {
      h.querySelectorAll('[data-e]').forEach(function (b) {
        b.onclick = function () {
          var e = b.getAttribute('data-e');
          if (e === c.etapa) return cerrarHoja();
          if (e === 'BAJA') { cerrarHoja(true); return pedirBaja(c); }
          cerrarHoja(); cambiarEtapa(c, e);
        };
      });
    });
  }
  function pedirBaja(c) {
    confirmar('¿Marcar BAJA a ' + nombreDe(c) + '?', 'Ya no se le podrá volver a escribir desde Space Chat.', 'Marcar BAJA', true).then(function (si) { if (si) cambiarEtapa(c, 'BAJA'); });
  }
  function cambiarEtapa(c, e) {
    var antes = c.etapa;
    aplicarEtapa(c.telefono, e);
    toast('Etapa: ' + e);
    api('cambiarEtapa', c.telefono, e).then(guardarCache).catch(function (err) { aplicarEtapa(c.telefono, antes); toast('No se cambió: ' + err.message, 'error'); });
  }
  function aplicarEtapa(tel, e) {
    [E.chats, E.contactos].forEach(function (l) { l.forEach(function (x) { if (x.telefono === tel) x.etapa = e; }); });
    var cv = E.convs[tel]; if (cv && cv.contacto) cv.contacto.etapa = e;
    if (E.telSel === tel) { var f = $('panelFicha'); if (f) f.removeAttribute('data-tel'); pintarConv(false); }
    refrescarListaChats();
    if (seccion() === 'contactos') pintarListaContactos();
  }

  // ================================================================== MARCO (secretario)
  // Marco lee las conversaciones (desde la Mac de Diego) y deja SUGERENCIAS. Nada se aplica sin que Diego toque "Aplicar".
  var NIVEL_MARCO = { caliente: '🔥 Caliente', tibio: '🌤️ Tibio', 'frío': '❄️ Frío' };
  function cargarMarco(forzar) {
    if (!E.sesion || (!forzar && Date.now() - E.marco.cargado < 60e3)) return;
    E.marco.cargado = Date.now();
    api('propuestasMarco').then(function (lista) {
      var porTel = {};
      (lista || []).forEach(function (p) { porTel[p.telefono] = p; });
      if (firma(porTel) === firma(E.marco.propuestas)) return;
      E.marco.propuestas = porTel;
      refrescarListaChats();
      if (E.telSel) { var f = $('panelFicha'); if (f) { f.removeAttribute('data-tel'); pintarFicha(contactoDe(E.telSel)); } }
    }).catch(function () { E.marco.cargado = 0; });
  }
  function pedirAMarco() {
    api('pedirMarco').then(function (r) {
      toast(r && r.yaHabia ? 'Marco ya tiene una revisión pendiente.' : 'Listo: Marco revisará los chats en unos minutos.');
    }).catch(function (e) { toast('No se pudo pedir: ' + e.message, 'error'); });
  }
  function bitacoraMarco(notas) {
    return String(notas || '').split('\n').filter(function (l) { return /^— Marco · /.test(l); });
  }
  function marcoFichaHtml(c) {
    var p = E.marco.propuestas[c.telefono], h = '';
    if (p) {
      var cambia = p.etapaPropuesta !== c.etapa;
      h += '<div class="marco-caja"><span class="rotulo">Marco sugiere</span>' +
        '<div class="marco-linea"><b>' + (cambia ? esc(c.etapa) + ' → ' + esc(p.etapaPropuesta) : 'Seguir en ' + esc(p.etapaPropuesta)) + '</b>' +
        '<span class="marco-nivel">' + esc(NIVEL_MARCO[p.nivel] || p.nivel) + '</span></div>' +
        (p.resumen ? '<p class="marco-texto">' + esc(p.resumen) + '</p>' : '') +
        (p.siguientePaso ? '<p class="marco-texto"><b>Siguiente paso:</b> ' + esc(p.siguientePaso) + '</p>' : '') +
        '<div class="marco-botones"><button class="boton-sec" data-marco-aplicar>' + (cambia ? 'Aplicar' : 'Entendido') + '</button><button class="boton-sec" data-marco-descartar>Descartar</button></div></div>';
    }
    var b = bitacoraMarco(c.notas);
    if (b.length) h += '<details class="marco-bitacora"><summary>Bitácora de Marco (' + b.length + ')</summary>' + b.slice(-10).reverse().map(function (l) { return '<p>' + esc(l.replace(/^— Marco · /, '')) + '</p>'; }).join('') + '</details>';
    return h;
  }
  function enlazarMarco(raiz, c) {
    var p = E.marco.propuestas[c.telefono]; if (!p) return;
    function decidir(decision) {
      delete E.marco.propuestas[c.telefono];
      if ($('hoja') || document.querySelector('.hoja')) cerrarHoja();
      if (decision === 'aplicada' && p.etapaPropuesta !== c.etapa) cambiarEtapa(c, p.etapaPropuesta);
      else { var f = $('panelFicha'); if (f) { f.removeAttribute('data-tel'); pintarFicha(c); } refrescarListaChats(); toast(decision === 'aplicada' ? 'Listo' : 'Sugerencia descartada'); }
      api('decidirPropuestaMarco', p.id, decision).catch(function (e) { E.marco.propuestas[c.telefono] = p; refrescarListaChats(); toast('No se guardó la decisión: ' + e.message, 'error'); });
    }
    raiz.querySelector('[data-marco-aplicar]').onclick = function () { decidir('aplicada'); };
    raiz.querySelector('[data-marco-descartar]').onclick = function () { decidir('descartada'); };
  }

  // ================================================================== CONTACTOS
  function contactosFiltrados() {
    var q = sinAcentos(E.buscaContacto);
    return E.contactos.filter(function (c) {
      if (E.filtroEtapa && c.etapa !== E.filtroEtapa) return false;
      return !q || sinAcentos(nombreDe(c) + ' ' + c.especialidad + ' ' + c.ciudad + ' ' + c.telefono).indexOf(q) > -1;
    });
  }
  function chipsContactos() {
    var cuenta = {}; E.contactos.forEach(function (c) { cuenta[c.etapa] = (cuenta[c.etapa] || 0) + 1; });
    return '<div class="chips claros" id="chipsC">' + [['', 'Todos · ' + E.contactos.length], ['Nuevo', 'Nuevos'], ['Contactado', 'Contactados'], ['Interesado', 'Interesados'], ['Llamada pendiente', '📞 Por llamar'], ['Cita', 'Cita'], ['BAJA', 'BAJA']].map(function (x) {
      return '<button class="chip' + (E.filtroEtapa === x[0] ? ' activo' : '') + '" data-etapa-f="' + x[0] + '">' + x[1] + (x[0] ? ' · ' + (cuenta[x[0]] || 0) : '') + '</button>';
    }).join('') + '</div>';
  }
  function filaContacto(c) {
    return '<a class="fila" href="#chat/' + esc(c.telefono) + '">' + avatar(c) + '<div class="fila-info"><span class="nombre">' + esc(nombreDe(c)) + '</span><span class="sub">' + esc([c.especialidad, c.ciudad].filter(Boolean).join(' · ') || telBonito(c.telefono)) + '</span>' +
      '<span class="etapa t-' + esc(c.etapa) + '">' + esc(c.etapa) + (c.ultimaHora ? ' · <span class="gris">' + esc(horaCorta(c.ultimaHora)) + '</span>' : '') + '</span></div></a>';
  }
  // La parte de la pantalla que de verdad se desliza (en compu es la página, en celular la lista).
  function raizScroll(el) {
    for (var p = el; p && p !== document.body; p = p.parentElement) {
      var oy = getComputedStyle(p).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && p.clientHeight < p.scrollHeight - 1) return p;
    }
    return null;
  }
  function pintarListaContactos(reiniciar) {
    var cont = $('listaC'); if (!cont) return;
    if (reiniciar) { E.mostrarContactos = 80; cont.scrollTop = 0; }
    if (!E.listos.contactos && !E.contactos.length) { cont.innerHTML = esqueletoLista(10); return; }
    var l = contactosFiltrados();
    var ch = $('chipsC'); if (ch) { ch.outerHTML = chipsContactos(); enlazarChipsContactos(); }
    if (!l.length) { cont.innerHTML = '<p class="vacio">No hay contactos con ese filtro.</p>'; return; }
    var vis = l.slice(0, E.mostrarContactos);
    var html;
    if (esCompu()) {
      html = '<table class="tabla"><thead><tr><th>Nombre</th><th>Especialidad</th><th>Ciudad</th><th>Teléfono</th><th>Etapa</th><th>Último contacto</th></tr></thead><tbody>' +
        vis.map(function (c) { return '<tr data-href="#chat/' + esc(c.telefono) + '"><td><div class="celda-nombre">' + avatar(c, 'mini') + '<b>' + esc(nombreDe(c)) + '</b></div></td><td>' + esc(c.especialidad) + '</td><td>' + esc(c.ciudad) + '</td><td class="gris">' + esc(telBonito(c.telefono)) + '</td><td><span class="badge e-' + esc(c.etapa) + '">' + esc(c.etapa) + '</span></td><td class="gris">' + esc(horaCorta(c.ultimaHora) || '—') + '</td></tr>'; }).join('') +
        '</tbody></table>';
    } else html = vis.map(filaContacto).join('');
    if (l.length > vis.length) html += '<div class="mas" id="masContactos">Mostrando ' + vis.length + ' de ' + l.length + '…</div>';
    else html += '<div class="mas">' + l.length + ' contacto' + (l.length === 1 ? '' : 's') + '</div>';
    cont.innerHTML = html;
    cont.querySelectorAll('tr[data-href]').forEach(function (tr) { tr.onclick = function () { location.hash = tr.getAttribute('data-href'); }; });
    var mas = $('masContactos');
    if (mas && 'IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (ents) {
        if (ents[0].isIntersecting) { io.disconnect(); E.mostrarContactos += 120; var st = cont.scrollTop; pintarListaContactos(); cont.scrollTop = st; }
      }, { root: raizScroll(cont), rootMargin: '400px' });
      io.observe(mas);
    }
  }
  function enlazarChipsContactos() {
    app.querySelectorAll('[data-etapa-f]').forEach(function (b) { b.onclick = function () { E.filtroEtapa = b.getAttribute('data-etapa-f'); pintarListaContactos(true); }; });
  }
  function vistaContactos() {
    E.telSel = '';
    var clave = esCompu() ? 'contactos-compu' : 'contactos-cel';
    if (E.vista !== clave) {
      E.vista = clave;
      var importar = '<label class="boton-sec chico-btn' + (esCompu() ? '' : ' en-barra') + '">Importar Excel<input type="file" id="archivo" accept=".xlsx,.xls,.csv" class="oculto"></label>';
      if (esCompu()) {
        app.innerHTML = barraEscritorio() + '<div class="contenido"><div class="pagina"><div class="pagina-cab"><h1>Contactos</h1>' + importar + '</div>' +
          '<div class="panel filtros"><label class="oculto" for="buscaC">Buscar contacto</label><input id="buscaC" class="buscar borde" type="search" placeholder="Buscar por nombre, especialidad, ciudad o teléfono" value="' + esc(E.buscaContacto) + '">' + chipsContactos() + '</div>' +
          '<div class="panel tabla-cont contenido" id="listaC"></div></div></div>';
      } else {
        app.innerHTML = '<header class="barra"><div class="barra-fila"><h1>Contactos</h1>' + importar + '</div><label class="oculto" for="buscaC">Buscar contacto</label><input id="buscaC" class="buscar" type="search" placeholder="Buscar contacto" value="' + esc(E.buscaContacto) + '"></header>' +
          '<div class="chips-barra">' + chipsContactos() + '</div><div class="contenido blanco" id="listaC"></div>' + tabs();
      }
      enlazarComunes();
      enlazarChipsContactos();
      var bc = $('buscaC'), t;
      bc.oninput = function () { clearTimeout(t); t = setTimeout(function () { E.buscaContacto = bc.value; pintarListaContactos(true); }, 120); };
      $('archivo').onchange = importarArchivo;
    }
    var volviendo = E.vengoDeContactos; E.vengoDeContactos = false;
    pintarListaContactos(!volviendo);
    if (volviendo) { var lcv = $('listaC'); if (lcv) lcv.scrollTop = E.scrollContactos || 0; }
    api('listarContactos').then(function (l) {
      var cambio = !(l && l.__igual) && firma(l) !== firma(E.contactos);
      E.contactos = l; E.listos.contactos = true;
      if (cambio && seccion() === 'contactos') { var cont = $('listaC'), st = cont ? cont.scrollTop : 0; pintarListaContactos(); if (cont) cont.scrollTop = st; }
      guardarCache();
    }).catch(function (e) { toast(e.message, 'error'); });
  }

  function cargarXLSX(listo) {
    if (window.XLSX) return listo();
    var s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
    s.onload = listo; s.onerror = function () { toast('No se pudo cargar el lector de Excel', 'error'); };
    document.head.appendChild(s);
  }
  function importarArchivo(ev) {
    var f = ev.target.files[0];
    ev.target.value = '';
    if (!f) return;
    toast('Leyendo archivo…');
    cargarXLSX(function () {
      var r = new FileReader();
      r.onload = function () {
        var libro = XLSX.read(new Uint8Array(r.result), { type: 'array' });
        var filas = XLSX.utils.sheet_to_json(libro.Sheets[libro.SheetNames[0]], { defval: '' });
        var datos = filas.map(function (o) {
          var x = {};
          Object.keys(o).forEach(function (k) {
            var n = sinAcentos(k);
            if (n.indexOf('especialidad') > -1) x.especialidad = o[k];
            else if (n.indexOf('ciudad') > -1) x.ciudad = o[k];
            else if (n.indexOf('nombre') > -1) x.nombre = o[k];
            else if (n.indexOf('link') > -1) x.link = o[k];
            else if (n.indexOf('telefono') > -1 || n.indexOf('celular') > -1 || n.indexOf('whatsapp') > -1) x.telefono = o[k];
          });
          return x;
        });
        confirmar('Importar contactos', 'Se van a revisar ' + datos.length + ' filas de "' + f.name + '". Los números repetidos no se duplican.', 'Importar').then(function (si) {
          if (!si) return;
          toast('Importando…');
          api('importarContactos', datos).then(function (res) {
            toast(res.nuevos + ' nuevos · ' + res.repetidos + ' repetidos · ' + res.sinTelefono + ' sin teléfono válido');
            E.vista = ''; vistaContactos();
          }).catch(function (e) { toast(e.message, 'error'); });
        });
      };
      r.readAsArrayBuffer(f);
    });
  }

  // ================================================================== CAMPAÑAS
  (function () { var st = document.createElement('style'); st.textContent = '.lote-caras{display:flex;gap:4px;flex-wrap:wrap;margin:2px 0}.lote-cara{width:30px;height:30px;border-radius:50%;background:#E3EEE8;color:#0B6B4F;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center}.lote-cara.mas{background:#F3F6F4;color:#5C6B64;font-size:11px}.lote-fila:active{background:#F3F6F4}.seg-pl{font-size:11px;font-weight:700;color:#9A5414;background:#FDEBD9;border-radius:6px;padding:1px 6px;margin-left:6px}'; document.head.appendChild(st); })();
  function vistaCampanas() {
    E.telSel = ''; E.vista = 'campanas';
    if (!E.fuente) E.fuente = 'lista';
    var DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
    function cuando(iso) {
      var d = new Date(iso), h = d.getHours(), m = ('0' + d.getMinutes()).slice(-2);
      return DIAS[d.getDay()] + ' ' + d.getDate() + ' a las ' + ((h % 12) || 12) + ':' + m + (h < 12 ? ' a. m.' : ' p. m.');
    }
    function bonito(n) { n = String(n || '').replace(/_/g, ' '); return n.charAt(0).toUpperCase() + n.slice(1); }
    function formato(t) { return esc(t).replace(/\*([^*\n]+)\*/g, '<b>$1</b>').replace(/_([^_\n]+)_/g, '<i>$1</i>'); }
    function ejemploTexto(pl) { return pl.cuerpo.replace(/\{\{\s*[\w]+\s*\}\}/, /Dr\(a\)\.?\s*\{\{/.test(pl.cuerpo) ? 'Gutiérrez' : 'Dr. Gutiérrez'); }
    function opciones() {
      var partes = (E.plantillaSel || '').split('|');
      return { plantilla: partes[0] || '', idioma: partes[1] || '', fuente: 'lista' };
    }
    function plantillaActual() {
      var o = opciones();
      return (E.plantillas || []).filter(function (t) { return t.nombre === o.plantilla && t.idioma === o.idioma; })[0] || null;
    }
    function cargarPlantillas() {
      if (E.plantillas) return cargar();
      api('plantillasAprobadas').then(function (l) {
        E.plantillas = l || [];
        if (!E.plantillaSel && E.plantillas.length) E.plantillaSel = E.plantillas[0].nombre + '|' + E.plantillas[0].idioma;
        dibujar(); cargar();
      }).catch(function (e) { E.plantillas = []; dibujar(); toast(e.message, 'error'); });
    }
    function cargar() {
      if (!E.plantillas || !E.plantillas.length) return;
      api('vistaPreviaLote', E.lote, opciones()).then(function (p) {
        E.previa = p;
        dibujar();
      }).catch(function (e) { toast(e.message, 'error'); });
    }
    function resultadosTexto(r) {
      if (!r || !r.enviados) return '<span class="nota">Nueva · todavía sin envíos</span>';
      var pct = Math.round(r.interesados * 100 / r.enviados);
      return '<span class="nota">' + r.enviados + ' enviados · <b style="color:var(--verde)">' + r.interesados + ' interesados (' + pct + ' %)</b>' + (r.baja ? ' · ' + r.baja + ' baja' : '') + '</span>';
    }
    function tarjetaPlantilla(t) {
      var v = t.nombre + '|' + t.idioma, sel = v === E.plantillaSel;
      var corto = ejemploTexto(t); if (corto.length > 170) corto = corto.slice(0, 170).replace(/\s+\S*$/, '').replace(/[.,;:*]+$/, '') + '…';
      if ((corto.match(/\*/g) || []).length % 2) corto = corto.replace(/\*(?=[^*]*$)/, ''); // que no quede un asterisco suelto
      return '<button type="button" class="tarjeta" data-plantilla="' + esc(v) + '" style="text-align:left;cursor:pointer;border:2px solid ' + (sel ? 'var(--verde)' : 'transparent') + '">' +
        '<div class="fila-dato"><b>' + (sel ? '● ' : '○ ') + esc(bonito(t.nombre)) + (/seguimiento|fase_cero/i.test(t.nombre) ? '<span class="seg-pl">Seguimiento</span>' : '') + '</b>' + (t.encabezado === 'IMAGE' ? '<span class="nota">con imagen</span>' : '') + '</div>' +
        '<div class="globo salida" style="max-width:100%;align-self:stretch;margin:0"><span style="white-space:pre-wrap;font-size:14px">' + formato(corto) + '</span></div>' +
        (t.botones.length ? '<span class="nota">Botones: ' + t.botones.map(esc).join(' · ') + '</span>' : '') +
        resultadosTexto(t.resultados) + '</button>';
    }
    function opcionFuente(id, titulo, sub, extra) {
      var sel = E.fuente === id;
      return '<button type="button" class="tarjeta" data-fuente="' + id + '" style="text-align:left;cursor:pointer;border:2px solid ' + (sel ? 'var(--verde)' : 'transparent') + '">' +
        '<b>' + (sel ? '● ' : '○ ') + titulo + '</b><span class="nota">' + sub + '</span>' + (extra || '') + '</button>';
    }
    function claveArmado() { return (E.plantillaSel || '') + '|' + E.lote; }
    function burbuja(texto, imagen, botones, conImagen) {
      return '<div class="globo salida" style="max-width:92%">' +
        (conImagen ? (imagen ? '<img src="' + esc(imagen) + '" alt="Imagen del mensaje" style="display:block;width:100%;border-radius:8px;margin-bottom:6px">' : '<div class="img-previa"><span>MÉDICA COUNTRY</span><small>Imagen de la torre</small></div>') : '') +
        '<span style="white-space:pre-wrap">' + formato(texto || '') + '</span></div>' +
        (botones && botones.length ? '<div style="display:flex;flex-direction:column;gap:4px;max-width:92%;align-self:flex-end;width:100%">' + botones.map(function (b) { return '<div class="globo salida" style="max-width:100%;margin:0;text-align:center;color:#1E88E5;font-weight:500">' + esc(b) + '</div>'; }).join('') + '</div>' : '');
    }
    function tarjetaArmado(a) {
      var caras = a.contactos.slice(0, 7).map(function (c) { return '<span class="lote-cara" title="' + esc(c.nombre) + '">' + esc(iniciales({ nombre: String(c.nombre || '').replace(/^(dra?\.?|dr\(a\)\.?)\s+/i, '') })) + '</span>'; }).join('') + (a.contactos.length > 7 ? '<span class="lote-cara mas">+' + (a.contactos.length - 7) + '</span>' : '');
      return '<section class="tarjeta" style="border:2px solid var(--verde)"><b>✅ Lote listo: ' + a.contactos.length + ' médicos</b>' +
        '<span class="nota">' + esc(a.nota || '') + ' · quedan ' + a.disponibles + ' disponibles en total</span>' +
        '<div class="lote-caras">' + caras + '</div>' +
        '<button class="boton-sec" id="verArmado" style="width:100%;height:44px">👀 Ver a quién se manda y cómo le llega</button></section>';
    }
    function avisoSinContactos(a) {
      return '<section class="tarjeta" style="background:#FDE8E6"><b>😕 Oye, ya no hay contactos en la base de datos para mandar mensaje</b><span class="nota">' +
        (a.modo === 'seguimiento' ? 'Todos los que ya recibieron mensaje ya tienen esta plantilla, están en pausa o les escribimos hace menos de 3 días.' : 'Ya se les escribió a todos los doctores nuevos de la hoja. Hay que agregar más contactos.') + '</span></section>';
    }
    function armar() {
      var o = opciones(); if (!plantillaActual()) return;
      E.armando = true; dibujar();
      var clave = claveArmado();
      api('armarLote', E.lote, { plantilla: o.plantilla, idioma: o.idioma }).then(function (r) {
        E.armando = false; r.clave = clave; E.armado = r;
        if (!r.contactos.length) toast('Oye, ya no hay contactos en la base de datos para mandar mensaje', 'error');
        else toast('Lote listo: ' + r.contactos.length + ' médicos');
        E.previa = null; dibujar(); cargar();
      }).catch(function (e) { E.armando = false; dibujar(); toast(e.message, 'error'); });
    }
    function hojaAbierta() { return $('hoja') && $('hoja').querySelector('.hoja'); }
    function pintarHoja(html) { var h = hojaAbierta(); if (!h) return; h.innerHTML = '<div class="hoja-asa"></div>' + html; h.scrollTop = 0; }
    function verArmado() {
      var a = E.armado; if (!a) return;
      var pl = plantillaActual(), conImg = !!(pl && pl.encabezado === 'IMAGE');
      function lista() {
        var filas = a.contactos.map(function (c, i) {
          return '<div class="fila-dato lote-fila" data-ver="' + i + '" style="padding:9px 0;border-bottom:1px solid #EEF2F0;cursor:pointer">' +
            '<div style="display:flex;flex-direction:column;min-width:0"><b style="font-size:14px">' + esc(c.nombre) + '</b><span class="nota">' + esc([c.especialidad, c.ciudad, a.modo === 'seguimiento' ? c.etapa : ''].filter(Boolean).join(' · ')) + '</span></div>' +
            '<div style="display:flex;gap:8px;align-items:center;flex:none"><span class="nota" style="color:var(--verde);font-weight:600;margin:0">Ver ›</span><button class="redondo" data-quitar="' + i + '" aria-label="Quitar de la lista">✕</button></div></div>';
        }).join('');
        pintarHoja('<h2 class="hoja-titulo">' + a.contactos.length + ' médicos en este lote</h2><p class="hoja-texto">Toca a un doctor para ver cómo le llega el mensaje. ✕ lo quita del lote (no se borra de tus contactos).</p><div>' + (filas || '<p class="vacio">Ya no queda nadie en el lote.</p>') + '</div><button class="boton" id="cerrarArmado" style="margin-top:12px">Listo</button>');
        var h = hojaAbierta(); if (!h) return;
        h.querySelector('#cerrarArmado').onclick = function () { cerrarHoja(); E.previa = null; dibujar(); cargar(); };
        h.querySelectorAll('[data-ver]').forEach(function (f) { f.onclick = function (ev) { if (ev.target.closest('[data-quitar]')) return; previa(Number(f.getAttribute('data-ver'))); }; });
        h.querySelectorAll('[data-quitar]').forEach(function (b) {
          b.onclick = function (ev) {
            ev.stopPropagation();
            var c = a.contactos.splice(Number(b.getAttribute('data-quitar')), 1)[0];
            if (c && a.modo !== 'seguimiento') api('quitarDeListaLote', c.telefono).catch(function (e) { toast(e.message, 'error'); });
            lista();
          };
        });
      }
      function previa(i) {
        var c = a.contactos[i]; if (!c) return lista();
        pintarHoja('<button type="button" class="boton-sec" id="volverLista" style="height:36px;padding:0 14px;margin-bottom:8px;width:auto;display:inline-flex;align-items:center">‹ Lista</button>' +
          '<h2 class="hoja-titulo" style="margin-top:0">Así le llega a ' + esc(c.nombre) + '</h2>' +
          '<p class="hoja-texto">' + esc([c.especialidad, c.ciudad, (i + 1) + ' de ' + a.contactos.length].filter(Boolean).join(' · ')) + '</p>' +
          '<section class="previa" style="margin:0 0 12px">' + burbuja(c.texto, a.imagen, a.botones, conImg) + '</section>' +
          '<div class="hoja-botones">' + (i > 0 ? '<button class="boton-sec" id="ant">‹ Anterior</button>' : '<button class="boton-sec" id="volver2">‹ Lista</button>') + (i < a.contactos.length - 1 ? '<button class="boton" id="sig">Siguiente ›</button>' : '<button class="boton" id="volver3">Volver a la lista</button>') + '</div>');
        var h = hojaAbierta(); if (!h) return;
        h.querySelector('#volverLista').onclick = lista;
        ['#volver2', '#volver3'].forEach(function (k) { var x = h.querySelector(k); if (x) x.onclick = lista; });
        var x = h.querySelector('#ant'); if (x) x.onclick = function () { previa(i - 1); };
        x = h.querySelector('#sig'); if (x) x.onclick = function () { previa(i + 1); };
      }
      abrirHoja('<p class="hoja-texto">Cargando…</p>', function () {});
      lista();
    }
    function dibujar() {
      if (seccion() !== 'campanas') return;
      var p = E.previa || {}, pl = plantillaActual();
      var cargando = !E.plantillas || (E.plantillas.length && !E.previa);
      var bloqueo = p.bloqueadoHasta && new Date(p.bloqueadoHasta) > new Date();
      var hora = new Date().getHours(), buenaHora = hora >= 9 && hora < 13;
      var lista = p.lista;
      var aviso = '';
      if (bloqueo) aviso = '<section class="tarjeta" style="background:#FFF6E0"><b>⏳ Todavía no se puede mandar otro lote</b><span class="nota">Para cuidar tu número, entre lotes esperamos 48 h. Podrás mandar el ' + esc(cuando(p.bloqueadoHasta)) + '. Mientras, puedes preparar todo.</span></section>';
      else if (p.semaforo === 'Rojo') aviso = '<section class="tarjeta" style="background:#FDE8E6"><b>🛑 Semáforo en rojo</b><span class="nota">Hubo varias bajas en el último lote. Revisa el Semáforo antes de mandar más.</span></section>';
      else if (!buenaHora) aviso = '<section class="tarjeta" style="background:#EEF2F0"><b>🕘 Tip</b><span class="nota">Los médicos contestan más entre 9 a. m. y 1 p. m., antes y entre consultas.</span></section>';
      var paso1 = '<h2 style="font-size:17px;margin:6px 2px 0">1 · ¿Qué mensaje?</h2>' +
        (!E.plantillas ? '<section class="tarjeta"><span class="nota">Buscando tus plantillas aprobadas en Meta…</span></section>'
          : !E.plantillas.length ? '<section class="tarjeta"><b>No hay plantillas aprobadas</b><span class="nota">Cuando Meta apruebe una, aparece aquí sola.</span></section>'
          : E.plantillas.map(tarjetaPlantilla).join(''));
      var esSegPl = !!(pl && /seguimiento|fase_cero/i.test(pl.nombre));
      var a = E.armado && E.armado.clave === claveArmado() ? E.armado : null;
      var paso2 = '<h2 style="font-size:17px;margin:10px 2px 0">2 · ¿A cuántos?</h2>' +
        '<section class="tarjeta"><span class="nota">' + (esSegPl
          ? '🔁 <b>Plantilla de seguimiento:</b> va a doctores que <b>ya</b> recibieron mensaje (Contactados e Interesados), sin BAJA, sin pausa, que no la han recibido y con 3 días o más sin mensaje nuestro.'
          : '🆕 Solo doctores que <b>nunca</b> han recibido mensaje. Primero de Guadalajara y alrededores, mezclando especialidades.') + '</span>' +
          '<div class="fila-dato"><span>¿A cuántos?</span><div class="contador-lote"><button class="redondo" data-lote="-1" aria-label="Menos">−</button><b class="num-lote">' + E.lote + '</b><button class="redondo" data-lote="1" aria-label="Más">+</button></div></div>' +
          '<div class="chips claros">' + [20, 50, 100].map(function (n) { return '<button type="button" class="chip' + (E.lote === n ? ' activo' : '') + '" data-cuantos="' + n + '">' + n + '</button>'; }).join('') + '</div>' +
          '<button class="boton' + (E.armando ? ' btn-cargando' : '') + '" id="armar"' + (pl && !E.armando ? '' : ' disabled') + ' style="margin-top:4px">' + (E.armando ? 'Armando el lote…' : a ? '🔄 Volver a armar' : '✨ Armar lote') + '</button></section>' +
        (a ? (a.contactos.length ? tarjetaArmado(a) : avisoSinContactos(a)) : '');
      var nMandar = !a ? 0 : esSegPl ? a.contactos.length : Math.min(p.cuantos || 0, a.contactos.length);
      var ej = a && a.contactos[0], quien = ej ? ej.nombre : '';
      var paso3 = '<h2 style="font-size:17px;margin:10px 2px 0">3 · Revisa y manda</h2>' +
        '<section class="previa"><span class="rotulo">Así le llega' + (quien ? ' a ' + esc(quien) : '') + '</span>' +
          burbuja(ej ? ej.texto : (p.textoEjemplo || (pl ? ejemploTexto(pl) : '')), a && a.imagen, pl ? pl.botones : [], !!(pl && pl.encabezado === 'IMAGE')) +
        '</section>' +
        '<section class="tarjeta grid3"><div class="dato"><span>Para</span><b>' + nMandar + ' médicos</b></div><div class="dato"><span>Costo aprox.</span><b>$' + Math.round(nMandar * 0.7298 * 1.16) + '</b></div><div class="dato"><span>Hoy</span><b>' + ((p.enviadosHoy || 0) + nMandar) + ' / ' + (p.tope || 250) + '</b></div></section>';
      var puede = !cargando && pl && nMandar > 0 && !bloqueo && p.semaforo !== 'Rojo' && !E.mandando;
      // 21 dic: mientras se manda, el botón se queda verde con ruedita y una barrita que avanza (aunque la pantalla se vuelva a dibujar).
      var md = E.mandando, mdSeg = md ? Math.max(8, md.n * 0.75) : 0, mdYa = md ? (Date.now() - md.t0) / 1000 : 0;
      var botones = '<button class="boton-sec' + (E.probando ? ' btn-cargando' : '') + '" id="prueba"' + (pl && !E.probando ? '' : ' disabled') + ' style="width:100%;height:46px">' + (E.probando ? 'Mandando prueba…' : '📱 Mandarme una prueba') + '</button>' +
        (md ? '<button class="boton btn-cargando" id="mandar" disabled aria-busy="true">Mandando a ' + md.n + ' médicos…<span class="btn-barra" style="animation-duration:' + mdSeg.toFixed(1) + 's;animation-delay:-' + Math.min(mdYa, mdSeg).toFixed(1) + 's"></span></button>' +
          '<p class="nota" style="text-align:center;margin:6px 0 0">No cierres la app · tarda como ' + Math.max(1, Math.round(md.n * 0.75 / 60)) + ' min</p>'
        : '<button class="boton" id="mandar"' + (puede ? '' : ' disabled') + '>' + (cargando ? 'Revisando…' : bloqueo ? 'Disponible el ' + esc(cuando(p.bloqueadoHasta)) : !a ? 'Primero arma el lote ↑' : !nMandar ? 'No hay a quién mandar' : 'Mandar a ' + nMandar + ' médicos') + '</button>');
      var cuerpo = aviso + paso1 + paso2 + paso3 + botones + '<div style="height:90px"></div>';
      var mismaVista = !!app.querySelector('[data-plantilla], [data-fuente]');
      var yPrev = mismaVista ? ((app.querySelector('.contenido') || {}).scrollTop || 0) : 0;
      if (esCompu()) app.innerHTML = barraEscritorio() + '<div class="contenido"><div class="pagina angosta"><h1>Nuevo lote</h1>' + cuerpo + '</div></div>';
      else app.innerHTML = '<header class="barra"><h1>Nuevo lote</h1></header><div class="contenido"><div class="pagina">' + cuerpo + '</div></div>' + tabs();
      var contNuevo = app.querySelector('.contenido'); if (contNuevo && yPrev) contNuevo.scrollTop = yPrev;
      enlazarComunes();
      app.querySelectorAll('[data-plantilla]').forEach(function (b) {
        b.onclick = function () { E.plantillaSel = b.getAttribute('data-plantilla'); E.previa = null; dibujar(); cargar(); };
      });
      app.querySelectorAll('[data-fuente]').forEach(function (b) {
        b.onclick = function (ev) { if (ev.target.getAttribute('data-verlista')) return verLista(); E.fuente = b.getAttribute('data-fuente'); E.previa = null; dibujar(); cargar(); };
      });
      app.querySelectorAll('[data-cuantos]').forEach(function (b) {
        b.onclick = function () { E.lote = Number(b.getAttribute('data-cuantos')); E.previa = null; dibujar(); cargar(); };
      });
      app.querySelectorAll('[data-lote]').forEach(function (b) {
        b.onclick = function () { E.lote = Math.max(1, Math.min(250, E.lote + Number(b.getAttribute('data-lote')) * (E.lote >= 50 ? 10 : 5))); app.querySelector('.num-lote').textContent = E.lote; clearTimeout(cargar._t); cargar._t = setTimeout(cargar, 350); };
      });
      var bArmar = $('armar'); if (bArmar) bArmar.onclick = armar;
      var bVer = $('verArmado'); if (bVer) bVer.onclick = verArmado;
      $('prueba').onclick = function () {
        if (E.probando) return;
        var o = opciones(); E.probando = true; dibujar();
        api('mandarmePrueba', o.plantilla, o.idioma).then(function (r) { toast('Prueba enviada a tu WhatsApp (' + r.tel + ')'); })
          .catch(function (e) { toast(e.message, 'error'); })
          .then(function () { E.probando = false; dibujar(); });
      };
      $('mandar').onclick = function () {
        if (E.mandando) return;
        var o = opciones();
        confirmar('¿Mandar a ' + nMandar + ' médicos?',
          'Mensaje: ' + bonito(o.plantilla) + '\nA quién: ' + (esSegPl ? 'doctores que ya recibieron mensaje (seguimiento)' : 'doctores nuevos (nunca han recibido mensaje)') + '\nCosto aproximado: $' + Math.round(nMandar * 0.7298 * 1.16) + '\n\nNo se puede deshacer. El siguiente lote se habilita en 48 h.', 'Sí, mandar').then(function (si) {
          if (!si) return;
          E.mandando = { n: nMandar, t0: Date.now() }; dibujar();
          (esSegPl ? api('mandarLoteSeguimiento', { plantilla: o.plantilla, idioma: o.idioma, tels: a.contactos.map(function (c) { return c.telefono; }) }) : api('mandarLote', nMandar, o)).then(function (r) {
            E.mandando = null; E.armado = null;
            toast('✅ Lote ' + r.lote + ': ' + r.enviados + ' enviados' + (r.fallidos ? ' · ' + r.fallidos + ' no se pudieron' : ''));
            E.previa = null; E.plantillas = null; ir('semaforo');
          }).catch(function (e) {
            // Si se cortó la conexión o tardó demasiado, el lote pudo haber salido: se manda a revisar el Semáforo.
            E.mandando = null;
            if (/Sin conexión|Tardó demasiado/.test(e.message)) { toast('Se perdió la conexión mientras se mandaba. El lote pudo haber salido: revisa el Semáforo antes de intentar otra vez.', 'error'); E.previa = null; E.plantillas = null; ir('semaforo'); return; }
            toast(e.message, 'error'); dibujar();
          });
        });
      };
    }
    function verLista() {
      abrirHoja('<h2 class="hoja-titulo">Lista recomendada</h2><p class="hoja-texto">Cargando…</p>', function () {});
      api('verListaLote').then(function (l) { pintarLista(l); }).catch(function (e) { cerrarHoja(); toast(e.message, 'error'); });
    }
    function pintarLista(l) {
      var listos = l.contactos.filter(function (c) { return c.listo; }).length;
      var filas = l.contactos.map(function (c) {
        return '<div class="fila-dato" style="padding:8px 0;border-bottom:1px solid #EEF2F0;' + (c.listo ? '' : 'opacity:.5') + '">' +
          '<div style="display:flex;flex-direction:column;min-width:0"><b style="font-size:14px">' + esc(c.nombre) + '</b><span class="nota">' + esc([c.especialidad, c.ciudad].filter(Boolean).join(' · ')) + (c.listo ? '' : ' · ' + esc(c.motivo)) + '</span></div>' +
          (c.listo ? '<button class="redondo" data-quitar="' + esc(c.telefono) + '" aria-label="Quitar de la lista">✕</button>' : '') + '</div>';
      }).join('');
      var h = $('hoja') && $('hoja').querySelector('.hoja');
      if (!h) return;
      h.innerHTML = '<div class="hoja-asa"></div><h2 class="hoja-titulo">Lista recomendada · ' + listos + ' listos</h2><p class="hoja-texto">Médicos únicos que nunca han recibido mensaje. Toca ✕ para quitar a alguien; no se borra de tus contactos.</p><div>' + filas + '</div><button class="boton" id="cerrar-lista">Listo</button>';
      $('cerrar-lista').onclick = function () { cerrarHoja(); E.previa = null; cargar(); };
      h.querySelectorAll('[data-quitar]').forEach(function (b) {
        b.onclick = function () {
          var tel = b.getAttribute('data-quitar');
          l.contactos = l.contactos.filter(function (c) { return c.telefono !== tel; }); pintarLista(l);
          api('quitarDeListaLote', tel).catch(function (e) { toast(e.message, 'error'); });
        };
      });
    }
    dibujar();
    cargarPlantillas();
  }

  // ================================================================== SEMÁFORO
  // ================================================================== NUEVOS INTERESADOS (30 nov · para Humberto y Diego)
  // Doctores en etapa Interesado o Cita. "Nuevo" = todavía no lo has abierto tú (se recuerda en este teléfono).
  function claveVistos() { return 'sc_int_vistos_' + String(E.sesion && E.sesion.correo || ''); }
  function vistosInt() { try { return JSON.parse(localStorage.getItem(claveVistos()) || '{}'); } catch (e) { return {}; } }
  function marcarVistoInt(tel) { var v = vistosInt(); v[tel] = Date.now(); try { localStorage.setItem(claveVistos(), JSON.stringify(v)); } catch (e) {} }
  function listaInt() { return E.chats.filter(function (c) { return c.etapa === 'Interesado' || c.etapa === 'Cita'; }).sort(function (a, b) { return String(b.ultimaHora || '').localeCompare(String(a.ultimaHora || '')); }); }
  function esNuevoInt(c, v) { return !(v || vistosInt())[c.telefono]; }
  function nInt() { if (!E.sesion) return 0; var v = vistosInt(); return listaInt().filter(function (c) { return esNuevoInt(c, v); }).length; }
  function textoSaludoInt(c) {
    var y = yo(), quien = y ? y.corto : 'su asesor';
    var trato = ((String(c.titulo || '').trim() || 'Dr(a).') + ' ' + (c.apellido || c.nombre || '')).trim();
    return 'Hola ' + trato + ', buen día. Soy ' + quien + ', asesor de Médica Country. Le escribo porque nos pidió información de los consultorios en Country Club. ¿Le comparto los detalles y el plan de pagos?';
  }
  function chatPorTelInt(tel) { return E.chats.filter(function (x) { return String(x.telefono) === String(tel); })[0]; }
  // Arma la conversación (la del número oficial) como texto para mandártela a tu WhatsApp.
  function textoConvInt(c, msgs) {
    var lineas = (msgs || []).filter(function (m) { return m.texto || m.tipo; }).slice(-40).map(function (m) {
      var d = new Date(m.hora), cuando = isNaN(d) ? '' : d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }) + ' ' + hora(m.hora);
      var quien = m.direccion === 'salida' ? 'Nosotros' : 'Doctor';
      var t = String(m.texto || '').trim() || (m.tipo === 'plantilla' ? '(plantilla)' : '(' + (m.tipo || 'mensaje') + ')');
      if (m.tipo === 'plantilla' && t.length > 160) t = t.slice(0, 160) + '…';
      if (m.tipo === 'button' || m.tipo === 'interactive') t = 'Tocó el botón: ' + t;
      return '[' + cuando + '] ' + quien + ': ' + t;
    });
    var cab = 'Conversación con ' + nombreDe(c) + (c.especialidad ? ' · ' + c.especialidad : '') + '\nTel: +' + c.telefono + '\nEtapa: ' + c.etapa + '\n\n';
    var txt = cab + (lineas.length ? lineas.join('\n\n') : '(Sin mensajes todavía)');
    if (txt.length > 3500) txt = cab + '…\n\n' + txt.slice(txt.length - (3400 - cab.length));
    return txt;
  }
  function convAMiWhatsApp(c, b) {
    var antes = b.textContent; b.disabled = true; b.textContent = 'Cargando…';
    var cv = E.convs[c.telefono];
    var p = cv && cv._t && Date.now() - cv._t < 60000 ? Promise.resolve(cv) : api('sincronizar', c.telefono).then(function (d) { if (d && d.conv) { d.conv._t = Date.now(); E.convs[c.telefono] = d.conv; } return d && d.conv; });
    p.then(function (conv) {
      b.disabled = false; b.textContent = antes;
      var txt = textoConvInt(c, conv && conv.mensajes);
      abrirHoja('<h2 class="hoja-titulo">Conversación con ' + esc(nombreDe(c)) + '</h2>' +
        '<p class="hoja-texto">Se abre tu WhatsApp: elige tu propio chat (el que dice «Tú») o a quien se la quieras pasar, y envía.</p>' +
        '<div style="max-height:40vh;overflow:auto;white-space:pre-wrap;background:#F3F6F4;border-radius:12px;padding:10px 12px;font-size:13px;color:#3F4A45;margin-bottom:12px">' + esc(txt) + '</div>' +
        '<div class="hoja-botones"><a class="boton" style="display:flex;align-items:center;justify-content:center;text-decoration:none" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(txt) + '">Mandar a mi WhatsApp</a>' +
        '<button type="button" class="boton-sec" data-copiar-conv>Copiar texto</button></div>', function (h) {
          var bc = h.querySelector('[data-copiar-conv]');
          if (bc) bc.onclick = function () { (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { toast('Copiado ✓'); }, function () { toast('No se pudo copiar', 'error'); }); };
        });
    }).catch(function (e) { b.disabled = false; b.textContent = antes; toast(e.message, 'error'); });
  }
  // Sube screenshots del WhatsApp del asesor directo desde la tarjeta (mismo guardado que la ficha).
  function subirFotosInt(c, b) {
    elegirArchivo('image/*', false, function (fs) {
      fs = fs.slice(0, 10);
      var total = fs.length, hechas = 0, fallas = 0, txt = b.textContent;
      b.disabled = true; b.textContent = 'Subiendo 0 de ' + total + '…';
      fs.reduce(function (p, f) {
        return p.then(function () {
          return comprimirFoto(f, 2400).then(function (x) {
            return api('guardarCaptura', c.telefono, { base64: x.base64, mime: x.mime, nombre: 'captura.jpg', dataUrl: DEMO ? x.dataUrl : undefined });
          }).then(function () { hechas++; }, function () { fallas++; })
            .then(function () { b.textContent = 'Subiendo ' + (hechas + fallas) + ' de ' + total + '…'; });
        });
      }, Promise.resolve()).then(function () {
        b.disabled = false; b.textContent = txt;
        toast(fallas ? hechas + ' guardadas, ' + fallas + ' no se pudieron subir' : (hechas === 1 ? 'Foto guardada ✓' : hechas + ' fotos guardadas ✓'), fallas ? 'error' : '');
        contarFotosInt(c.telefono, true);
      });
    }, true);
  }
  function contarFotosInt(tel, forzar) {
    E.fotosInt = E.fotosInt || {};
    var guardado = E.fotosInt[tel];
    var p = !forzar && guardado && Date.now() - guardado.t < 300000 ? Promise.resolve(guardado.l) : api('listarCapturas', tel).then(function (l) { E.fotosInt[tel] = { t: Date.now(), l: l || [] }; return l; });
    p.then(function (l) {
      var n = (l || []).length, s = app.querySelector('[data-int-nfotos="' + tel + '"]'); if (!s) return;
      s.textContent = n ? '📷 ' + n + (n === 1 ? ' foto' : ' fotos') + ' de seguimiento · última ' + horaCorta(l[0].hora) + (l[0].quien ? ' (' + l[0].quien + ')' : '') : '';
    }).catch(function () {});
  }
  function vistaInteresados() {
    E.telSel = ''; E.vista = 'interesados';
    if (!E.filtroInt) E.filtroInt = 'Nuevos';
    var dibujarT = null, yaDibujo = false;
    // Primera vez al instante; si luego llegan varios datos seguidos, se vuelve a dibujar una sola vez.
    function dibujar() {
      if (!yaDibujo) { yaDibujo = true; return dibujarYa(); }
      clearTimeout(dibujarT);
      dibujarT = setTimeout(function () {
        if (seccion() !== 'interesados') return;
        // Se vuelve a dibujar sin perder hasta dónde bajaste.
        var sc = scrollerDe(), top = sc ? sc.scrollTop : 0;
        dibujarYa();
        var sc2 = scrollerDe(); if (sc2 && top) sc2.scrollTop = top;
      }, 800);
    }
    function dibujarYa() {
      if (seccion() !== 'interesados') return;
      var v = vistosInt(), y = yo(), todos = listaInt();
      var nuevos = todos.filter(function (c) { return esNuevoInt(c, v); });
      var mios = y ? todos.filter(function (c) { return asesorDe(c) === y.id; }) : [];
      var l = E.filtroInt === 'Nuevos' ? nuevos : E.filtroInt === 'Míos' ? mios : todos;
      var chips = '<div class="chips claros" style="flex-wrap:wrap">' + [['Nuevos', nuevos.length]].concat(y ? [['Míos', mios.length]] : []).concat([['Todos', todos.length]]).map(function (x) {
        return '<button type="button" class="chip' + (E.filtroInt === x[0] ? ' activo' : '') + '" data-fint="' + x[0] + '">' + x[0] + ' · ' + x[1] + '</button>';
      }).join('') + '</div>';
      var tarjetas = !E.listos.chats && !todos.length ? '<p class="nota">Cargando…</p>' : !l.length ? '<p class="vacio">' + (E.filtroInt === 'Nuevos' ? 'No hay interesados nuevos. 👌' : 'No hay interesados aquí.') + '</p>' :
        l.map(function (c) {
          var nuevo = esNuevoInt(c, v), as = asesorDe(c);
          return '<section class="tarjeta" style="gap:10px' + (nuevo ? ';box-shadow:inset 4px 0 0 var(--verde),var(--sombra)' : '') + '">' +
            '<div style="display:flex;gap:12px;align-items:center">' + avatar(c) + '<div style="min-width:0;flex:1"><div style="display:flex;justify-content:space-between;gap:8px"><b>' + esc(nombreDe(c)) + tempIcono(c) + '</b><span class="nota" style="margin:0;white-space:nowrap">' + esc(horaCorta(c.ultimaHora)) + '</span></div>' +
            '<div class="nota" style="margin:2px 0 0">' + esc([c.especialidad, c.etapa, as ? '👤 ' + (NOMBRE_ASESOR[as] || as) : 'Sin asesor'].filter(Boolean).join(' · ')) + (nuevo ? ' · <b style="color:var(--verde)">Nuevo</b>' : '') + '</div></div></div>' +
            (c.ultimoMsg ? '<div style="background:#F3F6F4;border-radius:10px;padding:8px 10px;font-size:14px;color:#3F4A45">«' + esc(c.ultimoMsg) + '»</div>' : '') +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">' +
            '<button type="button" class="boton-sec" style="height:auto;min-height:40px;padding:8px 10px" data-int-conv="' + esc(c.telefono) + '">📲 Conversación a mi WhatsApp</button>' +
            '<button type="button" class="boton-sec" style="height:auto;min-height:40px;padding:8px 10px" data-int-fotos="' + esc(c.telefono) + '">📷 Subir fotos del seguimiento</button>' +
            '<a class="boton-sec" target="_blank" rel="noopener" data-int-wa="' + esc(c.telefono) + '" href="https://wa.me/' + esc(c.telefono) + '?text=' + encodeURIComponent(textoSaludoInt(c)) + '">💬 Escribirle</a>' +
            '<a class="boton-sec" href="#chat/' + esc(c.telefono) + '" data-int-ver="' + esc(c.telefono) + '">Ver chat y ficha</a>' +
            (y && as !== y.id ? '<button type="button" class="boton-sec" style="grid-column:1/-1" data-int-tomar="' + esc(c.telefono) + '">Me lo quedo</button>' : '') + '</div>' +
            '<span class="nota" style="margin:0" data-int-nfotos="' + esc(c.telefono) + '"></span></section>';
        }).join('');
      var cuerpo = '<p class="nota" style="margin:0">Los doctores que pidieron información. «Conversación a mi WhatsApp» te manda lo que ya platicó con nosotros. «Subir fotos» guarda los screenshots de tu seguimiento.</p>' + chips + tarjetas;
      if (esCompu()) app.innerHTML = barraEscritorio() + '<div class="contenido"><div class="pagina angosta"><h1>Nuevos interesados</h1>' + cuerpo + '</div></div>';
      else app.innerHTML = '<header class="barra"><h1>Nuevos interesados</h1></header><div class="contenido"><div class="pagina">' + cuerpo + '</div></div>' + tabs();
      enlazarComunes();
      app.querySelectorAll('[data-fint]').forEach(function (b) { b.onclick = function () { E.filtroInt = b.getAttribute('data-fint'); dibujar(); }; });
      app.querySelectorAll('[data-int-wa],[data-int-ver]').forEach(function (a) { a.addEventListener('click', function () { marcarVistoInt(a.getAttribute('data-int-wa') || a.getAttribute('data-int-ver')); if (a.hasAttribute('data-int-wa')) setTimeout(dibujar, 300); }); });
      app.querySelectorAll('[data-int-conv]').forEach(function (b) { b.onclick = function () { var c = chatPorTelInt(b.getAttribute('data-int-conv')); if (c) { marcarVistoInt(c.telefono); convAMiWhatsApp(c, b); } }; });
      app.querySelectorAll('[data-int-fotos]').forEach(function (b) { b.onclick = function () { var c = chatPorTelInt(b.getAttribute('data-int-fotos')); if (c) { marcarVistoInt(c.telefono); subirFotosInt(c, b); } }; });
      app.querySelectorAll('[data-int-tomar]').forEach(function (b) { b.onclick = function () {
        var tel = b.getAttribute('data-int-tomar'), c = chatPorTelInt(tel); if (!c) return; tel = c.telefono;
        b.disabled = true;
        api('asignarAsesor', tel, y.id).then(function (nc) { c.perfil = nc.perfil; marcarVistoInt(tel); toast('Ahora es tuyo: ' + nombreDe(c)); dibujar(); })
          .catch(function (e) { b.disabled = false; toast(e.message, 'error'); });
      }; });
    }
    E.pintarInt = function () { dibujar(); app.querySelectorAll('[data-int-nfotos]').forEach(function (s) { contarFotosInt(s.getAttribute('data-int-nfotos')); }); };
    E.pintarInt();
    sincronizar().then(function () { E.pintarInt(); }).catch(function () {});
  }

  // ================================================================== SEGUIMIENTO (14 dic · reemplaza a "Nuevos interesados")
  // Tarjetas de los doctores Interesados y con Cita: prioridad, estado, próximo paso y fecha. Se guarda en la pestaña
  // "Seguimiento" de la hoja. Lo que ya se tenía se enseña al instante y se actualiza solo.
  var SEG_EST = { contacto: 'En contacto', nocontesto: 'No contestó', cita: 'Cita agendada', descartado: 'Descartado' };
  var SEG_PRI = { caliente: '🔥', tibio: '🟡', frio: '⚪' };
  var SEG_PRI_TXT = { caliente: '🔥 Caliente', tibio: '🟡 Tibio', frio: '⚪ Frío' };
  (function () { try { var g = JSON.parse(localStorage.getItem('sc_seg') || 'null'); if (g && g.items) E.seg = g; } catch (e) {} })();
  (function () {
    var st = document.createElement('style');
    st.textContent = '.seg-buscar{width:100%;box-sizing:border-box;height:42px;border:1px solid #D5DED9;border-radius:12px;padding:0 12px;font-size:16px;background:#fff;margin:4px 0 8px}' +
      '.seg-card{display:flex;flex-direction:column;gap:8px;background:#fff;border-radius:14px;padding:12px;box-shadow:var(--sombra);margin-bottom:10px;border:1px solid transparent}' +
      '.seg-card.vence{background:#FFF8DB;border-color:#F0D35B}' +
      '.seg-card.nuevo{box-shadow:inset 4px 0 0 var(--verde),var(--sombra)}' +
      '.seg-fila{display:flex;justify-content:space-between;gap:8px;align-items:flex-start}' +
      '.seg-nom{font-weight:700;font-size:15.5px;color:#1F2A25}' +
      '.seg-sub{font-size:13px;color:#5C6B64;margin-top:2px}' +
      '.seg-est{display:inline-block;font-size:12px;font-weight:600;border-radius:999px;padding:2px 9px;background:#EEF2F0;color:#3F4A45;white-space:nowrap}' +
      '.seg-est.contacto{background:#E3EEFB;color:#2A5C99}.seg-est.nocontesto{background:#FDEBD9;color:#9A5414}.seg-est.cita{background:#DDF3E6;color:#0B6B4F}.seg-est.descartado{background:#ECECEC;color:#6B6B6B}' +
      '.seg-pidio{background:#F3F6F4;border-radius:10px;padding:8px 10px;font-size:14px;color:#3F4A45;overflow-wrap:anywhere}' +
      '.seg-paso{font-size:14px;color:#1F2A25}.seg-paso b{color:#0B6B4F}.seg-card.vence .seg-paso b{color:#8A6100}' +
      '.seg-btns{display:grid;grid-template-columns:1fr 1fr 1.2fr;gap:8px}.seg-btns .boton-sec{height:auto;min-height:40px;padding:8px 6px;display:flex;align-items:center;justify-content:center;text-decoration:none;font-size:14px}' +
      '.seg-nuevo{white-space:nowrap;font-size:11px;font-weight:700;color:#fff;background:var(--verde);border-radius:6px;padding:1px 6px;margin-left:6px;vertical-align:2px}' +
      '.seg-ops{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin:6px 0 12px}.seg-ops.tres{grid-template-columns:repeat(3,1fr)}' +
      '.seg-op{border:1.5px solid #D5DED9;background:#fff;border-radius:12px;padding:10px 6px;font-size:14.5px;color:#1F2A25;cursor:pointer}' +
      '.seg-op.sel{border-color:#0B6B4F;background:#EAF5EF;color:#0B6B4F;font-weight:600}' +
      '.seg-lbl{display:block;font-size:13px;font-weight:600;color:#5C6B64;margin:4px 0 6px}' +
      '.seg-rapidas{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 10px}.seg-rapidas button{border:1px solid #D5DED9;background:#fff;border-radius:999px;padding:5px 11px;font-size:13px;color:#3F4A45;cursor:pointer}' +
      '.seg-aviso{background:#FFF4E5;border-radius:10px;padding:8px 10px;font-size:13px;color:#8A4B00;margin:4px 0 10px}' +
      '.seg-check{display:flex;gap:10px;align-items:center;font-size:14.5px;margin:4px 0 12px}' +
      '.seg-dos{display:grid;grid-template-columns:1fr 1fr;gap:8px}';
    document.head.appendChild(st);
  })();
  function segYo() { var y = yo(); return y ? y.id : 'diego'; }
  function segHoy(dias) { var d = new Date(); d.setDate(d.getDate() + (dias || 0)); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function segFechaBonita(f) {
    if (!f) return '';
    if (f === segHoy()) return 'hoy'; if (f === segHoy(1)) return 'mañana'; if (f === segHoy(-1)) return 'ayer';
    var d = new Date(f + 'T12:00:00'); return isNaN(d) ? f : d.toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' });
  }
  function segCitaBonita(t) {
    var m = /^(\d{4}-\d{2}-\d{2}) (\d{1,2}):(\d{2})(.*)$/.exec(String(t || '')); if (!m) return t;
    var d = new Date(); d.setHours(Number(m[2]), Number(m[3]), 0, 0);
    return segFechaBonita(m[1]) + ' ' + d.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' }) + m[4];
  }
  function segVisto() { var s = E.seg; return (s && s.vistos && s.vistos[segYo()]) || 0; }
  function segEsNuevo(x, visto) {
    var t = new Date(x.ultimaEntrada || 0).getTime() || 0;
    if (!visto) return t > Date.now() - 3 * 864e5;
    return t > visto;
  }
  function segVence(x) { return !!x.fechaProxima && x.fechaProxima <= segHoy() && x.estado !== 'cita' && x.estado !== 'descartado'; }
  function segActivos() { return ((E.seg && E.seg.items) || []).filter(function (x) { return x.estado !== 'descartado'; }); }
  function nSeg() { if (!E.sesion || !E.seg) return 0; var v = segVisto(); return segActivos().filter(function (x) { return segEsNuevo(x, v) || segEsLlamada(x); }).length; }
  function segGuardarCache() { try { localStorage.setItem('sc_seg', JSON.stringify(E.seg)); } catch (e) {} }
  function cargarSeguimiento() {
    if (E.segCargando) return E.segCargando;
    E.segCargando = api('seguimientoLista').then(function (r) {
      E.segCargando = null;
      if (!r || !r.items) return E.seg;
      var vistosLocal = E.seg && E.seg.vistos || {};
      ['diego', 'humberto'].forEach(function (k) { if ((vistosLocal[k] || 0) > ((r.vistos || {})[k] || 0)) { r.vistos = r.vistos || {}; r.vistos[k] = vistosLocal[k]; } });
      E.seg = r; segGuardarCache();
      return r;
    }, function (e) { E.segCargando = null; throw e; });
    return E.segCargando;
  }
  function segPorId(id) { return segActivosYTodos().filter(function (x) { return x.id === id || x.telefono === id; })[0]; }
  function segActivosYTodos() { return (E.seg && E.seg.items) || []; }
  function segOrden(a, b) {
    var p = { caliente: 0, tibio: 1, frio: 2 }, va = segVence(a) ? 0 : 1, vb = segVence(b) ? 0 : 1;
    if (va !== vb) return va - vb;
    var pa = p[a.prioridad] == null ? 3 : p[a.prioridad], pb = p[b.prioridad] == null ? 3 : p[b.prioridad];
    if (pa !== pb) return pa - pb;
    return String(b.ultimaEntrada || b.ultimaHora || '').localeCompare(String(a.ultimaEntrada || a.ultimaHora || ''));
  }
  function segTarjeta(x, visto) {
    var nuevo = segEsNuevo(x, visto), vence = segVence(x) || segLlamadaVence(x), tel = x.telefono, llam = segEsLlamada(x);
    var est = x.estado ? '<span class="seg-est ' + esc(x.estado) + '">' + esc(SEG_EST[x.estado] || x.estado) + '</span>' : '<span class="seg-est">Sin seguimiento</span>';
    var sub = [x.especialidad, x.lote ? 'Lote ' + x.lote : '', x.etapa && x.etapa !== 'Interesado' ? x.etapa : ''].filter(Boolean).join(' · ');
    var pidio = x.pidio || x.ultimoMsg || '';
    var paso = x.estado === 'descartado' ? (x.motivoDescarte ? '<div class="seg-paso">Motivo: ' + esc(x.motivoDescarte) + '</div>' : '')
      : x.estado === 'cita' && x.citaCuando ? '<div class="seg-paso">📅 Cita: <b>' + esc(segCitaBonita(x.citaCuando)) + '</b></div>'
      : (x.proximoPaso || x.fechaProxima) ? '<div class="seg-paso">➡ ' + esc(x.proximoPaso || 'Siguiente paso') + (x.fechaProxima ? ' · <b>' + esc(vence && x.fechaProxima < segHoy() ? 'vencido (' + segFechaBonita(x.fechaProxima) + ')' : segFechaBonita(x.fechaProxima)) + '</b>' : '') + '</div>' : '';
    var quien = x.pausa ? ' · ⏸ ' + esc(NOMBRE_PAUSA[x.pausa] || x.pausa) : '';
    return '<section class="seg-card' + (vence ? ' vence' : '') + (nuevo ? ' nuevo' : '') + '" data-seg="' + esc(x.id || tel) + '">' +
      '<div class="seg-fila"><div style="min-width:0;flex:1"><div class="seg-nom"><span title="' + esc((SEG_PRI_TXT[x.prioridad] || '') + (x.prioridadManual ? ' (a mano)' : ' (automática)')) + '">' + (SEG_PRI[x.prioridad] || '⚪') + '</span> ' + esc(nombreDe(x)) + (nuevo ? '<span class="seg-nuevo">Nuevo</span>' : '') + '</div>' +
      '<div class="seg-sub">' + esc(sub) + quien + '</div></div>' +
      '<div style="text-align:right;flex:none"><div class="nota" style="margin:0 0 4px">' + esc(horaCorta(x.ultimaEntrada || x.ultimaHora)) + '</div>' + est + (llam ? '<br><button type="button" class="seg-editar-mini" data-seg-editar="' + esc(x.id || tel) + '">✏️ Editar</button>' : '') + '</div></div>' +
      (pidio ? '<div class="seg-pidio">«' + esc(pidio) + '»</div>' : '') + segLineaLlamada(x) + paso +
      '<div class="seg-btns">' + (tel ? '<a class="boton-sec" href="tel:+' + esc(tel) + '" data-seg-llamar="' + esc(x.id || tel) + '">📞 Llamar</a>' : '<span></span>') +
      (tel ? '<a class="boton-sec" href="#chat/' + esc(tel) + '">💬 Chat</a>' : '<span></span>') +
      (llam ? '<button type="button" class="boton" style="height:auto;min-height:40px;padding:8px 6px;font-size:14px" data-seg-llame="' + esc(x.id || tel) + '">✅ Ya le llamé</button>' : '<button type="button" class="boton" style="height:auto;min-height:40px;padding:8px 6px;font-size:14px" data-seg-editar="' + esc(x.id || tel) + '">✏️ Actualizar</button>') + '</div></section>';
  }
  // ================================================================== LLAMADAS PENDIENTES (15 dic · flujo info general → llamada de Humberto)
  (function () {
    var st = document.createElement('style');
    st.textContent = '.e-Llamada{background:#FFF1D6!important;color:#8A5300!important}' +
      '.seg-llam{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;font-size:13.5px;color:#8A5300;background:#FFF6E3;border-radius:10px;padding:7px 10px}' +
      '.seg-llam b{color:#6B3F00}.seg-editar-mini{border:0;background:none;color:var(--verde);font-size:12.5px;font-weight:600;padding:2px 0;cursor:pointer;margin-top:4px}' +
      '.llam-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:0 0 10px}.llam-stats div{background:#fff;border-radius:12px;padding:8px 6px;text-align:center;box-shadow:var(--sombra)}' +
      '.llam-stats b{display:block;font-size:18px;color:#1F2A25}.llam-stats span{font-size:11.5px;color:#5C6B64}';
    document.head.appendChild(st);
  })();
  function segEsLlamada(x) { return x.etapa === 'Llamada pendiente' && x.llamadaEstado !== 'hecha'; }
  function segHace(iso) {
    var t = new Date(iso).getTime(); if (!t) return '';
    var m = Math.max(0, Math.round((Date.now() - t) / 60000));
    return m < 60 ? 'hace ' + m + ' min' : m < 1440 ? 'hace ' + Math.round(m / 60) + ' h' : 'hace ' + Math.round(m / 1440) + ' d';
  }
  function segLlamadaVence(x) {
    if (!segEsLlamada(x)) return false;
    if (x.llamadaVolver) return x.llamadaVolver <= segHoy();
    return Date.now() - (new Date(x.llamadaPedida).getTime() || Date.now()) >= 24 * 3600e3;
  }
  function segLineaLlamada(x) {
    if (!segEsLlamada(x)) return '';
    var ult = { nocontesto: 'No contestó', volver: 'Quedó en volver a llamar' }[x.llamadaUltimo] || '';
    return '<div class="seg-llam">📞 <b>Pidió llamada ' + esc(segHace(x.llamadaPedida)) + '</b>' +
      (x.llamadaIntentos ? '<span>· ' + x.llamadaIntentos + (x.llamadaIntentos === 1 ? ' intento' : ' intentos') + (ult ? ' (' + esc(ult) + ')' : '') + '</span>' : '') +
      (x.llamadaVolver ? '<span>· Volver a llamar: <b>' + esc(segFechaBonita(x.llamadaVolver)) + '</b></span>' : '') + '</div>';
  }
  function yaLeLlame(x) {
    var st = { r: '' }, tel = x.telefono;
    var wa = tel ? 'https://wa.me/' + String(tel).replace(/\D/g, '') : '';
    abrirHoja('<h2 class="hoja-titulo">¿Cómo te fue con ' + esc(nombreDe(x)) + '?</h2>' +
      '<div class="seg-ops" id="llR">' + [['cita', '📅 Cita'], ['nocontesto', '📵 No contestó'], ['nointeresa', '🙅 No le interesa'], ['volver', '🔁 Volver a llamar']].map(function (o) { return '<button type="button" class="seg-op" data-r="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>' +
      '<div id="llCita" style="display:none"><span class="seg-lbl">Día y hora de la cita</span><div class="seg-dos"><input id="llF" class="campo" type="date" value="' + segHoy(1) + '"><input id="llH" class="campo" type="time" value="11:00"></div>' +
      '<div class="seg-ops tres" id="llT" style="margin-top:8px">' + ['Presencial', 'Llamada', 'Videollamada'].map(function (t, i) { return '<button type="button" class="seg-op' + (i ? '' : ' sel') + '" data-t="' + t + '">' + t + '</button>'; }).join('') + '</div>' +
      '<p class="nota" style="margin:-4px 0 10px">Se pone en el calendario de citas y el doctor pasa a etapa Cita. No se le manda mensaje.</p></div>' +
      '<div id="llNo" style="display:none"><p class="nota" style="margin:0 0 8px">Sigue en "Por llamar". Mándale un WhatsApp desde tu celular para que sepa quién le marcó.</p>' +
      (wa ? '<a class="boton-sec" href="' + esc(wa) + '" target="_blank" rel="noopener" style="display:flex;align-items:center;justify-content:center;text-decoration:none;height:42px;margin-bottom:10px">💬 Abrir su WhatsApp en mi celular</a>' : '') + '</div>' +
      '<div id="llNi" style="display:none"><div class="seg-aviso">Pasa a etapa BAJA: ya no se le podrá escribir desde Space Chat y Marco se pone en pausa.</div></div>' +
      '<div id="llVo" style="display:none"><span class="seg-lbl">¿Cuándo le vuelves a llamar?</span><input id="llV" class="campo" type="date" value="' + segHoy(1) + '">' +
      '<div class="seg-rapidas">' + [['Hoy', 0], ['Mañana', 1], ['En 3 días', 3], ['En 1 semana', 7]].map(function (r) { return '<button type="button" data-d="' + r[1] + '">' + r[0] + '</button>'; }).join('') + '</div></div>' +
      '<span class="seg-lbl">Nota (opcional)</span><input id="llNota" class="campo" placeholder="Ej. le interesa un consultorio grande, prefiere tarde">' +
      '<div class="hoja-botones" style="margin-top:12px"><button class="boton-sec" data-x="no">Cancelar</button><button class="boton" data-x="si" disabled>Guardar</button></div>', function (h) {
      function q(s) { return h.querySelector(s); }
      function marcar() {
        h.querySelectorAll('#llR .seg-op').forEach(function (o) { o.classList.toggle('sel', o.getAttribute('data-r') === st.r); });
        q('#llCita').style.display = st.r === 'cita' ? '' : 'none';
        q('#llNo').style.display = st.r === 'nocontesto' ? '' : 'none';
        q('#llNi').style.display = st.r === 'nointeresa' ? '' : 'none';
        q('#llVo').style.display = st.r === 'volver' ? '' : 'none';
        q('[data-x="si"]').disabled = !st.r;
      }
      h.querySelectorAll('#llR .seg-op').forEach(function (o) { o.onclick = function () { st.r = o.getAttribute('data-r'); marcar(); }; });
      h.querySelectorAll('#llT .seg-op').forEach(function (o) { o.onclick = function () { h.querySelectorAll('#llT .seg-op').forEach(function (k) { k.classList.toggle('sel', k === o); }); }; });
      h.querySelectorAll('#llVo [data-d]').forEach(function (b) { b.onclick = function () { q('#llV').value = segHoy(Number(b.getAttribute('data-d'))); }; });
      marcar();
      q('[data-x="no"]').onclick = function () { cerrarHoja(); };
      q('[data-x="si"]').onclick = function () {
        var bt = this, d = { quien: segYo(), nota: q('#llNota').value.trim() };
        if (st.r === 'cita') { d.fecha = q('#llF').value; d.hora = q('#llH').value; var t = h.querySelector('#llT .seg-op.sel'); d.tipo = t ? t.getAttribute('data-t') : 'Presencial'; if (!d.fecha || !d.hora) return toast('Pon el día y la hora de la cita', 'error'); }
        if (st.r === 'volver') { d.volver = q('#llV').value; if (!d.volver) return toast('Pon cuándo le vuelves a llamar', 'error'); }
        var seguir = function () {
          bt.disabled = true; bt.textContent = 'Guardando…';
          api('llamadaResultado', x.id || x.telefono, st.r, d).then(function (nx) {
            cerrarHoja();
            ['prioridad', 'prioridadManual', 'estado', 'proximoPaso', 'fechaProxima', 'motivoDescarte', 'quien', 'cuando', 'citaCuando', 'etapa', 'pausa', 'llamadaEstado', 'llamadaPedida', 'llamadaIntentos', 'llamadaUltimo', 'llamadaVolver'].forEach(function (k) { if (nx && nx[k] !== undefined) x[k] = nx[k]; });
            if (nx && nx.llamada) { x.llamadaEstado = nx.llamada.estado; x.llamadaIntentos = nx.llamada.intentos; x.llamadaUltimo = nx.llamada.ultimo; x.llamadaVolver = nx.llamada.volver; }
            segGuardarCache();
            if (nx && nx.etapa && x.telefono) aplicarEtapa(x.telefono, nx.etapa);
            if (x.telefono && st.r === 'nointeresa') ponerPausaLocal(x.telefono, nx && nx.pausa || segYo());
            if (E.pintarSeg) E.pintarSeg();
            segPuntoTab();
            toast({ cita: '✅ Cita guardada', nocontesto: 'Guardado: sigue en Por llamar', nointeresa: 'Guardado: pasó a BAJA', volver: 'Guardado: te lo recuerdo ese día' }[st.r] || 'Guardado ✓');
            E.llamStats = null; cargarLlamStats();
          }).catch(function (e) { bt.disabled = false; bt.classList.remove('btn-cargando'); bt.textContent = 'Guardar'; toast('No se guardó: ' + e.message, 'error'); });
        };
        if (st.r === 'nointeresa') confirmar('¿' + nombreDe(x) + ' no está interesado?', 'Pasa a BAJA y Marco deja de escribirle.', 'Sí, no le interesa', true).then(function (si) { if (si) seguir(); });
        else seguir();
      };
    });
  }
  function cargarLlamStats() {
    if (E.llamStatsPidiendo || !E.sesion) return;
    E.llamStatsPidiendo = true;
    api('llamadasLista').then(function (r) { E.llamStats = r && r.stats; E.llamStatsPidiendo = false; if (E.pintarSeg) E.pintarSeg(); }).catch(function () { E.llamStatsPidiendo = false; });
  }
  function htmlLlamStats() {
    var s = E.llamStats; if (!s) return '';
    return '<div class="llam-stats"><div><b>' + s.pidieron + '</b><span>Pidieron llamada</span></div><div><b>' + s.logradas + '</b><span>Contestaron</span></div><div><b>' + s.citas + '</b><span>Citas</span></div><div><b>' + s.noInteresa + '</b><span>No interesa</span></div></div>';
  }

  function vistaSeguimiento() {
    // "Nuevo" = llegó después de la última vez que TÚ abriste Seguimiento (se guarda en el cerebro, sirve en cualquier aparato).
    if (E.vista !== 'seguimiento' || E.segVistoAntes == null) E.segVistoAntes = segVisto();
    E.telSel = ''; E.vista = 'seguimiento';
    if (!E.filtroSeg) E.filtroSeg = 'todos';
    var cuerpo = '<input id="segBuscar" class="seg-buscar" type="search" placeholder="Buscar doctor…" autocomplete="off" value="' + esc(E.segBusca || '') + '">' +
      '<div class="chips claros" id="segChips" style="flex-wrap:wrap"></div><div id="segLista"></div>';
    if (esCompu()) app.innerHTML = barraEscritorio() + '<div class="contenido"><div class="pagina angosta"><h1>Seguimiento</h1>' + cuerpo + '</div></div>';
    else app.innerHTML = '<header class="barra"><h1>Seguimiento</h1></header><div class="contenido"><div class="pagina">' + cuerpo + '</div></div>' + tabs();
    enlazarComunes();
    var inp = $('segBuscar');
    inp.oninput = function () { E.segBusca = inp.value; dibujarLista(); };
    function dibujarLista() {
      if (seccion() !== 'seguimiento' || !$('segLista')) return;
      var todos = segActivosYTodos(), activos = todos.filter(function (x) { return x.estado !== 'descartado'; }), v = E.segVistoAntes;
      var grupos = {
        llamar: activos.filter(segEsLlamada).sort(function (a, b) { return String(a.llamadaVolver || a.llamadaPedida).localeCompare(String(b.llamadaVolver || b.llamadaPedida)); }),
        todos: activos,
        calientes: activos.filter(function (x) { return x.prioridad === 'caliente'; }),
        nuevos: activos.filter(function (x) { return segEsNuevo(x, v); }),
        hoy: activos.filter(segVence),
        descartados: todos.filter(function (x) { return x.estado === 'descartado'; })
      };
      if (!E.filtroSegManual) E.filtroSeg = grupos.llamar.length ? 'llamar' : (E.filtroSeg === 'llamar' ? 'todos' : E.filtroSeg);
      var nombres = [['llamar', '📞 Por llamar'], ['todos', 'Todos'], ['calientes', '🔥 Calientes'], ['nuevos', '🆕 Nuevos'], ['hoy', '📅 Me toca hoy'], ['descartados', 'Descartados']];
      $('segChips').innerHTML = nombres.map(function (n) { return '<button type="button" class="chip' + (E.filtroSeg === n[0] ? ' activo' : '') + '" data-fseg="' + n[0] + '">' + n[1] + ' · ' + grupos[n[0]].length + '</button>'; }).join('');
      $('segChips').querySelectorAll('[data-fseg]').forEach(function (b) { b.onclick = function () { E.filtroSeg = b.getAttribute('data-fseg'); E.filtroSegManual = true; dibujarLista(); var sc = scrollerDe(); if (sc) sc.scrollTop = 0; }; });
      var q = sinAcentos(E.segBusca || '').trim(), l = (grupos[E.filtroSeg] || activos).slice();
      if (q) l = l.filter(function (x) { return sinAcentos(nombreDe(x) + ' ' + (x.especialidad || '')).indexOf(q) >= 0; });
      if (E.filtroSeg !== 'llamar') l.sort(segOrden);
      var html = !E.seg ? '<p class="nota">Cargando…</p>' : !l.length ? '<p class="vacio">' + (q ? 'Nadie con ese nombre aquí.' : E.filtroSeg === 'hoy' ? 'Nada pendiente para hoy. 👌' : E.filtroSeg === 'llamar' ? 'No hay llamadas pendientes. 👌' : E.filtroSeg === 'nuevos' ? 'No hay nada nuevo. 👌' : 'No hay doctores aquí.') + '</p>'
        : l.map(function (x) { return segTarjeta(x, v); }).join('');
      if (E.filtroSeg === 'llamar' && E.seg) html = htmlLlamStats() + html;
      var lista = $('segLista');
      if (lista.getAttribute('data-html') === html) return;
      lista.setAttribute('data-html', html); lista.innerHTML = html;
      lista.querySelectorAll('[data-seg-editar]').forEach(function (b) { b.onclick = function () { var x = segPorId(b.getAttribute('data-seg-editar')); if (x) editarSeguimiento(x); }; });
      lista.querySelectorAll('[data-seg-llame]').forEach(function (b) { b.onclick = function () { var x = segPorId(b.getAttribute('data-seg-llame')); if (x) yaLeLlame(x); }; });
    }
    E.pintarSeg = dibujarLista;
    dibujarLista();
    cargarLlamStats();
    cargarSeguimiento().then(function () {
      dibujarLista();
      var yoId = segYo();
      api('seguimientoVisto', yoId).then(function (r) { if (E.seg && r) { E.seg.vistos = E.seg.vistos || {}; E.seg.vistos[yoId] = r.visto; segGuardarCache(); segPuntoTab(); } }).catch(function () {});
    }).catch(function (e) { if (!E.seg) { var l = $('segLista'); if (l) l.innerHTML = '<p class="vacio">No se pudo cargar: ' + esc(e.message) + '</p>'; } });
  }
  function editarSeguimiento(x) {
    var st = { prioridad: x.prioridadManual ? x.prioridad : '', estado: x.estado || '', atiendo: false };
    var hora0 = '11:00', fecha0 = segHoy(1), tipo0 = 'Presencial';
    // 21 dic: si ya tiene cita, se puede corregir (día, hora o tipo) o cancelar. Los datos de la cita salen de lo guardado y del calendario.
    var tieneCita = x.estado === 'cita' || x.etapa === 'Cita', citaEv = null;
    var mC = /^(\d{4}-\d{2}-\d{2}) (\d{1,2}):(\d{2})(?: · (.+))?$/.exec(String(x.citaCuando || ''));
    if (mC) { fecha0 = mC[1]; hora0 = ('0' + mC[2]).slice(-2) + ':' + mC[3]; if (/llamada|video/i.test(mC[4] || '')) tipo0 = /video/i.test(mC[4]) ? 'Videollamada' : 'Llamada'; }
    var orig = { f: fecha0, h: hora0, t: tipo0 };
    abrirHoja('<h2 class="hoja-titulo">' + esc(nombreDe(x)) + '</h2>' +
      '<span class="seg-lbl">Prioridad</span><div class="seg-ops tres" id="sgPri">' + ['caliente', 'tibio', 'frio'].map(function (p) { return '<button type="button" class="seg-op" data-p="' + p + '">' + SEG_PRI_TXT[p] + '</button>'; }).join('') + '</div>' +
      '<p class="nota" id="sgPriNota" style="margin:-6px 0 10px"></p>' +
      '<span class="seg-lbl">¿Cómo va?</span><div class="seg-ops" id="sgEst">' + ['contacto', 'nocontesto', 'cita', 'descartado'].map(function (e) { return '<button type="button" class="seg-op" data-e="' + e + '">' + SEG_EST[e] + '</button>'; }).join('') + '</div>' +
      '<div id="sgCita" style="display:none">' +
      (tieneCita ? '<div class="seg-cita-actual" id="sgCitaActual">📅 <b>Cita actual:</b> <span id="sgCitaTxt">' + esc(x.citaCuando ? segCitaBonita(x.citaCuando) : 'buscando en el calendario…') + '</span></div>' : '') +
      '<span class="seg-lbl">' + (tieneCita ? '¿Hay un error? Corrige el día, la hora o el tipo' : 'Día y hora de la cita') + '</span><div class="seg-dos"><input id="sgCitaF" class="campo" type="date" value="' + fecha0 + '"><input id="sgCitaH" class="campo" type="time" value="' + hora0 + '"></div>' +
      '<div class="seg-ops tres" id="sgTipo" style="margin-top:8px">' + ['Presencial', 'Llamada', 'Videollamada'].map(function (t) { return '<button type="button" class="seg-op' + (t === tipo0 ? ' sel' : '') + '" data-t="' + t + '">' + t + '</button>'; }).join('') + '</div>' +
      '<p class="nota" style="margin:-4px 0 10px">' + (tieneCita ? 'Si cambias algo, la cita se mueve en tu calendario y en el de Humberto. No se le manda mensaje al doctor.' : 'Se pone en el calendario de citas y el doctor pasa a etapa Cita. No se le manda mensaje.') + '</p>' +
      (tieneCita ? '<button type="button" class="boton-sec peligro-sec ancho" id="sgCitaCancelar" style="margin:0 0 12px">🗑 Cancelar la cita</button>' : '') + '</div>' +
      '<div id="sgDesc" style="display:none"><span class="seg-lbl">¿Por qué se descarta?</span><input id="sgMotivo" class="campo" placeholder="Ej. ya compró en otro lado" value="' + esc(x.motivoDescarte || '') + '">' +
      '<div class="seg-aviso">Pasa a etapa BAJA: ya no se le podrá escribir desde Space Chat y Marco se pone en pausa.</div></div>' +
      '<div id="sgPasoBox"><span class="seg-lbl">Próximo paso</span><input id="sgPaso" class="campo" placeholder="Ej. llamarle para fijar cita" value="' + esc(x.proximoPaso || '') + '">' +
      '<span class="seg-lbl" style="margin-top:10px">¿Cuándo?</span><input id="sgFecha" class="campo" type="date" value="' + esc(x.fechaProxima || '') + '">' +
      '<div class="seg-rapidas">' + [['Hoy', 0], ['Mañana', 1], ['En 3 días', 3], ['En 1 semana', 7]].map(function (r) { return '<button type="button" data-d="' + r[1] + '">' + r[0] + '</button>'; }).join('') + '<button type="button" data-d="">Sin fecha</button></div></div>' +
      (x.pausa ? '<p class="nota" style="margin:0 0 12px">⏸ Marco ya está en pausa con este doctor (lo atiende ' + esc(NOMBRE_PAUSA[x.pausa] || x.pausa) + ').</p>'
        : '<label class="seg-check"><input type="checkbox" id="sgAtiendo"> Lo atiendo yo (Marco deja de escribirle)</label>') +
      '<div class="hoja-botones"><button class="boton-sec" data-r="no">Cancelar</button><button class="boton" data-r="si">Guardar</button></div>', function (h) {
      function q(s) { return h.querySelector(s); }
      function marcar() {
        h.querySelectorAll('#sgPri .seg-op').forEach(function (o) { o.classList.toggle('sel', (st.prioridad || x.prioridadAuto) === o.getAttribute('data-p')); });
        q('#sgPriNota').textContent = st.prioridad ? 'Puesta a mano. Toca la misma otra vez para volver a la automática.' : 'Automática (según lo que ha escrito el doctor).';
        h.querySelectorAll('#sgEst .seg-op').forEach(function (o) { o.classList.toggle('sel', st.estado === o.getAttribute('data-e')); });
        q('#sgCita').style.display = st.estado === 'cita' ? '' : 'none';
        q('#sgDesc').style.display = st.estado === 'descartado' ? '' : 'none';
        q('#sgPasoBox').style.display = st.estado === 'descartado' ? 'none' : '';
      }
      h.querySelectorAll('#sgPri .seg-op').forEach(function (o) { o.onclick = function () { var p = o.getAttribute('data-p'); st.prioridad = st.prioridad === p ? '' : p; marcar(); }; });
      h.querySelectorAll('#sgEst .seg-op').forEach(function (o) { o.onclick = function () { var e = o.getAttribute('data-e'); st.estado = st.estado === e ? '' : e; marcar(); }; });
      h.querySelectorAll('#sgTipo .seg-op').forEach(function (o) { o.onclick = function () { h.querySelectorAll('#sgTipo .seg-op').forEach(function (k) { k.classList.toggle('sel', k === o); }); }; });
      h.querySelectorAll('.seg-rapidas [data-d]').forEach(function (b) { b.onclick = function () { var d = b.getAttribute('data-d'); q('#sgFecha').value = d === '' ? '' : segHoy(Number(d)); }; });
      if (tieneCita && !st.estado) st.estado = 'cita';
      marcar();
      q('[data-r="no"]').onclick = function () { cerrarHoja(); };
      function tipoSel() { var t = h.querySelector('#sgTipo .seg-op.sel'); return t ? t.getAttribute('data-t') : 'Presencial'; }
      function citaCambio() { return q('#sgCitaF').value !== orig.f || q('#sgCitaH').value !== orig.h || tipoSel() !== orig.t; }
      // La cita real (la del calendario). Si la encuentra y no había fecha guardada, llena los campos con ella.
      if (tieneCita) api('citasDoctor', x.id || x.telefono).then(function (l) {
        if (!$('sgCitaActual') || !h.isConnected) return;
        var prox = (l || []).filter(function (e) { return e && e.fecha; });
        citaEv = prox[0] || null;
        if (!citaEv) { if (!x.citaCuando) q('#sgCitaTxt').textContent = 'no la encontré en el calendario'; return; }
        q('#sgCitaTxt').textContent = segCitaBonita(citaEv.fecha + ' ' + citaEv.hora + (citaEv.tipo ? ' · ' + citaEv.tipo : '')) + (prox.length > 1 ? ' (tiene ' + prox.length + ' citas; se cambia la más próxima)' : '');
        if (!citaCambio()) { orig = { f: citaEv.fecha, h: citaEv.hora, t: citaEv.tipo || orig.t }; q('#sgCitaF').value = orig.f; q('#sgCitaH').value = orig.h; h.querySelectorAll('#sgTipo .seg-op').forEach(function (k) { k.classList.toggle('sel', k.getAttribute('data-t') === orig.t); }); }
      }).catch(function () { var t = $('sgCitaTxt'); if (t && !x.citaCuando) t.textContent = 'sin datos del calendario'; });
      var bCan = q('#sgCitaCancelar');
      if (bCan) bCan.onclick = function () {
        confirmar('¿Cancelar la cita de ' + nombreDe(x) + '?', 'Se borra de tu calendario y del de Humberto, y el doctor regresa a Interesado. No se le manda mensaje.', 'Sí, cancelar cita', true).then(function (si) {
          if (!si) return;
          api('citaCancelar', x.id || x.telefono, { eventoId: citaEv && citaEv.eventoId || '', quien: segYo() }).then(function (nx) {
            ['estado', 'proximoPaso', 'fechaProxima', 'citaCuando', 'etapa'].forEach(function (k) { if (nx && nx[k] !== undefined) x[k] = nx[k]; });
            segGuardarCache(); if (nx && nx.etapa && x.telefono) aplicarEtapa(x.telefono, nx.etapa);
            if (E.pintarSeg) E.pintarSeg();
            toast('Cita cancelada ✓' + (nx && nx.avisos && nx.avisos.length ? ' · ' + nx.avisos.join(' · ') : ''));
          }).catch(function (e) { toast('No se canceló: ' + e.message, 'error'); });
        });
      };
      q('[data-r="si"]').onclick = function () {
        var bt = this, cambios = { quien: segYo() };
        if (st.prioridad !== (x.prioridadManual ? x.prioridad : '')) cambios.prioridad = st.prioridad;
        if (st.estado !== (x.estado || '')) cambios.estado = st.estado;
        var moverCita = null;
        if (st.estado === 'cita' && tieneCita) {
          // Ya tenía cita: no se crea otra; si cambiaste algo, se corrige la que ya está.
          if (citaCambio()) {
            moverCita = { eventoId: citaEv && citaEv.eventoId || '', fecha: q('#sgCitaF').value, hora: q('#sgCitaH').value, tipo: tipoSel(), quien: segYo() };
            if (!moverCita.fecha || !moverCita.hora) return toast('Pon el día y la hora de la cita', 'error');
            delete cambios.estado; // citaCambiar ya la deja como "Cita agendada"
          }
        } else if (st.estado === 'cita' && x.estado !== 'cita') {
          cambios.citaFecha = q('#sgCitaF').value; cambios.citaHora = q('#sgCitaH').value;
          cambios.citaTipo = tipoSel();
          if (!cambios.citaFecha || !cambios.citaHora) return toast('Pon el día y la hora de la cita', 'error');
        }
        if (st.estado === 'descartado') {
          cambios.motivoDescarte = q('#sgMotivo').value.trim();
          if (!cambios.motivoDescarte) return toast('Escribe por qué se descarta', 'error');
        } else {
          var paso = q('#sgPaso').value.trim(), f = q('#sgFecha').value;
          if (paso !== (x.proximoPaso || '')) cambios.proximoPaso = paso;
          if (f !== (x.fechaProxima || '')) cambios.fechaProxima = f;
        }
        var ck = q('#sgAtiendo'); if (ck && ck.checked) cambios.atiendo = segYo();
        if (Object.keys(cambios).length === 1 && !moverCita) return cerrarHoja();
        var seguir = function () {
          bt.disabled = true; bt.classList.add('btn-cargando'); bt.textContent = moverCita ? 'Cambiando la cita…' : 'Guardando…';
          var paso1 = moverCita ? api('citaCambiar', x.id || x.telefono, moverCita) : Promise.resolve(null);
          paso1.then(function (rc) {
            if (rc) { ['citaCuando', 'estado', 'etapa'].forEach(function (k) { if (rc[k] !== undefined) x[k] = rc[k]; }); }
            if (Object.keys(cambios).length === 1) return rc;
            return api('seguimientoGuardar', x.id || x.telefono, cambios).then(function (nx) { if (rc && nx) nx.avisos = (rc.avisos || []).concat(nx.avisos || []); return nx; });
          }).then(function (nx) {
            cerrarHoja();
            ['prioridad', 'prioridadManual', 'estado', 'proximoPaso', 'fechaProxima', 'motivoDescarte', 'quien', 'cuando', 'citaCuando', 'etapa', 'pausa'].forEach(function (k) { if (nx && nx[k] !== undefined) x[k] = nx[k]; });
            if (nx && !nx.prioridadManual) x.prioridad = x.prioridadAuto;
            segGuardarCache();
            if (nx && nx.etapa && x.telefono) aplicarEtapa(x.telefono, nx.etapa);
            if (x.telefono && (cambios.atiendo || cambios.estado === 'descartado')) ponerPausaLocal(x.telefono, nx && nx.pausa || cambios.atiendo || segYo());
            if (E.pintarSeg) E.pintarSeg();
            toast('Guardado ✓' + (nx && nx.avisos && nx.avisos.length ? ' · ' + nx.avisos.join(' · ') : ''));
          }).catch(function (e) { bt.disabled = false; bt.classList.remove('btn-cargando'); bt.textContent = 'Guardar'; toast('No se guardó: ' + e.message, 'error'); });
        };
        if (cambios.estado === 'descartado') confirmar('¿Descartar a ' + nombreDe(x) + '?', 'Pasa a BAJA y Marco deja de escribirle.', 'Descartar', true).then(function (si) { if (si) seguir(); });
        else seguir();
      };
    });
  }
  // Se carga solo al abrir la app (para el contador de la pestaña) y cada minuto mientras estás en Seguimiento.
  function segPuntoTab() {
    var n = nSeg();
    document.querySelectorAll('a[href="#seguimiento"]').forEach(function (a) {
      var p = a.querySelector('.punto,.contador');
      if (!n) { if (p) p.remove(); return; }
      if (p) p.textContent = n;
      else a.insertAdjacentHTML('beforeend', a.classList.contains('tab') ? '<span class="punto">' + n + '</span>' : ' <span class="contador mini">' + n + '</span>');
    });
  }
  setTimeout(function () { if (E.sesion) cargarSeguimiento().then(segPuntoTab).catch(function () {}); }, 3500);
  setInterval(function () { if (E.sesion && !document.hidden && seccion() === 'seguimiento') cargarSeguimiento().then(function () { if (E.pintarSeg) E.pintarSeg(); }).catch(function () {}); }, 60000);

  // ---------- Equipo: chat interno de Diego y Humberto con Marco
  function miNombreEq() { var y = yo(); return y ? (y.corto || y.nombre) : (DEMO ? 'Yo' : ''); }
  function vistoEq() { try { return Number(localStorage.getItem('sc_eq_visto')) || 0; } catch (e) { return 0; } }
  function marcarVistoEq() {
    var ult = E.eq.lista.length ? E.eq.lista[E.eq.lista.length - 1].hora : 0;
    try { if (ult > vistoEq()) localStorage.setItem('sc_eq_visto', String(ult)); } catch (e) {}
  }
  function nEq() {
    var v = vistoEq(), yo_ = miNombreEq();
    return E.eq.lista.filter(function (m) { return m.hora > v && m.quien !== yo_; }).length;
  }
  function cargarEquipo() {
    return api('equipoLista').then(function (l) {
      var antes = E.eq.lista.length ? E.eq.lista[E.eq.lista.length - 1].hora + '|' + E.eq.lista.length : '';
      var primera = !E.eq.cargado;
      E.eq.lista = (l || []).concat(E.eq.lista.filter(function (m) { return m.pendiente; })); E.eq.cargado = true;
      try { localStorage.setItem('sc_eq_lista', JSON.stringify((l || []).slice(-60))); } catch (e) {}
      var ahora = E.eq.lista.length ? E.eq.lista[E.eq.lista.length - 1].hora + '|' + E.eq.lista.length : '';
      if (seccion() === 'equipo') { if (antes !== ahora || primera || !E.eq.pintado) pintarMsgsEquipo(); marcarVistoEq(); }
      var tb = app.querySelector('.tabs'); if (tb) tb.outerHTML = tabs();
      return l;
    });
  }
  // Con 6 pestañas en el celular, las letras van un poco más chicas para que quepan.
  (function () { var st = document.createElement('style'); st.textContent = '#eqForm{margin-bottom:var(--eq-tabs,0px)} #eqForm.escribiendo{margin-bottom:0} #eqForm.escribiendo ~ .tabs{display:none} .tabs .tab span{font-size:10px;letter-spacing:-.2px;white-space:nowrap}'; document.head.appendChild(st); })();
  // Abre al instante con lo último guardado en el aparato y lo actualiza al entrar a la app.
  try { var eqGuardado = JSON.parse(localStorage.getItem('sc_eq_lista') || '[]'); if (eqGuardado && eqGuardado.length) E.eq.lista = eqGuardado; } catch (e) {}
  setTimeout(function () { if (E.sesion) cargarEquipo().catch(function () {}); }, 2500);
  // Revisa el chat Equipo cada minuto (cada 5-10 s si lo estás viendo) para el contador y los mensajes nuevos.
  setInterval(function () {
    if (!E.sesion || document.hidden) return;
    var viendo = seccion() === 'equipo', rapido = E.eq.rapidoHasta && Date.now() < E.eq.rapidoHasta;
    E.eq.tick = (E.eq.tick || 0) + 1;
    if (viendo && (rapido || E.eq.tick % 2 === 0)) cargarEquipo().catch(function () {});
    else if (!viendo && E.eq.tick % 12 === 0) cargarEquipo().catch(function () {});
  }, 5000);
  var TIPO_EQ = { imagen: 'image', audio: 'audio', documento: 'document' };
  // Texto que el cerebro pone solo cuando no escribiste nada (no se repite debajo de la foto o el documento).
  function textoAutoEq(m) { var a = m.archivo || {}; return (a.tipo === 'imagen' && m.texto === '📷 Foto') || (a.tipo === 'documento' && m.texto === '📄 ' + a.nombre); }
  function globosEquipo() {
    var yo_ = miNombreEq(), html = '', ultimoDia = '';
    if (!E.eq.lista.length) return '<p class="vacio">' + (E.eq.cargado ? 'Aquí platican con Marco. Por ejemplo: «Marco, a la Dra. Romero la atiendo yo» o «¿a quién le escribiste hoy?». También puedes mandarle fotos, notas de voz y documentos.' : 'Cargando…') + '</p>';
    E.eq.lista.forEach(function (m) {
      var d = dia(m.hora);
      if (d !== ultimoDia) { html += '<div class="aviso-centro">' + esc(d) + '</div>'; ultimoDia = d; }
      var mio = m.quien === yo_, a = m.archivo, medio = '';
      if (a && TIPO_EQ[a.tipo]) medio = medioHtml({ tipo: TIPO_EQ[a.tipo], archivo: a.id ? { id: a.id, mime: a.mime, nombre: a.nombre } : { mime: a.mime, nombre: a.nombre }, local: m.local });
      var txt = m.texto && !(a && textoAutoEq(m)) ? '<span class="txt">' + esc(m.texto) + '</span>' : '';
      html += '<div class="globo ' + (mio ? 'salida' : 'entrada') + (medio ? ' con-medio' : '') + (m.pendiente ? ' pendiente' : '') + '">' +
        (mio ? '' : '<span class="marca">' + (m.quien === 'Marco' ? '🤖 Marco' : '👤 ' + esc(m.quien)) + '</span>') +
        medio + txt + '<span class="meta">' + (m.pendiente ? (a ? 'Subiendo…' : 'Enviando…') : hora(m.hora)) + '</span></div>';
    });
    var ult = E.eq.lista[E.eq.lista.length - 1];
    if (marcoPensando()) html += '<div class="globo entrada eq-escribiendo" aria-label="Marco está escribiendo"><span class="marca">🤖 Marco</span><span class="eq-puntos"><i></i><i></i><i></i></span></div>';
    return html;
  }
  // ¿Marco está pensando? Cuando el último mensaje es tuyo o de Humberto (y no es un aviso de pausa), de hace menos de 5 minutos.
  function marcoPensando() {
    var u = E.eq.lista[E.eq.lista.length - 1];
    return !!(u && u.quien !== 'Marco' && !u.pendiente && Date.now() - u.hora < 5 * 60000 && !/^[⏸▶]/.test(String(u.texto || '')));
  }
  function volverDeEquipo() {
    var antes = E.rutaAnterior;
    if (antes && antes !== 'equipo' && history.length > 1) history.back(); else ir('chats');
  }
  (function () {
    var st = document.createElement('style');
    st.textContent = '.eq-panel{flex:1;min-height:0;display:flex;flex-direction:column;width:100%;background:var(--chat,#efeae2)}' +
      '@keyframes scEqEntra{from{transform:translateX(100%)}to{transform:none}}.eq-entra{animation:scEqEntra .26s cubic-bezier(.2,.8,.2,1) both}' +
      '.barra.eq-barra{display:flex!important;flex-direction:row!important;align-items:center!important;justify-content:flex-start!important;text-align:left;gap:6px;padding-left:6px;flex-wrap:nowrap}.eq-barra .eq-volver{color:inherit;flex:none}' +
      '.eq-quien{display:flex;align-items:center;gap:10px;min-width:0}.eq-avatar{width:38px;height:38px;border-radius:50%;background:rgba(255,255,255,.18);display:flex;align-items:center;justify-content:center;font-size:20px;flex:none}' +
      '.eq-textos{display:flex;flex-direction:column;min-width:0;line-height:1.2}.eq-textos b{font-size:17px}.eq-textos small{font-size:12.5px;opacity:.85;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.eq-escribiendo{display:inline-flex;flex-direction:column;min-width:74px}' +
      '.eq-puntos{display:inline-flex;gap:5px;padding:6px 2px 2px}.eq-puntos i{width:8px;height:8px;border-radius:50%;background:#8a9a93;display:block;animation:scPunto 1.2s infinite ease-in-out}' +
      '.eq-puntos i:nth-child(2){animation-delay:.15s}.eq-puntos i:nth-child(3){animation-delay:.3s}' +
      '@keyframes scPunto{0%,60%,100%{transform:translateY(0);opacity:.45}30%{transform:translateY(-5px);opacity:1}}' +
      '@media (prefers-reduced-motion: reduce){.eq-entra{animation:none}.eq-puntos i{animation:none;opacity:.7}}';
    document.head.appendChild(st);
    // Deslizar desde la orilla izquierda en el chat con Marco = regresar (como en los chats).
    var x0 = null, y0 = 0;
    document.addEventListener('touchstart', function (e) { var t = e.touches[0]; x0 = (!esCompu() && E.vista === 'equipo' && $('eqPanel') && t.clientX < 28) ? t.clientX : null; y0 = t.clientY; }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (x0 === null) return; var t = e.touches[0], dx = t.clientX - x0, p = $('eqPanel');
      if (Math.abs(t.clientY - y0) > 40 && dx < 30) { x0 = null; if (p) p.style.transform = ''; return; }
      if (p && dx > 0) { p.classList.remove('eq-entra'); p.style.transform = 'translateX(' + dx + 'px)'; }
    }, { passive: true });
    document.addEventListener('touchend', function (e) {
      if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0, p = $('eqPanel'); x0 = null; if (!p) return;
      p.style.transition = 'transform .15s ease';
      if (dx > 90) { p.style.transform = 'translateX(100%)'; setTimeout(volverDeEquipo, 140); }
      else { p.style.transform = ''; setTimeout(function () { p.style.transition = ''; }, 160); }
    }, { passive: true });
  })();
  function pintarMsgsEquipo() {
    var est = $('eqEstado'); if (est) est.textContent = marcoPensando() ? 'escribiendo…' : 'Chat interno con Marco';
    var mm = $('eqMsgs'); if (!mm) return;
    var abajo = mm.scrollHeight - mm.scrollTop - mm.clientHeight < 80 || !E.eq.pintado;
    mm.innerHTML = globosEquipo(); E.eq.pintado = true;
    if (abajo) mm.scrollTop = mm.scrollHeight;
    if (!mm._alCargar) { mm._alCargar = true; mm.addEventListener('load', function () { if (mm.scrollHeight - mm.scrollTop - mm.clientHeight < 400) mm.scrollTop = mm.scrollHeight; }, true); }
    cargarMedios();
  }
  // Manda un texto o un archivo al chat Equipo: aparece al instante y se confirma cuando el cerebro lo guarda.
  function mandarEq(tmp, llamada) {
    E.eq.lista.push(tmp); pintarMsgsEquipo(); var mm = $('eqMsgs'); if (mm) mm.scrollTop = mm.scrollHeight;
    return llamada().then(function (l) {
      if (tmp.local && tmp.archivo) {
        for (var i = (l || []).length - 1; i >= 0; i--) {
          var a = l[i].archivo;
          if (a && a.id && !E.medios[a.id] && a.tipo === tmp.archivo.tipo) { E.medios[a.id] = { url: tmp.local, nombre: a.nombre, promesa: Promise.resolve({ url: tmp.local, nombre: a.nombre }) }; break; }
        }
      }
      var pend = E.eq.lista.filter(function (m) { return m.pendiente && m !== tmp; });
      E.eq.lista = (l || []).concat(pend); E.eq.rapidoHasta = Date.now() + 4 * 60000; pintarMsgsEquipo(); marcarVistoEq();
    }).catch(function (err) {
      E.eq.lista = E.eq.lista.filter(function (m) { return m !== tmp; }); pintarMsgsEquipo(); toast('No se envió: ' + err.message, 'error');
      throw err;
    });
  }
  function archivoEq(tipo, nombre, mime, base64, pie, local) {
    return mandarEq({ hora: Date.now(), quien: miNombreEq() || 'Yo', texto: pie || '', pendiente: true, archivo: { tipo: tipo, nombre: nombre, mime: mime }, local: local },
      function () { return api('equipoEnviarArchivo', { tipo: tipo, nombre: nombre, mime: mime, base64: base64, pie: pie || '' }); });
  }
  function fotosEq(x) {
    var files = x && x.length !== undefined && !(x instanceof Blob) ? Array.prototype.slice.call(x) : [x];
    files = files.filter(Boolean); if (!files.length) return;
    if (files.length > 10) { toast('Máximo 10 fotos a la vez', 'error'); files = files.slice(0, 10); }
    prepararEnFila(files).then(function (fotos) {
      hojaEnviar('<h2 class="hoja-titulo">' + (fotos.length > 1 ? 'Mandar ' + fotos.length + ' fotos a Marco' : 'Mandar foto a Marco') + '</h2>' +
        '<div style="display:flex;gap:6px;overflow-x:auto">' + fotos.map(function (f) { return '<img class="vista-foto" style="' + (fotos.length > 1 ? 'width:120px;height:120px;object-fit:cover;flex:none' : '') + '" src="' + f.dataUrl + '" alt="Foto">'; }).join('') + '</div>' +
        '<label class="oculto" for="pieEq">Comentario</label><input id="pieEq" class="campo" placeholder="Añade un comentario (opcional)">', function (h) {
        var pie = h.querySelector('#pieEq').value.trim();
        fotos.reduce(function (p, f, i) { return p.then(function () { return archivoEq('imagen', f.nombre, f.mime, f.base64, i === 0 ? pie : '', f.dataUrl).catch(function () {}); }); }, Promise.resolve());
      });
    }).catch(function (e) { toast(e.message, 'error'); });
  }
  function documentoEq(file) {
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) return toast('El archivo pesa más de 15 MB', 'error');
    var mb = file.size > 1048576 ? (file.size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(file.size / 1024)) + ' KB';
    hojaEnviar('<h2 class="hoja-titulo">Mandar documento a Marco</h2><div class="medio doc grande"><span class="medio-ic">' + ICON.documento + '</span><span class="medio-textos"><b>' + esc(file.name) + '</b><span>' + mb + '</span></span></div>', function () {
      leerBase64(file).then(function (f) { archivoEq('documento', file.name, file.type || 'application/octet-stream', f.base64, ''); }).catch(function (e) { toast(e.message, 'error'); });
    });
  }
  // Nota de voz: igual que en los chats. Marco la recibe pasada a texto.
  function vozEq() {
    var form = $('eqForm');
    if (!form || form.querySelector('.grabando')) return;
    if (!navigator.mediaDevices || !window.MediaRecorder) return toast('Este aparato no deja grabar audio aquí', 'error');
    var tipos = ['audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm;codecs=opus', 'audio/aac'], mime = '';
    for (var i = 0; i < tipos.length; i++) if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(tipos[i])) { mime = tipos[i]; break; }
    if (!mime) return toast('Este navegador no puede grabar audio', 'error');
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      var rec = new MediaRecorder(stream, { mimeType: mime }), partes = [], inicio = Date.now(), cancelado = false;
      var barra = document.createElement('div'); barra.className = 'grabando';
      barra.innerHTML = '<button type="button" class="extra-btn" data-g="cancelar" aria-label="Cancelar">' + ICON.basura + '</button><span class="grab-punto"></span><span class="grab-tiempo">0:00</span><span class="grab-texto">Grabando…</span><button type="button" class="enviar" data-g="enviar" aria-label="Enviar nota de voz">' + ICON.mandar + '</button>';
      form.appendChild(barra);
      var reloj = setInterval(function () { var sg = Math.floor((Date.now() - inicio) / 1000); barra.querySelector('.grab-tiempo').textContent = Math.floor(sg / 60) + ':' + String(sg % 60).padStart(2, '0'); }, 500);
      var salir = function () { if (rec.state !== 'inactive') { cancelado = true; rec.stop(); } };
      window.addEventListener('hashchange', salir, { once: true });
      rec.ondataavailable = function (e) { if (e.data && e.data.size) partes.push(e.data); };
      rec.onstop = function () {
        clearInterval(reloj); stream.getTracks().forEach(function (t) { t.stop(); }); barra.remove();
        if (cancelado || !partes.length) return;
        var blob = new Blob(partes, { type: mime.split(';')[0] });
        var nombre = 'audio' + (mime.indexOf('ogg') > -1 ? '.ogg' : mime.indexOf('webm') > -1 ? '.webm' : '.m4a');
        leerBase64(blob).then(function (f) { archivoEq('audio', nombre, blob.type, f.base64, '', URL.createObjectURL(blob)).catch(function () {}); });
      };
      barra.querySelector('[data-g="cancelar"]').onclick = function () { cancelado = true; rec.stop(); };
      barra.querySelector('[data-g="enviar"]').onclick = function () { rec.stop(); };
      rec.start();
    }).catch(function () { toast('No hay permiso para usar el micrófono', 'error'); });
  }
  function vistaEquipo() {
    E.telSel = ''; E.vista = 'equipo'; E.eq.pintado = false;
    var nota = '<div class="aviso-centro" style="text-transform:none;max-width:520px;text-align:center">Chat interno con Marco. Los doctores no ven nada de aquí. Dile a quién atiendes tú, pregúntale qué ha hecho o pídele que regrese con un doctor.</div>';
    var caja = '<form class="redactar" id="eqForm" autocomplete="off"><div class="escribir">' +
      '<button type="button" class="extra-btn" id="eqMas" aria-label="Adjuntar">' + ICON.mas + '</button>' +
      '<label class="oculto" for="eqTxt">Escríbele a Marco</label><textarea id="eqTxt" rows="1" placeholder="Escríbele a Marco"></textarea>' +
      '<button type="button" class="extra-btn solo-cel" id="eqCamara" aria-label="Cámara">' + ICON.camara + '</button>' +
      '<button type="button" class="extra-btn micro" id="eqMicro" aria-label="Grabar nota de voz">' + ICON.micro + '</button>' +
      '<button class="enviar" id="eqEnviar" aria-label="Enviar">' + ICON.mandar + '</button></div></form>';
    if (esCompu()) app.innerHTML = barraEscritorio() + '<div style="flex:1;min-height:0;display:flex;flex-direction:column;width:100%;max-width:820px;margin:0 auto;background:var(--chat)">' +
      '<div style="padding:10px 12px 0;display:flex;justify-content:center">' + nota + '</div><div class="mensajes" id="eqMsgs"></div>' + caja + '</div>';
    else {
      app.innerHTML = '<div class="eq-panel eq-entra" id="eqPanel"><header class="barra eq-barra"><button type="button" class="icono-btn eq-volver" id="eqVolver" aria-label="Regresar">' + ICON.atras + '</button>' +
        '<div class="eq-quien"><span class="eq-avatar">🤖</span><span class="eq-textos"><b>Marco · Equipo</b><small id="eqEstado">Chat interno con Marco</small></span></div></header>' +
        '<div class="mensajes" id="eqMsgs" style="background:var(--chat)"></div>' + caja + '</div>';
      $('eqVolver').onclick = volverDeEquipo;
      // En el celular las pestañas flotan abajo: la caja de escribir se sube para que no quede tapada.
      var medirEq = function () { var f = $('eqForm'), tb = app.querySelector('.tabs'); if (!f || !tb) return; var t = tb.getBoundingClientRect(), a = app.getBoundingClientRect(); f.style.setProperty('--eq-tabs', (t.height ? Math.max(0, Math.round(a.bottom - t.top + 4)) : 0) + 'px'); };
      medirEq(); setTimeout(medirEq, 300);
    }
    enlazarComunes();
    pintarMsgsEquipo();
    var ta = $('eqTxt'), caj = ta.parentNode;
    function ajustar() { ta.style.height = 'auto'; if (ta.value) ta.style.height = Math.min(ta.scrollHeight, 120) + 'px'; else ta.style.height = ''; caj.classList.toggle('con-texto', !!ta.value.trim()); $('eqEnviar').disabled = !ta.value.trim(); }
    ta.addEventListener('input', ajustar); ajustar();
    // Mientras escribes, las pestañas se esconden para que no tapen la caja (vuelven al cerrar el teclado).
    ta.addEventListener('focus', function () { if (!esCompu()) $('eqForm').classList.add('escribiendo'); });
    ta.addEventListener('blur', function () { setTimeout(function () { var f = $('eqForm'); if (f && document.activeElement !== ta) f.classList.remove('escribiendo'); }, 150); });
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && esCompu()) { e.preventDefault(); mandar(); } });
    $('eqForm').onsubmit = function (e) { e.preventDefault(); mandar(); };
    $('eqMas').onclick = function () {
      var ops = [['fotos', 'Fotos', 'fotos'], ['camara2', 'Cámara', 'camara'], ['documento', 'Documento', 'documento']];
      abrirHoja('<div class="adjuntar">' + ops.map(function (o) {
        return '<button type="button" class="adjuntar-op" data-op="' + o[2] + '"><span class="adjuntar-ic ' + o[2] + '">' + ICON[o[0]] + '</span><span>' + o[1] + '</span></button>';
      }).join('') + '</div>', function (h) {
        h.querySelectorAll('.adjuntar-op').forEach(function (b) {
          b.onclick = function () {
            var op = b.getAttribute('data-op'); cerrarHoja();
            if (op === 'fotos') elegirArchivo('image/*', false, fotosEq, true);
            else if (op === 'camara') elegirArchivo('image/*', true, fotosEq);
            else elegirArchivo('', false, documentoEq);
          };
        });
      });
    };
    $('eqCamara').onclick = function () { elegirArchivo('image/*', true, fotosEq); };
    $('eqMicro').onclick = vozEq;
    function mandar() {
      var t = ta.value.trim(); if (!t) return;
      ta.value = ''; ajustar();
      mandarEq({ hora: Date.now(), quien: miNombreEq() || 'Yo', texto: t, pendiente: true }, function () { return api('equipoEnviar', t); }).catch(function () { ta.value = t; ajustar(); });
    }
    cargarEquipo().catch(function (e) { toast(e.message, 'error'); });
  }
  function vistaSemaforo() {
    E.telSel = ''; E.vista = 'semaforo';
    function dibujar() {
      if (seccion() !== 'semaforo') return;
      var s = E.semaforo || { lotes: [] }, u = s.lotes[s.lotes.length - 1];
      var col = u ? u.semaforo : 'Verde';
      var frase = { Verde: 'Verde: puedes seguir', Amarillo: 'Amarillo: pausa y cambia el mensaje', Rojo: 'Rojo: deja de mandar' }[col];
      var cuerpo =
        '<section class="tarjeta horizontal"><div class="semaforo-circulo s-' + col + '">' + (col === 'Verde' ? ICON.palomita : ICON.alto) + '</div><div><span class="rotulo">' + (u ? 'Lote ' + u.lote + ' · ' + u.enviados + ' contactos' : (E.semaforo ? 'Sin lotes todavía' : 'Revisando…')) + '</span><div class="frase">' + (u ? frase : 'Manda tu primer lote') + '</div></div></section>' +
        (u ? '<section class="tarjeta grid2"><div class="dato"><span>Entregados</span><b>' + u.entregados + ' de ' + u.enviados + '</b></div><div class="dato"><span>Dijeron Sí</span><b class="verde">' + u.si + '</b></div><div class="dato"><span>BAJA / bloqueos</span><b class="rojo">' + u.baja + '</b></div><div class="dato"><span>Sin respuesta</span><b>' + Math.max(0, u.entregados - u.si - u.baja) + '</b></div></section>' : '') +
        '<section class="tarjeta"><span class="rotulo">Según Meta</span><div class="fila-dato"><span>Calidad del número</span><b>' + esc(E.semaforo ? calidadNumero(s.calidadMeta) : '…') + '</b></div><div class="fila-dato"><span>Plantilla</span><b>' + esc(E.semaforo ? estadoPlantilla(s.estadoPlantilla) : '…') + '</b></div><div class="fila-dato"><span>Tope diario</span><b>' + (s.tope || 250) + '</b></div></section>' +
        (s.gasto ? '<section class="tarjeta"><span class="rotulo">Gasto en WhatsApp · ' + esc(s.gasto.mes) + '</span><div class="fila-dato"><span>Lo que llevas este mes</span><b>$' + Number(s.gasto.conIva).toFixed(2) + ' con IVA</b></div><div class="fila-dato"><span>Mensajes cobrados</span><b>' + s.gasto.plantillas + '</b></div><div class="fila-dato"><span>Mensajes gratis</span><b>' + (s.gasto.gratis || 0) + '</b></div><span class="nota">' + (s.gasto.fuente === 'Meta' ? 'Dato de Meta, actualizado ' + esc(String(horaCorta(s.gasto.hora)).replace(/\.$/, '')) + '. Meta lo cobra a tu tarjeta después, todo junto.' : 'Cálculo aproximado (Meta no contestó). Meta lo cobra a tu tarjeta después.') + '</span></section>' : '') +
        (E.marco ? '<section class="tarjeta"><span class="rotulo">Marco · piloto automático</span><div class="fila-dato"><span>Contesta solo a los doctores</span><b class="' + (E.marco.auto ? 'verde' : '') + '">' + (E.marco.auto ? 'Prendido' : 'Apagado') + '</b></div>' + (E.marco.clave ? '' : '<span class="nota">Falta la clave de Gemini (GEMINI_KEY).</span>') + '<span class="nota">Contesta solo dentro de las 24 h gratis. Si piden cita, visita, cotización o apartar, te avisa y deja ese chat para ti.' + (E.marco.pausados ? ' Chats que te ha pasado: ' + E.marco.pausados + '.' : '') + '</span><button type="button" class="boton-sec chico-btn" id="btnMarcoAuto" style="margin-top:8px">' + (E.marco.auto ? 'Apagar a Marco' : 'Prender a Marco') + '</button></section>' : '') +
        '<section class="tarjeta reglas"><span class="rotulo">Reglas (lotes chicos)</span><span><b class="verde">Verde</b> · 0 a 1 BAJA o bloqueo: seguir</span><span><b class="ambar">Amarillo</b> · 2 BAJA: pausar y cambiar mensaje</span><span><b class="rojo">Rojo</b> · 3 o más, o Meta marca la plantilla: parar</span></section>' +
        (s.lotes.length ? '<section class="panel solo-escritorio"><div class="rotulo" style="padding:14px 18px">Historial de lotes</div><div style="overflow-x:auto"><table class="tabla"><thead><tr><th>Lote</th><th>Fecha</th><th>Enviados</th><th>Entregados</th><th>Sí</th><th>BAJA</th><th>Semáforo</th></tr></thead><tbody>' +
          s.lotes.map(function (l) { return '<tr><td><b>' + l.lote + '</b></td><td>' + new Date(l.fecha).toLocaleDateString('es-MX') + '</td><td>' + l.enviados + '</td><td>' + l.entregados + '</td><td>' + l.si + '</td><td>' + l.baja + '</td><td><span class="badge ' + (l.semaforo === 'Verde' ? 'e-Interesado' : l.semaforo === 'Rojo' ? 'e-BAJA' : 'e-Cita') + '">' + l.semaforo + '</span></td></tr>'; }).join('') +
          '</tbody></table></div></section>' : '') +
        (DEMO ? '<p class="nota">Modo demo: números de ejemplo.</p>' : '');
      if (esCompu()) app.innerHTML = barraEscritorio() + '<div class="contenido"><div class="pagina angosta"><h1>Semáforo</h1>' + cuerpo + '</div></div>';
      else app.innerHTML = '<header class="barra"><h1>Semáforo</h1></header><div class="contenido"><div class="pagina">' + cuerpo + '</div></div>' + tabs();
      enlazarComunes();
      var bm = $('btnMarcoAuto');
      if (bm) bm.onclick = function () {
        bm.disabled = true;
        api('marcoActivar', !E.marco.auto).then(function (r) { ponerEstadoMarco(r); dibujar(); toast(r.auto ? 'Marco ya contesta solo' : 'Marco apagado'); })
          .catch(function (e) { toast(e.message, 'error'); bm.disabled = false; });
      };
    }
    dibujar();
    api('marcoEstado').then(function (r) { ponerEstadoMarco(r); dibujar(); }).catch(function () {});
    api('semaforo').then(function (s) { E.semaforo = s; dibujar(); }).catch(function (e) { toast(e.message, 'error'); });
  }

  // ------------------------------------------------------------------ notificaciones
  function b64aBytes(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); }
  function activarNotificaciones() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      return toast(/iPhone|iPad/.test(navigator.userAgent) ? 'En iPhone: primero agrega Space Chat a la pantalla de inicio (Compartir → Agregar a inicio) y ábrela desde ahí.' : 'Este navegador no acepta notificaciones.');
    }
    if (DEMO || !CFG.VAPID_PUBLIC) return toast('Las notificaciones se activan cuando la app esté conectada.');
    Notification.requestPermission().then(function (p) {
      if (p !== 'granted') throw new Error('No diste permiso de notificaciones');
      return navigator.serviceWorker.ready;
    }).then(function (reg) {
      return reg.pushManager.getSubscription().then(function (s) { return s || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64aBytes(CFG.VAPID_PUBLIC) }); });
    }).then(function (sub) { return api('guardarSuscripcion', sub.toJSON()); })
      .then(function () { toast('Notificaciones activadas en este aparato'); })
      .catch(function (e) { toast(e.message, 'error'); });
  }

  // ---------- Mantener presionado un mensaje (o clic derecho en la compu): Copiar y Reenviar, como WhatsApp.
  function mensajeDe(g) {
    var cv = E.convs[E.telSel], i = Number(g.getAttribute('data-m'));
    return cv && !isNaN(i) ? cv.mensajes[i] : null;
  }
  function textoCopiable(m) {
    if (m.tipo === 'plantilla') return textoPlantilla(m, contactoDe(E.telSel));
    if (m.tipo === 'location') { var a = m.archivo || {}; return [a.nombre, a.direccion, 'https://www.google.com/maps/search/?api=1&query=' + a.lat + ',' + a.lng].filter(Boolean).join('\n'); }
    if (m.tipo === 'contacts') { var k = m.archivo || {}; return (k.nombre || '') + ' ' + (k.tel || ''); }
    return m.texto || '';
  }
  function sePuedeReenviar(m) {
    if (m.tipo === 'plantilla' || m.tipo === 'correo' || m.tipo === 'instagram') return false;
    if (m.estado === 'pendiente' || m.estado === 'error') return false;
    if (TIPOS_MEDIO[m.tipo]) { var a = m.archivo || {}; return m.tipo === 'location' || m.tipo === 'contacts' || !!a.id; }
    return !!m.texto;
  }
  function copiarTexto(t) {
    var listo = function () { toast('Copiado'); };
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).then(listo, function () { copiarViejo(t); listo(); });
    copiarViejo(t); listo();
  }
  function copiarViejo(t) { var x = document.createElement('textarea'); x.value = t; x.style.position = 'fixed'; x.style.opacity = '0'; document.body.appendChild(x); x.select(); try { document.execCommand('copy'); } catch (e) {} x.remove(); }
  function menuMensaje(g) {
    var m = mensajeDe(g); if (!m) return;
    var txt = textoCopiable(m), reenv = sePuedeReenviar(m);
    if (!txt && !reenv) return;
    if (navigator.vibrate) try { navigator.vibrate(10); } catch (e) {}
    abrirHoja('<div class="menu-msg">' + (txt ? '<button type="button" class="menu-op" data-op="copiar">Copiar</button>' : '') + (reenv ? '<button type="button" class="menu-op" data-op="reenviar">Reenviar</button>' : '') + '<button type="button" class="menu-op cancelar" data-op="no">Cancelar</button></div>', function (h) {
      h.querySelectorAll('.menu-op').forEach(function (b) {
        b.onclick = function () {
          var op = b.getAttribute('data-op'); cerrarHoja(true);
          if (op === 'copiar') copiarTexto(txt);
          else if (op === 'reenviar') elegirDestinos(m);
        };
      });
    });
  }
  function elegirDestinos(m) {
    var origen = E.telSel, sel = {};
    var lista = E.chats.filter(function (c) { return c.telefono !== origen; });
    function fila(c) {
      var abierto = c.etapa !== 'BAJA' && c.ventanaHasta && new Date(c.ventanaHasta) > new Date();
      return '<button type="button" class="dest' + (abierto ? '' : ' cerrado') + (sel[c.telefono] ? ' sel' : '') + '" data-tel="' + esc(c.telefono) + '"' + (abierto ? '' : ' disabled') + '>' + avatar(c, 'chico') +
        '<span class="dest-txt"><b>' + esc(nombreDe(c)) + '</b><small>' + (abierto ? esc(c.especialidad || telBonito(c.telefono)) : (c.etapa === 'BAJA' ? 'Pidió BAJA' : 'Más de 24 h: solo plantilla')) + '</small></span><span class="dest-check">✓</span></button>';
    }
    abrirHoja('<h2 class="hoja-titulo">Reenviar a…</h2><input id="buscaDest" class="campo" placeholder="Buscar chat"><div class="destinos" id="destinos">' + lista.map(fila).join('') + '</div>' +
      '<div class="hoja-botones"><button class="boton-sec" data-r="no">Cancelar</button><button class="boton" data-r="si" disabled>Reenviar</button></div>', function (h) {
      var cont = h.querySelector('#destinos'), btn = h.querySelector('[data-r="si"]');
      function pintarLista() {
        var q = sinAcentos(h.querySelector('#buscaDest').value);
        cont.innerHTML = lista.filter(function (c) { return !q || sinAcentos(nombreDe(c) + ' ' + (c.especialidad || '') + ' ' + c.telefono).indexOf(q) > -1; }).map(fila).join('');
      }
      h.querySelector('#buscaDest').oninput = pintarLista;
      cont.addEventListener('click', function (e) {
        var b = e.target.closest('.dest'); if (!b || b.disabled) return;
        var t = b.getAttribute('data-tel');
        if (sel[t]) delete sel[t]; else if (Object.keys(sel).length < 5) sel[t] = true; else toast('Máximo 5 chats a la vez');
        b.classList.toggle('sel', !!sel[t]);
        var n = Object.keys(sel).length; btn.disabled = !n; btn.textContent = n ? 'Reenviar (' + n + ')' : 'Reenviar';
      });
      h.querySelector('[data-r="no"]').onclick = function () { cerrarHoja(); };
      btn.onclick = function () {
        var tels = Object.keys(sel); if (!tels.length) return;
        cerrarHoja();
        tels.forEach(function (t) { reenviarA(t, m); });
        toast(tels.length === 1 ? 'Reenviado' : 'Reenviado a ' + tels.length + ' chats');
      };
    });
  }
  function reenviarA(tel, m) {
    var a = m.archivo || {};
    if (!TIPOS_MEDIO[m.tipo]) return enviarSinAbrir(tel, m.texto);
    if (m.tipo === 'location') return enviarMedio(tel, { tipo: 'location', texto: a.nombre || '', archivo: a }, 'Tú: 📍 ' + (a.nombre || 'Ubicación'), function () { return api('enviarUbicacion', tel, a.lat, a.lng, a.nombre || '', a.direccion || ''); });
    if (m.tipo === 'contacts') return enviarMedio(tel, { tipo: 'contacts', texto: '', archivo: a }, 'Tú: 👤 ' + (a.nombre || ''), function () { return api('enviarContacto', tel, a.nombre || '', a.tel || ''); });
    var src = m.local || (a.id && E.medios[a.id] && E.medios[a.id].url) || '';
    var tipo = m.tipo === 'sticker' ? 'image' : m.tipo === 'video' ? 'document' : m.tipo;
    var vista = tipo === 'image' ? 'Tú: 📷 Foto' : tipo === 'audio' ? 'Tú: 🎤 Audio' : 'Tú: 📄 ' + (a.nombre || 'Documento');
    enviarMedio(tel, { tipo: tipo, texto: tipo === 'image' || tipo === 'document' ? (m.texto || '') : '', local: tipo === 'image' ? src : undefined, archivo: { id: a.id, mime: a.mime, nombre: a.nombre } }, vista, function () {
      return api('reenviarArchivo', tel, a.id, tipo, tipo === 'image' || tipo === 'document' ? (m.texto || '') : '');
    });
  }
  // Texto reenviado a otro chat (sin abrirlo).
  function enviarSinAbrir(tel, txt) {
    var cv = E.convs[tel] || (E.convs[tel] = { contacto: contactoDe(tel), mensajes: [], ventanaAbierta: true, _t: Date.now() });
    var m = { direccion: 'salida', tipo: 'texto', texto: txt, estado: 'pendiente', hora: new Date().toISOString(), _tmp: true };
    m._reenviar = function () {
      api('enviarTexto', tel, txt).then(function (r) { m.estado = 'enviado'; if (r && r.hora) m.hora = r.hora; guardarCache(); if (E.telSel === tel) pintarConv(false); })
        .catch(function (e) { m.estado = 'error'; m.error = e.message.replace(/^Meta: /, ''); toast('No se reenvió: ' + e.message, 'error'); if (E.telSel === tel) pintarConv(false); });
    };
    cv.mensajes.push(m);
    moverArriba(tel, 'Tú: ' + txt, m.hora);
    m._reenviar();
  }
  (function () {
    var t = null, x0 = 0, y0 = 0, g = null;
    function cancelar() { clearTimeout(t); t = null; if (g) g.classList.remove('presionado'); g = null; }
    document.addEventListener('touchstart', function (e) {
      var b = e.target.closest && e.target.closest('#mensajes .globo[data-m]');
      if (!b || e.touches.length > 1) return;
      g = b; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
      t = setTimeout(function () { var x = g; cancelar(); E.sinClic = Date.now(); menuMensaje(x); }, 450);
      b.classList.add('presionado');
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (!t) return;
      var p = e.touches[0];
      if (Math.abs(p.clientX - x0) > 10 || Math.abs(p.clientY - y0) > 10) cancelar();
    }, { passive: true });
    document.addEventListener('touchend', cancelar, { passive: true });
    document.addEventListener('touchcancel', cancelar, { passive: true });
    // Después de mantener presionado, el dedo al soltar no debe abrir la foto ni el documento.
    document.addEventListener('click', function (e) {
      if (E.sinClic && Date.now() - E.sinClic < 700) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    document.addEventListener('contextmenu', function (e) {
      var b = e.target.closest && e.target.closest('#mensajes .globo[data-m]');
      if (!b) return;
      if (!esCompu()) { e.preventDefault(); return; }
      if (window.getSelection && String(window.getSelection())) return; // si seleccionó texto, deja el menú normal
      e.preventDefault(); menuMensaje(b);
    });
  })();

  // ---------- Vistazo: mantener presionado un chat de la lista = ver sus últimos mensajes sin abrirlo (como en WhatsApp).
  function vistazo(tel) {
    var c = contactoDe(tel) || { telefono: tel };
    try { if (navigator.vibrate) navigator.vibrate(10); } catch (e) {}
    function cuerpo(cv) {
      if (!cv) return '<div class="cargando-msgs"><span></span><span></span><span></span></div>';
      var ms = (cv.mensajes || []).slice(-12);
      return ms.length ? burbujas(ms, cv.contacto || c) : '<p class="vacio">Sin mensajes todavía.</p>';
    }
    var cv0 = E.convs[tel];
    abrirHoja('<div class="vistazo-cab">' + avatar(c) + '<div><b>' + esc(nombreDe(c)) + '</b><span class="nota">' + esc(c.etapa || '') + (c.especialidad ? ' · ' + esc(c.especialidad) : '') + '</span></div></div>' +
      '<div class="mensajes vistazo-msgs" id="vistazoMsgs">' + cuerpo(cv0) + '</div>' +
      '<p class="nota vistazo-nota">Solo es un vistazo: no se marca como leído.</p>' +
      '<div class="hoja-botones"><button class="boton-sec" data-v="cerrar">Cerrar</button><button class="boton" data-v="abrir">Abrir chat</button></div>', function (h) {
        h.classList.add('hoja-vistazo');
        h.querySelector('[data-v="cerrar"]').onclick = function () { cerrarHoja(); };
        h.querySelector('[data-v="abrir"]').onclick = function () { cerrarHoja(true); ir('chat/' + tel); };
        var m = h.querySelector('#vistazoMsgs'); m.scrollTop = m.scrollHeight;
      });
    var viejo = !cv0 || (cv0.contacto && c.ultimaHora && cv0.contacto.ultimaHora !== c.ultimaHora);
    if (viejo) {
      api('conversacion', tel, true).then(function (cv) {
        if (!cv || !cv.contacto) return;
        if (tel !== E.telSel) { cv._t = Date.now() - 1; E.convs[tel] = cv; }
        var m = $('vistazoMsgs'); if (m) { m.innerHTML = cuerpo(cv); m.scrollTop = m.scrollHeight; }
      }).catch(function (e) { var m = $('vistazoMsgs'); if (m && !cv0) m.innerHTML = '<p class="vacio">' + esc(e.message) + '</p>'; });
    }
  }
  (function () {
    var t = null, x0 = 0, y0 = 0, f = null, disparo = false;
    function cancelar() { clearTimeout(t); t = null; if (f) f.classList.remove('presionado'); f = null; }
    document.addEventListener('touchstart', function (e) {
      var fila = e.target.closest && e.target.closest('#listaChats .fila[data-tel]');
      if (!fila || e.touches.length > 1) return;
      f = fila; disparo = false; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
      t = setTimeout(function () { var tel = f.getAttribute('data-tel'); cancelar(); disparo = true; E.sinClic = Date.now(); vistazo(tel); }, 450);
      fila.classList.add('presionado');
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (!t) return;
      var p = e.touches[0];
      if (Math.abs(p.clientX - x0) > 10 || Math.abs(p.clientY - y0) > 10) cancelar();
    }, { passive: true });
    document.addEventListener('touchend', function () { cancelar(); if (disparo) { disparo = false; E.sinClic = Date.now(); } }, { passive: true });
    document.addEventListener('touchcancel', cancelar, { passive: true });
    // En la compu: clic derecho sobre un chat.
    document.addEventListener('contextmenu', function (e) {
      var fila = e.target.closest && e.target.closest('#listaChats .fila[data-tel]');
      if (!fila) return;
      e.preventDefault();
      if (esCompu()) vistazo(fila.getAttribute('data-tel'));
    });
  })();

  // Abrir / cerrar el texto completo de la plantilla.
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.ver-plantilla');
    if (!b) return;
    var g = b.parentNode, abierta = g.classList.toggle('abierta');
    if (!b.getAttribute('data-t')) b.setAttribute('data-t', b.textContent);
    b.textContent = abierta ? 'Ver menos' : b.getAttribute('data-t');
  });

  // ------------------------------------------------------------------ gestos y teclado del celular
  // Deslizar desde la orilla izquierda en un chat = regresar (como en WhatsApp).
  (function () {
    var x0 = null, y0 = 0;
    document.addEventListener('touchstart', function (e) {
      var t = e.touches[0];
      x0 = (!esCompu() && E.vista === 'conv-cel' && t.clientX < 28) ? t.clientX : null; y0 = t.clientY;
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (x0 === null) return;
      var t = e.touches[0], dx = t.clientX - x0, c = $('panelConv');
      if (Math.abs(t.clientY - y0) > 40 && dx < 30) { x0 = null; if (c) c.style.transform = ''; return; }
      if (c && dx > 0) c.style.transform = 'translateX(' + Math.min(dx, window.innerWidth) + 'px)';
    }, { passive: true });
    document.addEventListener('touchend', function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0, c = $('panelConv'); x0 = null;
      if (dx > 90) { if (c) { c.style.transition = 'transform .15s ease'; c.style.transform = 'translateX(100%)'; } setTimeout(volverALista, 140); }
      else if (c) { c.style.transition = 'transform .15s ease'; c.style.transform = ''; setTimeout(function () { c.style.transition = ''; }, 160); }
    }, { passive: true });
  })();

  // Jalar la lista hacia abajo para actualizar.
  function activarJalarParaActualizar(lista) {
    if (lista._jalar) return; lista._jalar = true;
    var y0 = null, ind = document.createElement('div');
    ind.className = 'jalar'; ind.innerHTML = '<span></span>';
    lista.parentNode.insertBefore(ind, lista);
    lista.addEventListener('touchstart', function (e) { y0 = lista.scrollTop <= 0 ? e.touches[0].clientY : null; }, { passive: true });
    lista.addEventListener('touchmove', function (e) {
      if (y0 === null) return;
      var d = Math.max(0, Math.min(90, (e.touches[0].clientY - y0) * .5));
      ind.style.height = d + 'px'; ind.classList.toggle('listo', d > 55);
    }, { passive: true });
    lista.addEventListener('touchend', function () {
      if (y0 === null) return; y0 = null;
      if (ind.classList.contains('listo')) {
        ind.classList.add('girando'); ind.style.height = '48px';
        sincronizar().then(function () { ind.classList.remove('girando', 'listo'); ind.style.height = '0'; });
      } else ind.style.height = '0';
    }, { passive: true });
  }

  // iPhone (iOS 26) con la app en la pantalla de inicio: a veces el iPhone deja la app más corta que la pantalla
  // y abajo queda una franja sin usar. Se mide ese hueco para que las pestañas no dejen espacio de más.
  var medirHueco = function () {
    var raiz = document.documentElement;
    var sonda = document.createElement('div');
    sonda.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;visibility:hidden;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)';
    document.body.appendChild(sonda);
    var cs = getComputedStyle(sonda), arriba = parseFloat(cs.paddingTop) || 0, abajo = parseFloat(cs.paddingBottom) || 0;
    sonda.remove();
    var instalada = window.navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
    var horizontal = window.matchMedia && matchMedia('(orientation: landscape)').matches;
    var pantalla = horizontal ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height);
    var hueco = 0;
    if (instalada && arriba > 0 && !document.documentElement.classList.contains('con-teclado')) {
      hueco = Math.max(0, Math.min(80, pantalla - window.innerHeight));
    }
    raiz.style.setProperty('--hueco', hueco + 'px');
  };
  window.addEventListener('resize', medirHueco);
  window.addEventListener('orientationchange', function () { setTimeout(medirHueco, 300); });
  medirHueco(); setTimeout(medirHueco, 500);

  // Teclado en iPhone.
  // - Con el teclado abierto, la app ocupa solo el espacio visible arriba de él.
  // - Si estabas viendo lo último del chat, se queda pegado al último mensaje mientras el teclado sube o baja.
  // - Con el teclado abierto solo se desliza la lista de mensajes, no la página completa (eso hacía temblar la pantalla).
  // - Al cerrar el teclado, la página regresa a su lugar (si no, abajo se asomaba una franja gris).
  if (window.visualViewport) {
    var vv = window.visualViewport, raiz = document.documentElement;
    var tecladoAbierto = false, pegadoAlFinal = true, fijarHasta = 0, fijando = false;
    // Lo que se asoma detrás del teclado: del mismo gris claro que la caja de escribir (no el verde del fondo).
    var bajoTeclado = document.createElement('div'); bajoTeclado.id = 'bajo-teclado'; document.body.appendChild(bajoTeclado);
    var distanciaAlFinal = function (mm) { return mm.scrollHeight - mm.scrollTop - mm.clientHeight; };
    var alFinal = function () { var mm = $('mensajes'); if (mm) mm.scrollTop = mm.scrollHeight; };
    // Durante la animación del teclado, mantener el chat en el último mensaje cuadro por cuadro.
    var fijarAlFinal = function (ms) {
      fijarHasta = Date.now() + (ms || 700);
      if (fijando) return; fijando = true;
      (function paso() {
        if (pegadoAlFinal) alFinal();
        if (Date.now() < fijarHasta) requestAnimationFrame(paso); else fijando = false;
      })();
    };
    // Saber si la persona está viendo lo último o se subió a leer mensajes viejos (solo cuenta cuando ella desliza).
    document.addEventListener('scroll', function (e) {
      if (e.target && e.target.id === 'mensajes' && Date.now() > fijarHasta) pegadoAlFinal = distanciaAlFinal(e.target) < 60;
    }, true);
    // El iPhone también recorre hacia arriba la app y el chat (aunque no deslizan) para enseñar la caja de escribir,
    // y eso se llevaba el encabezado: se regresan siempre a su lugar.
    document.addEventListener('scroll', function (e) {
      var x = e.target;
      if (x && (x === app || (x.classList && x.classList.contains('conv'))) && x.scrollTop) x.scrollTop = 0;
    }, true);
    document.addEventListener('focusin', function (e) {
      if (e.target && e.target.id === 'msg') { pegadoAlFinal = true; fijarAlFinal(900); app.scrollTop = 0; var cv = app.querySelector('.conv'); if (cv) cv.scrollTop = 0; }
    });
    document.addEventListener('focusout', function () {
      setTimeout(function () { if (!tecladoAbierto) window.scrollTo(0, 0); }, 120);
    });
    // Diagnóstico temporal: al abrir el teclado en un chat, guarda en la Bitácora dónde quedó cada pieza.
    var diagN = 0;
    var diag = function (momento) {
      return; // diagnóstico apagado (ya quedó lo del teclado)
      if (diagN >= 6 || DEMO || !E.sesion) return; diagN++;
      try {
        var r = function (sel) { var x = document.querySelector(sel); if (!x) return null; var b = x.getBoundingClientRect(); return Math.round(b.top) + '/' + Math.round(b.height); };
        var cv = app.querySelector('.conv'), mm = $('mensajes');
        var d = { m: momento, v: 'v10', base: Math.round(altoBase), sy: Math.round(window.scrollY), vvT: Math.round(vv.offsetTop), vvH: Math.round(vv.height), iH: window.innerHeight, sH: screen.height,
          appT: app.scrollTop, convT: cv ? cv.scrollTop : null, docT: document.documentElement.scrollTop, bodyT: document.body.scrollTop,
          app: r('#app'), arriba: r('.conv-arriba'), barra: r('.conv-barra'), msgs: r('#mensajes'), redactar: r('.redactar'),
          cls: document.documentElement.className, est: !!window.navigator.standalone, ua: navigator.userAgent.replace(/^.*(iPhone OS [0-9_]+).*$/, '$1') };
        api('diag', JSON.stringify(d)).catch(function () {});
      } catch (e) {}
    };
    // En iOS reciente, innerHeight también se encoge con el teclado y la resta ya no sirve:
    // se guarda la altura más grande que se ha visto y, si hay una caja de escribir activa y la vista se encogió, es el teclado.
    var altoBase = 0;
    window.addEventListener('orientationchange', function () { altoBase = 0; });
    // Como WhatsApp: al tocar la caja de escribir, la app se acomoda de una vez al tamaño del teclado (el que midió la vez pasada),
    // antes de que el teclado suba. Así el iPhone ya no empuja la pantalla y el encabezado no se mueve.
    var altoTeclado = 0;
    try { altoTeclado = Number(localStorage.getItem('sc_teclado')) || 0; } catch (e) {}
    // Se hace al SOLTAR el dedo (un toque, no al deslizar): se acomoda la app y la misma app abre el teclado,
    // para que el iPhone no pierda el toque al moverse la caja.
    var tocoY = 0, movio = false;
    document.addEventListener('touchstart', function (e) { if (e.target && e.target.id === 'msg') { movio = false; tocoY = e.touches[0].clientY; } }, { capture: true, passive: true });
    document.addEventListener('touchmove', function (e) { if (Math.abs(e.touches[0].clientY - tocoY) > 8) movio = true; }, { capture: true, passive: true });
    document.addEventListener('touchend', function (e) {
      var x = e.target;
      if (!x || x.id !== 'msg' || x.disabled || movio || tecladoAbierto || document.activeElement === x || !altoTeclado) return;
      e.preventDefault();
      var base = altoBase || window.innerHeight;
      raiz.style.setProperty('--vv-alto', Math.round(base - altoTeclado) + 'px');
      raiz.style.setProperty('--vv-arriba', '0px');
      raiz.classList.add('con-teclado');
      pegadoAlFinal = true; alFinal();
      try { x.focus({ preventScroll: true }); } catch (er) { x.focus(); }
      // Si por algo no se abrió el teclado, regresa como estaba.
      setTimeout(function () { if (!tecladoAbierto && document.activeElement !== x) raiz.classList.remove('con-teclado'); }, 1200);
    }, { capture: true, passive: false });
    var ajustarAlto = function () {
      altoBase = Math.max(altoBase, vv.height, tecladoAbierto ? 0 : window.innerHeight);
      var ae = document.activeElement, foco = !!ae && /^(TEXTAREA|INPUT)$/.test(ae.tagName);
      var abierto = (window.innerHeight - vv.height) > 80 || (foco && altoBase - vv.height > 120);
      if (abierto && altoBase - vv.height > 150 && Math.abs(altoBase - vv.height - altoTeclado) > 4) {
        altoTeclado = Math.round(altoBase - vv.height);
        try { localStorage.setItem('sc_teclado', String(altoTeclado)); } catch (e) {}
      }
      if (abierto) {
        // Mientras el teclado va subiendo, se queda la altura ya calculada (no cuadro por cuadro, para que no brinque).
        var previsto = altoTeclado ? Math.round(altoBase - altoTeclado) : 0;
        raiz.style.setProperty('--vv-alto', (previsto && Math.abs(previsto - vv.height) < 80 ? previsto : Math.round(vv.height)) + 'px');
        raiz.style.setProperty('--vv-arriba', Math.round(vv.offsetTop) + 'px');
      }
      if (abierto !== tecladoAbierto) {
        raiz.classList.toggle('con-teclado', abierto);
        tecladoAbierto = abierto;
        // El iPhone empuja la página hacia arriba al abrir el teclado y escondía el encabezado del chat:
        // se regresa a su lugar (una vez, cuando termina de abrir; no a cada rato, para que no tiemble).
        window.scrollTo(0, 0);
        if (abierto) { setTimeout(function () { window.scrollTo(0, 0); ajustarAlto(); }, 60); setTimeout(function () { window.scrollTo(0, 0); ajustarAlto(); }, 350); if ($('mensajes')) { setTimeout(function () { diag('abierto+0.8s'); }, 800); setTimeout(function () { diag('abierto+2s'); }, 2000); } }
        else if ($('mensajes')) setTimeout(function () { diag('cerrado'); }, 600);
        fijarAlFinal(700);
      } else if (pegadoAlFinal) alFinal();
    };
    vv.addEventListener('resize', ajustarAlto);
    vv.addEventListener('scroll', ajustarAlto);
    ajustarAlto();

    // Con el teclado abierto: solo se mueve lo que tiene contenido para deslizar (la lista de mensajes).
    var yToque = 0;
    document.addEventListener('touchstart', function (e) { yToque = e.touches[0].clientY; }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (!tecladoAbierto || e.touches.length > 1) return;
      var dy = e.touches[0].clientY - yToque, el = e.target;
      if (el && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT')) return; // mover el cursor al escribir
      while (el && el !== document.body) {
        var st = el.nodeType === 1 ? getComputedStyle(el).overflowY : '';
        if ((st === 'auto' || st === 'scroll') && el.scrollHeight > el.clientHeight + 1) {
          var arriba = el.scrollTop <= 0, abajo = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
          if ((arriba && dy > 0) || (abajo && dy < 0)) e.preventDefault();
          return;
        }
        el = el.parentNode;
      }
      e.preventDefault();
    }, { passive: false });
  }
  // En iPhone, esto hace que los botones se vean "presionados" al tocarlos.
  document.addEventListener('touchstart', function () {}, { passive: true });

  // ------------------------------------------------------------------ arranque
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
    // Cuando llega una notificación con la app abierta, actualiza al momento.
    navigator.serviceWorker.addEventListener('message', function (ev) { if (ev.data && ev.data.tipo === 'nuevo') sincronizar(); });
  }
  cargarSesion();
  if (E.sesion) cargarCache();
  pintar();
  // Con la app abierta, revisa si hay mensajes nuevos cada 12 s (y al volver a la app).
  setInterval(function () { if (E.sesion && !document.hidden && (seccion() === 'chats' || seccion() === 'interesados')) sincronizar().then(function () { if (seccion() === 'interesados' && E.pintarInt) E.pintarInt(); }); }, 12000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && E.sesion) sincronizar(); });
  // El contador de "puedes escribirle libre por…" se actualiza cada minuto.
  setInterval(function () { if (E.telSel && $('avisoVentana')) pintarConv(false); }, 60000);
})();
