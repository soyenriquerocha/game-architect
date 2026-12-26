// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha)
// SPDX-License-Identifier: MIT
// id: er-04c90385
// historia-ejemplo.js: una HISTORIA completa para copiar la forma, no el contenido. Es el mundo de Cuesta Tibia, el
// mismo de la skill mundo: un barrio que flota sobre masa que leuda. Tiene misterio, decisión y dos finales.
export const HISTORIA = {
  version: 1,
  titulo: 'Cuesta Tibia',
  mundo: { hora: 'amanecer', altura: 3 },
  lugares: {
    'panaderia': { nombre: 'La panadería' },
    'calle': { nombre: 'La cuesta' },
    'sotano': { nombre: 'El sótano', requiere: ['llave-del-sotano'] }, // el lugar entero está cerrado hasta tener la llave
    'borde': { nombre: 'El borde' },
  },
  personajes: {
    dorna: { nombre: 'Dorna', desea: 'volver a ver a su hermana, que se quedó en el valle' },
    pilo: { nombre: 'Pilo', desea: 'que la calle no baje ni un palmo' },
  },
  eventos: {
    'pan-a-pilo': { que: 'Entrega el primer pan en la caseta de las pesas.', lugar: 'calle', texto: 'Pilo lo pesa antes de morderlo.' },
    'pan-al-borde': { que: 'Deja el segundo pan en la canasta del borde.', lugar: 'borde', texto: 'La canasta ya tenía migas. ¿De quién?' },
    'marca-vista': { que: 'Mira la marca de gis en la pared: la calle está más abajo que ayer.', lugar: 'calle', requiere: ['repartir'], da: ['calle-baja'], texto: 'Ayer la raya me llegaba al hombro.' },
    'huellas-seguidas': { que: 'Sigue las huellas blancas desde el horno hasta la puerta del sótano.', lugar: 'panaderia', requiere: ['calle-baja'], texto: 'No es harina. Es sal.' },
    'escalera-medida': { que: 'Jala la escalera de cuerda del borde: cada mañana le quitan un nudo.', lugar: 'borde', requiere: ['calle-baja'], texto: 'Diecinueve nudos cortados. Uno por día.' },
    'costal-abierto': { que: 'Abre el costal dormido del sótano y encuentra un sobre.', lugar: 'sotano', requiere: ['calle-baja'], siNo: 'La puerta del sótano pide llave.', texto: '«Ya casi te alcanzo. Tu hermana.»' },
    'echar-sal': { que: 'Echa el último puño de sal en la masa madre.', lugar: 'sotano', requiere: ['dorna-la-baja'], sin: ['dar-brasa'], da: ['decidido'], cambia: { altura: 0 } },
    'dar-brasa': { que: 'Le da brasa a la masa madre para que vuelva a crecer.', lugar: 'sotano', requiere: ['dorna-la-baja'], sin: ['echar-sal'], da: ['decidido'], cambia: { altura: 5 } },
  },
  pistas: [
    { id: 'pista-huellas', tipo: 've', en: 'huellas-seguidas', lugar: 'panaderia', muestra: 'Huellas de sal, chiquitas, que van del horno al sótano.' },
    { id: 'pista-dorna', tipo: 'oye', en: 'dorna-se-delata', lugar: 'panaderia', muestra: 'Dorna cuenta nudos en voz baja mientras amasa.' },
    { id: 'pista-escalera', tipo: 've', en: 'escalera-medida', lugar: 'borde', muestra: 'Una escalera que se acorta un nudo cada mañana.' },
    { id: 'pista-carta', tipo: 'encuentra', en: 'costal-abierto', lugar: 'sotano', muestra: 'Una carta que llegó de abajo.' },
  ],
  conclusiones: [
    { id: 'dorna-la-baja', verdad: 'Dorna está bajando la calle a propósito para que la escalera alcance el valle.', pistas: ['pista-huellas', 'pista-dorna', 'pista-escalera', 'pista-carta'], bastan: 2 },
  ],
  misiones: [
    { id: 'repartir', titulo: 'El reparto', objetivo: 'Entrega los dos panes de la mañana', termina: ['pan-a-pilo', 'pan-al-borde'], da: ['llave-del-sotano'] },
    { id: 'saber-quien', titulo: 'Un escalón menos', objetivo: 'Averigua por qué la calle amanece más abajo', requiere: ['repartir'], termina: ['dorna-la-baja'] },
    { id: 'decidir', titulo: 'La masa madre', objetivo: 'Baja al sótano y decide: sal o brasa', requiere: ['saber-quien'], termina: ['decidido'] },
  ],
  dialogos: [
    { id: 'dorna-saluda', quien: 'dorna', variantes: ['Todavía está tibio. Corre.', 'El pan no espera y la cuesta tampoco.', 'Con dos manos, que rueda.'] },
    { id: 'dorna-se-delata', quien: 'dorna', requiere: ['calle-baja'], variantes: ['Veinte, veintiuno... ¿Qué? Contaba panes.', '¿La calle? Será que tú creciste.', 'La sal es para la masa. ¿Para qué más?'] },
    { id: 'dorna-confiesa', quien: 'dorna', requiere: ['calle-baja', 'dorna-la-baja'], variantes: ['Me faltan tres nudos. Tres. Decide tú, que tienes la llave.', 'Ella no pudo subir. Yo no sé volar.', 'Si le das brasa, no te voy a odiar.'] },
    { id: 'pilo-saluda', quien: 'pilo', variantes: ['Anota: un pan, dos migas, cero problemas.', 'No brinques. Lo digo en serio.', 'Hoy la calle pesa raro.'] },
    { id: 'pilo-teme', quien: 'pilo', requiere: ['dorna-la-baja'], variantes: ['Si bajamos, ¿quién nos vuelve a subir?', 'Allá abajo no hay sol. Aquí tampoco hay hermanas.', 'Yo peso cosas. Esto no lo sé pesar.'] },
  ],
  finales: [
    { id: 'final-abajo', titulo: 'El último nudo', resultado: 'gana', requiere: ['decidir', 'echar-sal'], texto: 'La calle se posa en el valle con un suspiro de harina. Alguien toca la campanilla desde afuera. Dorna no pregunta quién es.' },
    { id: 'final-arriba', titulo: 'Un palmo más alto', resultado: 'gana', requiere: ['decidir', 'dar-brasa'], texto: 'La cuesta sube hasta donde da el sol. Dorna cuelga la canasta en el borde, con pan para dos, y le amarra una cuerda nueva. Más larga.' },
  ],
};
