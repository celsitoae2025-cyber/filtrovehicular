const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function account() {
  const windowEvents = {};
  function element() {
    return { hidden: false, dataset: {}, textContent: '', attributes: {}, events: {}, children: [],
      setAttribute(n, v) { this.attributes[n] = v; },
      addEventListener(n, fn) { (this.events[n] ||= []).push(fn); },
      appendChild(node) { this.children.push(node); },
      closest() { return null; }
    };
  }
  const ids = Object.fromEntries(['nvAvatar', 'nvAbrirMenu', 'nvPanelCuenta', 'nvPanelSecciones',
    'nvNavegacionPlantilla', 'nvYoNombre', 'nvYoCorreo', 'nvYoTelefono', 'nvYoPlan',
    'nvAvatarGrande', 'nvYoAccionSaldo'].map(id => [id, element()]));
  const menuAvatar = element(), saldo = element(), units = element(), sidebar = element();
  const categorias = { open: false };
  sidebar.querySelector = () => categorias;
  const emit = (el, type, event = {}) => (el.events[type] || []).forEach(fn => fn(event));
  const panel = ids.nvPanelCuenta;
  panel.open = false;
  panel.showModal = () => { panel.open = true; };
  panel.close = () => { panel.open = false; emit(panel, 'close'); };
  panel.getBoundingClientRect = () => ({ left: 72, top: 0, right: 392, bottom: 844 });
  ids.nvNavegacionPlantilla.content = { cloneNode: () => element() };
  const doc = {
    getElementById: id => ids[id] || null,
    querySelector: selector => selector === '#nvApp .nv-lado' ? sidebar : null,
    querySelectorAll: selector => ({ '[data-avatar-iniciales]': [ids.nvAvatar, menuAvatar, ids.nvAvatarGrande], '[data-saldo]': [saldo], '[data-saldo-uni]': [units] })[selector] || [],
    addEventListener() {}
  };
  const window = { Consultia: {}, addEventListener(n, fn) { (windowEvents[n] ||= []).push(fn); } };
  const context = vm.createContext({ window, document: doc, console, location: new URL('https://example.test/app#consultar'), history: {} });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/nueva/nucleo.js'), 'utf8'), context);
  const NV = window.Consultia.NV;
  NV.conectarMenuCuenta();
  return { NV, ids, panel, sidebar, menuAvatar, saldo, units, emit };
}

test('la identidad se muestra completa y las iniciales coinciden en los tres avatares', () => {
  const s = account();
  s.NV.usuario = { email: 'juan.de.villar@correo.com' };
  s.NV.perfil = { full_name: 'Juan de Villar', phone: '999000111' };
  s.NV.pintarIdentidad();
  assert.equal(s.ids.nvYoNombre.textContent, 'Juan de Villar');
  assert.equal(s.ids.nvYoCorreo.textContent, 'juan.de.villar@correo.com');
  assert.match(s.ids.nvYoTelefono.textContent, /999000111/);
  assert.equal(s.ids.nvYoTelefono.hidden, false);
  assert.equal(s.ids.nvYoPlan.textContent, 'Plan · Créditos');
  for (const el of [s.ids.nvAvatar, s.menuAvatar, s.ids.nvAvatarGrande]) assert.equal(el.textContent, 'JV');
  s.NV.perfil.full_name = 'María Rivera';
  s.NV.pintarIdentidad();
  assert.equal(s.ids.nvAvatar.textContent, 'MR');
  assert.match(s.ids.nvAvatar.attributes['aria-label'], /María Rivera/);
});

test('sin nombre de perfil usa los datos disponibles sin dejar la cabecera vacía', () => {
  const s = account();
  s.NV.usuario = { email: 'juan@correo.com', user_metadata: { name: 'Juan Díaz' } };
  s.NV.pintarIdentidad();
  assert.equal(s.ids.nvYoNombre.textContent, 'Juan Díaz');
  s.NV.usuario.user_metadata = {};
  s.NV.pintarIdentidad();
  assert.equal(s.ids.nvYoNombre.textContent, 'juan');
  s.NV.usuario = null;
  s.NV.pintarIdentidad();
  assert.equal(s.ids.nvYoNombre.textContent, 'Mi cuenta');
  assert.equal(s.ids.nvYoTelefono.hidden, true);
});

test('saldo ilimitado ofrece Ver pagos y un saldo por créditos ofrece Recargar', () => {
  const s = account();
  s.NV.perfil = { is_admin: true, credits_balance: 240 };
  s.NV.pintarSaldo();
  assert.equal(s.saldo.textContent, 'Ilimitado');
  assert.equal(s.units.hidden, true);
  assert.equal(s.ids.nvYoAccionSaldo.textContent, 'Ver pagos');
  s.NV.perfil.is_admin = false;
  s.NV.pintarSaldo();
  assert.equal(s.saldo.textContent, '240');
  assert.equal(s.units.hidden, false);
  assert.equal(s.ids.nvYoAccionSaldo.textContent, 'Recargar');
});

test('la hamburguesa abre el diálogo y refleja el cierre nativo', () => {
  const s = account();
  s.emit(s.ids.nvAbrirMenu, 'click');
  assert.equal(s.panel.open, true);
  assert.equal(s.ids.nvAbrirMenu.attributes['aria-expanded'], 'true');
  s.panel.close();
  assert.equal(s.ids.nvAbrirMenu.attributes['aria-expanded'], 'false');
  s.emit(s.ids.nvAvatar, 'click');
  assert.equal(s.panel.open, false);
});

test('el panel conserva los clics internos y cierra al tocar el fondo o elegir un destino', () => {
  const s = account();
  s.emit(s.ids.nvAbrirMenu, 'click');
  const click = (target, x) => s.emit(s.panel, 'click', { target, clientX: x, clientY: 20 });
  click(s.panel, 130);
  assert.equal(s.panel.open, true);
  click(s.panel, 16);
  assert.equal(s.panel.open, false);
  s.emit(s.ids.nvAbrirMenu, 'click');
  click({ closest: () => ({ href: '#cuenta' }) }, 130);
  assert.equal(s.panel.open, false);
});

test('el menú y la barra lateral se inicializan una sola vez', () => {
  const s = account();
  s.NV.conectarMenuCuenta();
  assert.equal(s.ids.nvAbrirMenu.events.click.length, 1);
  assert.equal(s.sidebar.children.length, 1);
  assert.equal(s.ids.nvPanelSecciones.children.length, 1);
});
