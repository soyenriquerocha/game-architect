// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// niveles-ejemplo.js: tres niveles cortos que pasan revisar-niveles.mjs. Copia la FORMA a juego/niveles.js, no el lugar:
// tu juego necesita los suyos. Metros; rumbo 0 mira a +z y, viendo hacia allá, x crece a la IZQUIERDA. Todo se mide desde el
// centro: una caja con ax: 3 mide 6 metros de ancho.

/** Tipos de rival: solo lo que cambia frente a RIVAL (motor/rivales.js). */
export const TIPOS = {
  guardia: { velocidad: 2.6, vida: 2, ve: 9, color: '#7a4a8c' },
  corredor: { velocidad: 4.4, vida: 1, ve: 11, aviso: .6, color: '#b5533c' },
};

export const NIVELES = [
  { id: 'patio', nombre: 'El patio', ensena: 'saltar', practica: [0, 5],
    suelo: null, entrada: [0, 0, 0], meta: { x: 0, z: 24.5 },
    cajas: [
      { x: 0, z: 3, ax: 4, az: 5, alto: 0 },                       // aquí se practica: un escalón bajo y suelo alrededor
      { x: 0, z: 5.5, ax: 1.6, az: 1, alto: .9, color: '#c98f5a' },
      { x: 0, z: 12, ax: 3, az: 2.4, alto: 0 },                    // primer hueco: 1.6 m
      { x: 1.5, z: 18, ax: 2.4, az: 1.6, alto: .8 },               // segundo: 2 m y un poco más arriba
      { x: 0, z: 24, ax: 3.5, az: 2.6, alto: 0 },
    ],
    premios: [[0, 5.5], [0, 12], [1.5, 18]] },

  { id: 'almacen', nombre: 'El almacén', ensena: 'llaves', practica: [-7, 6],
    suelo: 0, // los muros miden 4.2: desde la caja más alta, un salto no los pasa
    entrada: [0, -7, 0], meta: { x: 0, z: 13 },
    cajas: [
      { x: 0, z: -9, ax: 11, az: .4, alto: 4.2 }, { x: 0, z: 16, ax: 11, az: .4, alto: 4.2 },
      { x: -11, z: 3.5, ax: .4, az: 12.9, alto: 4.2 }, { x: 11, z: 3.5, ax: .4, az: 12.9, alto: 4.2 },
      { x: -6.4, z: 8, ax: 4.9, az: .4, alto: 4.2 }, { x: 6.4, z: 8, ax: 4.9, az: .4, alto: 4.2 },   // muro con hueco al centro
      { x: 5, z: 2, ax: 1.4, az: 1.4, alto: .8, color: '#c98f5a' }, { x: 7.4, z: 2, ax: 1, az: 1.4, alto: 1.6, color: '#c98f5a' },
    ],
    puertas: [{ id: 'porton', llave: 'bronce', x: 0, z: 8, ax: 1.5, az: .3 }],  // se ve desde la entrada
    llaves: [{ id: 'bronce', x: 7.4, z: 2 }],                                    // arriba de las cajas: usa el salto del nivel anterior
    premios: [[-7, 6], [5, 2]] },

  { id: 'azotea', nombre: 'La azotea', ensena: 'rival-guardia', practica: [0, -8],
    suelo: 0, entrada: [0, -12, 0], meta: { x: 0, z: 15, pide: 'rivales' }, tiempo: 90,
    cajas: [
      { x: 0, z: -14, ax: 10, az: .4, alto: 1.4 }, { x: 0, z: 17, ax: 10, az: .4, alto: 1.4 },
      { x: -10, z: 1.5, ax: .4, az: 15.9, alto: 1.4 }, { x: 10, z: 1.5, ax: .4, az: 15.9, alto: 1.4 },
      { x: -4, z: 0, ax: 1.6, az: 1.2, alto: 1.6, color: '#c98f5a' }, { x: 5, z: 6, ax: 1.2, az: 1.8, alto: 1.6, color: '#c98f5a' },
    ],
    rivales: [{ tipo: 'guardia', x: 3, z: 1 }, { tipo: 'guardia', x: -4, z: 9 }],
    reposos: [[0, 4]], premios: [[-4, 0], [7, 12]] },
];
