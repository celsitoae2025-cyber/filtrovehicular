/* ============================================================
   TURNSTILE — verificación anti-bot de Cloudflare
   Expone: Consultia.Turnstile.render/getToken/reset

   Para qué está: Cloudflare NO ve las peticiones de registro ni de
   login. Esas van directas al endpoint de Supabase definido en
   js/shared/supabase-config.js. Cloudflare no aplica el rate limiting
   ni Bot Fight Mode del sitio a esas peticiones. Para frenar el registro
   masivo y los intentos de fuerza bruta, Supabase Auth debe exigir un token de
   Turnstile: el navegador lo consigue aquí y Supabase lo verifica
   contra Cloudflare antes de crear la cuenta o dar la sesión.

   Se carga en modo explícito (render=explicit) a propósito: los
   formularios viven dentro de modales que se inyectan al arrancar y
   pueden abrirse y cerrarse muchas veces. El renderizado automático
   buscaría los contenedores una sola vez y dejaría widgets muertos.
============================================================ */

(function () {
  window.Consultia = window.Consultia || {};

  // Widget "Filtro Vehicular+ registro y acceso" (modo managed).
  // En localhost se usa la clave oficial de pruebas de Cloudflare: funciona
  // en cualquier hostname y devuelve un token ficticio. La clave real se
  // conserva para todos los dominios publicados.
  var host = String(window.location && window.location.hostname || '').replace(/^\[|\]$/g, '').toLowerCase();
  var LOCAL_TEST_MODE = host === 'localhost' || host === '127.0.0.1' || host === '::1';
  var SITEKEY = LOCAL_TEST_MODE
    ? '1x00000000000000000000BB'
    : '0x4AAAAAAERUke2Lfxh4Dhjb';
  var VISIBLE_TEST_SITEKEY = '1x00000000000000000000AA';

  var SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js' +
                   '?render=explicit&onload=__consultiaTurnstileReady';

  // Cuánto esperamos un token antes de rendirnos y enviar el formulario
  // sin él. Preferimos que Supabase conteste con un error claro a dejar
  // al usuario mirando un botón bloqueado para siempre.
  var TOKEN_TIMEOUT_MS = 8000;

  var scriptPedido = false;
  var apiLista = false;
  var enEspera = [];              // callbacks esperando a que cargue la API
  var widgets = {};               // containerId -> { id, token, waiters }

  // La llama el propio script de Cloudflare cuando la API está lista.
  window.__consultiaTurnstileReady = function () {
    apiLista = true;
    document.dispatchEvent(new CustomEvent('consultia:turnstile-ready'));
    var pendientes = enEspera.splice(0);
    pendientes.forEach(function (fn) {
      try { fn(); } catch (e) { console.error('[Turnstile]', e); }
    });
  };

  function pedirScript() {
    if (scriptPedido) return;
    scriptPedido = true;
    var s = document.createElement('script');
    s.src = SCRIPT_URL;
    s.async = true;
    s.defer = true;
    s.onerror = function () {
      // Bloqueado por un adblocker o sin red. No rompemos nada: los
      // getToken pendientes vencerán por timeout y devolverán null.
      scriptPedido = false;
      document.dispatchEvent(new CustomEvent('consultia:turnstile-script-error'));
      console.warn('[Turnstile] no se pudo cargar el script de Cloudflare');
    };
    document.head.appendChild(s);
  }

  function cuandoEsteLista(cb) {
    if (apiLista) { cb(); return; }
    enEspera.push(cb);
    pedirScript();
  }

  /* ── Precalentado ──────────────────────────────────────────────
     Hasta ahora el script de Cloudflare se pedía en el momento de
     abrir el formulario. En el celular eso se nota: antes de que
     aparezca el recuadro hay que resolver el DNS de
     challenges.cloudflare.com, negociar TLS con un servidor con el
     que la página nunca habló, bajar la librería y recién entonces
     empezar el reto. Segundos, con el cliente mirando un formulario
     a medias.

     Se adelanta la descarga a cuando el navegador está sin trabajo.
     No dibuja nada —el script va en modo explícito—, solo deja la
     conexión hecha y el código en caché para que al abrir el
     formulario el recuadro salga de una vez.

     No se precalienta si ya hay sesión guardada: quien entra con su
     cuenta abierta no va a ver ningún formulario de acceso y no tiene
     por qué gastar sus datos. */
  function haySesionGuardada() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf('sb-') === 0 && k.indexOf('-auth-token') > 0) return true;
      }
    } catch (e) { /* almacenamiento bloqueado: se precalienta igual */ }
    return false;
  }

  function precalentar() {
    if (scriptPedido) return;
    if (!document.querySelector('.auth-turnstile')) return;   // esta página no pide acceso
    if (haySesionGuardada()) return;
    pedirScript();
  }

  if (window.requestIdleCallback) {
    window.requestIdleCallback(precalentar, { timeout: 3000 });
  } else {
    window.addEventListener('load', function () { setTimeout(precalentar, 1200); });
  }

  function estado(containerId) {
    if (!widgets[containerId]) {
      widgets[containerId] = { id: null, token: null, waiters: [] };
    }
    return widgets[containerId];
  }

  function entregarToken(containerId, token) {
    var w = estado(containerId);
    w.token = token;
    var waiters = w.waiters.splice(0);
    waiters.forEach(function (resolve) { resolve(token); });
    if (token) {
      document.dispatchEvent(new CustomEvent('consultia:turnstile-verified', {
        detail: { containerId: containerId }
      }));
    } else {
      document.dispatchEvent(new CustomEvent('consultia:turnstile-error', {
        detail: { containerId: containerId }
      }));
    }
  }

  Consultia.Turnstile = {
    SITEKEY: SITEKEY,
    LOCAL_TEST_MODE: LOCAL_TEST_MODE,

    /* Monta el widget en un contenedor. Es idempotente: llamarlo dos
       veces sobre el mismo contenedor no duplica nada. Conviene llamarlo
       al ABRIR el modal, no antes: el token vence a los 5 minutos y así
       llega fresco al momento de enviar. */
    render: function (containerId) {
      var el = document.getElementById(containerId);
      if (!el) return;
      var w = estado(containerId);
      if (w.id !== null) { this.reset(containerId); return; }

      cuandoEsteLista(function () {
        // Puede haberse montado mientras esperábamos a la API.
        if (w.id !== null) return;
        if (!window.turnstile) return;
        try {
          var appearance = el.dataset.appearance || 'interaction-only';
          w.id = window.turnstile.render('#' + containerId, {
            sitekey: LOCAL_TEST_MODE && appearance === 'always' ? VISIBLE_TEST_SITEKEY : SITEKEY,
            theme: 'light',
            appearance: appearance,
            // El formato flexible también exige al menos 300 px.
            size: el.clientWidth < 300 ? 'compact' : (containerId === 'nvTsAcceso' ? 'flexible' : 'normal'),
            language: 'es',
            action: containerId,
            callback: function (token) { entregarToken(containerId, token); },
            'expired-callback': function () {
              w.token = null;
              if (window.turnstile && w.id !== null) window.turnstile.reset(w.id);
              document.dispatchEvent(new CustomEvent('consultia:turnstile-expired', {
                detail: { containerId: containerId }
              }));
            },
            'error-callback': function (errorCode) {
              // Fallo de red o del reto: liberamos a quien esté esperando
              // con null para que el formulario no se quede colgado.
              console.warn('[Turnstile] error del widget:', errorCode || 'sin código');
              entregarToken(containerId, null);
              return true;
            }
          });
        } catch (e) {
          console.error('[Turnstile] render falló:', e);
          entregarToken(containerId, null);
        }
      });
    },

    /* Devuelve una promesa con el token, o null si no hubo forma de
       conseguirlo. Nunca rechaza: quien la llama decide qué hacer. */
    getToken: function (containerId) {
      var w = estado(containerId);
      if (w.token) return Promise.resolve(w.token);

      // Si nadie lo montó todavía (p. ej. el modal se abrió por una vía
      // que no pasa por openModal), lo montamos ahora.
      if (w.id === null) this.render(containerId);

      return new Promise(function (resolve) {
        var resuelto = false;
        function unaVez(token) {
          if (resuelto) return;
          resuelto = true;
          resolve(token || null);
        }
        w.waiters.push(unaVez);
        setTimeout(function () { unaVez(null); }, TOKEN_TIMEOUT_MS);
      });
    },

    /* Los tokens son de un solo uso. Hay que resetear después de cada
       envío, salga bien o mal, o el siguiente intento manda uno gastado
       y Supabase lo rechaza. */
    reset: function (containerId) {
      var w = estado(containerId);
      w.token = null;
      if (window.turnstile && w.id !== null) {
        try { window.turnstile.reset(w.id); } catch (e) { /* widget ya muerto */ }
      }
    }
  };
})();
