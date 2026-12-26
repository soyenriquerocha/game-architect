// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// en-celular.js: el teléfono puede borrar lo que una página guarda (localStorage). Aquí cada dato se copia también al
// almacén de la app (Preferences) y se recupera antes de abrir el juego. Fuera de la app no hace nada.
(() => {
  const C = globalThis.Capacitor; if (!C?.isNativePlatform?.()) return;
  const almacen = (que, datos) => C.nativePromise('Preferences', que, datos), callar = () => {};
  const poner = Storage.prototype.setItem, quitar = Storage.prototype.removeItem, limpiar = Storage.prototype.clear;
  const copia = k => !k.endsWith(':_'); // la prueba de escritura de guardado.js no se copia
  globalThis.__antes = Promise.race([(async () => {
    const { keys } = await almacen('keys', {});
    for (const key of keys) { if (localStorage.getItem(key) !== null) continue; const { value } = await almacen('get', { key }); if (value !== null) poner.call(localStorage, key, value); }
  })().catch(callar), new Promise(r => setTimeout(r, 1500))]); // si el almacén no contesta, el juego abre igual
  Storage.prototype.setItem = function (k, v) { poner.call(this, k, v); if (this === localStorage && copia(String(k))) almacen('set', { key: String(k), value: String(v) }).catch(callar); };
  Storage.prototype.removeItem = function (k) { quitar.call(this, k); if (this === localStorage && copia(String(k))) almacen('remove', { key: String(k) }).catch(callar); };
  Storage.prototype.clear = function () { limpiar.call(this); if (this === localStorage) almacen('clear', {}).catch(callar); };
})();
