(function () {
  'use strict';

  var visor = document.querySelector('.nv-hero-photos');
  if (!visor) return;
  var fotos = Array.from(visor.querySelectorAll('img'));
  if (fotos.length < 2) return;

  var movimientoReducido = window.matchMedia('(prefers-reduced-motion: reduce)');
  var actual = 0;
  var visible = !('IntersectionObserver' in window);
  var temporizador;

  function mostrar(indice) {
    actual = indice;
    fotos.forEach(function (foto, i) {
      foto.classList.toggle('es-activa', i === actual);
      if (i === actual) foto.removeAttribute('aria-hidden');
      else foto.setAttribute('aria-hidden', 'true');
    });
  }

  function programar() {
    clearTimeout(temporizador);
    if (movimientoReducido.matches || !visible || document.hidden) return;
    temporizador = setTimeout(function () {
      for (var paso = 1; paso < fotos.length; paso++) {
        var siguiente = (actual + paso) % fotos.length;
        if (fotos[siguiente].naturalWidth) { mostrar(siguiente); break; }
      }
      programar();
    }, 5000);
  }

  document.addEventListener('visibilitychange', programar);
  movimientoReducido.addEventListener('change', programar);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entradas) {
      visible = entradas[0].isIntersecting;
      programar();
    }).observe(visor);
  }

  mostrar(0);
  programar();
})();
