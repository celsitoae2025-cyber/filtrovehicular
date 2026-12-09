/* ============================================================
   WHATSAPP SUPPORT — el FAB abre una lista de opciones y cada
   una le escribe al bot pidiendo esa opción concreta.

   El texto de cada enlace lleva dos cosas: la frase que activa al
   bot ("estoy en Filtro Vehicular+") y lo que el cliente quiere.
   El bot entiende ambas de una y responde directo esa opción, sin
   hacerle elegir otra vez en el menú del chat.
============================================================ */

(function () {
  window.Consultia = window.Consultia || {};

  // El orden y los textos son los que ve el cliente. La frase de la
  // derecha es la que se le manda al bot: cambiarla puede hacer que el
  // bot responda otra opción, así que conviene dejarla como está.
  var OPCIONES = [
    { n: 1, titulo: 'Cómo registrarme',        pide: 'quiero saber cómo registrarme' },
    { n: 2, titulo: 'Cómo recargar créditos',  pide: 'quiero saber cómo recargar créditos' },
    { n: 3, titulo: 'Precios de créditos',     pide: 'quiero ver los precios de los créditos' },
    { n: 4, titulo: 'Cómo hacer una consulta', pide: 'quiero saber cómo hacer una consulta' },
    { n: 5, titulo: 'Qué servicios ofrecen',   pide: 'quiero saber qué servicios ofrecen' },
    { n: 6, titulo: 'Hablar con un asesor',    pide: 'quiero hablar con un asesor' },
  ];

  function enlace(pide) {
    var msg = Consultia.greeting() + ', estoy en Filtro Vehicular+ y ' + pide + '.';
    return 'https://wa.me/' + Consultia.WHATSAPP_NUMBER + '?text=' + encodeURIComponent(msg);
  }

  // Flecha fina a la derecha de cada opción. Sustituye a los círculos de
  // colores numerados que había antes: seis discos verdes en fila pesaban
  // mucho y no aportaban nada — el número no significa nada para el cliente.
  var FLECHA = '<svg class="wa-menu-flecha" viewBox="0 0 24 24" fill="none" ' +
               'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" ' +
               'stroke-linejoin="round" aria-hidden="true">' +
               '<path d="M9 6l6 6-6 6"/></svg>';

  function pintar(menu) {
    var h = '<div class="wa-menu-cabecera">' +
              '<p class="wa-menu-titulo" id="waMenuTitulo">¿En qué te ayudamos?</p>' +
              '<button type="button" class="wa-menu-cerrar" aria-label="Cerrar">&times;</button>' +
            '</div>';
    OPCIONES.forEach(function (o, i) {
      var clase = 'wa-menu-opcion' + (i === OPCIONES.length - 1 ? ' es-asesor' : '');
      h += '<a class="' + clase + '" href="' + enlace(o.pide) + '"' +
           ' target="_blank" rel="noopener noreferrer">' +
           '<span class="wa-menu-txt">' + o.titulo + '</span>' + FLECHA + '</a>';
    });
    menu.innerHTML = h;
  }

  Consultia.initWhatsappSupport = function () {
    var fab = document.getElementById('waSupport');
    var menu = document.getElementById('waMenu');
    if (!fab || !menu) return;

    fab.addEventListener('click', function () {
      pintar(menu);
      menu.showModal();
      document.body.classList.add('wa-abierto');
      fab.setAttribute('aria-expanded', 'true');
    });

    menu.addEventListener('close', function () {
      document.body.classList.remove('wa-abierto');
      fab.setAttribute('aria-expanded', 'false');
    });

    menu.addEventListener('click', function (e) {
      if (e.target.closest('.wa-menu-opcion, .wa-menu-cerrar')) {
        menu.close();
      } else if (e.target === menu) {
        var r = menu.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) menu.close();
      }
    });
  };
})();
