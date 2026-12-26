// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha)
// SPDX-License-Identifier: MIT
// id: er-04c90385
// parametros.js: los números que se ajustan jugando. Cambia aquí, no dentro del código.
export const PARAMETROS = {
  lancha: { rapidez: 8.5, atras: 3, empuje: .6, giro: .85, calado: .7, deriva: .7 },
  camara: { distance: 12.5, up: 4.4, ahead: 7, view: 60, look: 1.4 },
  casco: 3,              // golpes que aguanta
  aceite: 95,            // segundos de farol con el tanque lleno
  mansa: { paso: 4.4, deprisa: 6.6, despacio: 2.2, alcance: 82, cerca: 24, radio: 62, visible: 170 }, // la tormenta: m/s, y a qué distancia te pierde o te amenaza. Cerca del farol corre; lejos se arrastra
  cosas: { alcance: 7, brillo: 48 }, // a cuántos metros se rescata con el farol, y desde dónde se ve el brillo
  rayo: { carga: 9, descarga: 3 }, // segundos con el farol expuesto antes del rayo, y cuánto tarda en olvidarte
  musica: { tono: 're', modo: 'dorico', pulso: 66, acordes: [1, 4, 6, 5], ritmo: .12, melodia: true, semilla: 11, peligro: true },
  musicaFinal: { tono: 're', modo: 'lidio', pulso: 66, acordes: [1, 2, 6, 5], ritmo: 0, semilla: 4 },
};
