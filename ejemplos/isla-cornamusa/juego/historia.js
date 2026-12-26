// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha)
// SPDX-License-Identifier: MIT
// id: er-04c90385
// historia.js: lo que se cuenta en la isla Cornamusa. Solo datos; el motor es motor/historia.js.
// «cambia.clima» usa los nombres de motor/clima.js: calma, viento, lluvia, tormenta.
export const HISTORIA = {
  version: 1,
  titulo: 'Cornamusa',
  mundo: { clima: 'viento', faro: 'debil', pueblo: 'apagado' },
  lugares: {
    'mar-abierto': { nombre: 'Mar abierto' },
    'bahia': { nombre: 'La bahía' },
    'faro': { nombre: 'El faro' },
    'cuerno-norte': { nombre: 'Cuerno norte' },
    'cuerno-sur': { nombre: 'Cuerno sur' },
    'boca': { nombre: 'La boca' },
    'ultima-boya': { nombre: 'La última boya' },
  },
  personajes: {
    toban: { nombre: 'Tobán', desea: 'que la tormenta siga amarrada aquí' },
    ulme: { nombre: 'Ulme', desea: 'volver a su casa en Bajamar' },
  },
  eventos: {
    'primer-rayo': { que: 'La primera vez que navega con el farol prendido en agua abierta cae un rayo cerca, sin daño.', lugar: 'mar-abierto', texto: 'El rayo buscó tu farol.' },
    'aceite-entregado': { que: 'Se detiene junto al muelle del faro y descarga el barril.', lugar: 'faro', cambia: { clima: 'tormenta', faro: 'fuerte' }, texto: 'El faro crece. La lluvia también.' },
    'techos-vistos': { que: 'Pasa despacio sobre los techos hundidos de Bajamar.', lugar: 'bahia', texto: 'Hay una mesa puesta allá abajo.' },
    'parpadeo-visto': { que: 'Cerca del cuerno norte el faro parpadea tres veces; en cada apagón la lluvia se corta de golpe.', lugar: 'cuerno-norte', requiere: ['aceite-entregado'], texto: 'Otra vez. Justo con el faro.' },
    'losa-limpia': { que: 'Arrima la lancha a la ruina del cuerno sur y limpia la losa grabada con un balde de agua, sin bajarse.', lugar: 'cuerno-sur', requiere: ['aceite-entregado'], siNo: 'La losa está cubierta de sal. Primero, el aceite.', texto: 'Una lancha con farol. Detrás, una nube.' },
    'faro-tapado': { que: 'Jala la palanca que cierra las persianas del faro.', lugar: 'faro', requiere: ['toban-acepta'], cambia: { clima: 'lluvia', faro: 'tapado' }, siNo: 'Tobán no suelta la palanca.', texto: 'Arriba, las nubes dejan de girar.' },
    'farol-encendido': { que: 'Con el faro tapado, prende el farol de la lancha en la bahía.', lugar: 'bahia', requiere: ['faro-tapado'], cambia: { clima: 'tormenta' }, texto: 'La Mansa voltea hacia ti. Cerca corre más, y también pega.' },
    'boca-cruzada': { que: 'Cruza la boca entre las boyas rojas sin perder a la tormenta.', lugar: 'boca', requiere: ['farol-encendido'], texto: 'Viene detrás. Despacio.' },
    'farol-suelto': { que: 'En la última boya deja el farol sobre una balsa y corta la cuerda.', lugar: 'ultima-boya', requiere: ['boca-cruzada'], cambia: { clima: 'calma', pueblo: 'encendido' }, texto: 'La luz se va flotando. La lluvia se va con ella.' },
    'tercer-golpe': { que: 'La lancha recibe su tercer golpe, de piedra o de rayo.' },
  },
  pistas: [
    { id: 'pista-parpadeo', tipo: 've', en: 'parpadeo-visto', lugar: 'cuerno-norte', muestra: 'Cuando el faro se apaga un momento, la lluvia se corta; cuando vuelve, regresa.' },
    { id: 'pista-copla', tipo: 'oye', en: 'ulme-copla', lugar: 'cuerno-sur', muestra: 'La copla de Ulme: luz quieta, nube quieta; luz que anda, nube que sigue.' },
    { id: 'pista-losa', tipo: 'encuentra', en: 'losa-limpia', lugar: 'cuerno-sur', muestra: 'Una losa con tres dibujos: lancha con farol, nube detrás, pueblo seco.' },
  ],
  conclusiones: [
    { id: 'la-luz-la-amarra', verdad: 'La tormenta no ataca la isla: el faro la tiene amarrada, y una luz que se mueve se la puede llevar.', pistas: ['pista-parpadeo', 'pista-copla', 'pista-losa'], bastan: 2 },
  ],
  misiones: [
    { id: 'llevar-el-aceite', titulo: 'El encargo', objetivo: 'Lleva el aceite al faro entre las boyas rojas', termina: ['aceite-entregado'] },
    { id: 'saber-por-que', titulo: 'La lluvia que no se va', objetivo: 'Averigua por qué la tormenta no deja la isla', requiere: ['llevar-el-aceite'], termina: ['la-luz-la-amarra'] },
    { id: 'tapar-el-faro', titulo: 'La palanca', objetivo: 'Habla con Tobán y tapa la luz del faro', requiere: ['saber-por-que'], termina: ['faro-tapado'] },
    { id: 'llevarse-la-mansa', titulo: 'Mar adentro', objetivo: 'Prende tu farol y llévate la tormenta despacio', requiere: ['tapar-el-faro'], termina: ['farol-suelto'] },
  ],
  dialogos: [
    { id: 'toban-saluda', quien: 'toban', variantes: ['¿Traes aceite? Entonces eres bienvenido.', 'Amarra bien. Aquí todo se amarra.', 'No le hables a la lluvia. Se acostumbra.'] },
    { id: 'toban-gracias', quien: 'toban', requiere: ['aceite-entregado'], variantes: ['Mientras esto arda, la costa duerme seca.', 'Ya cumpliste. Vete antes de que preguntes.', 'Cada noche la misma lluvia. Mejor aquí que allá.'] },
    { id: 'toban-acepta', quien: 'toban', requiere: ['aceite-entregado', 'la-luz-la-amarra'], una: true, variantes: ['¿Llevártela? Mi padre lo hacía... Jala tú la palanca. Yo no puedo.'] },
    { id: 'toban-espera', quien: 'toban', requiere: ['toban-acepta', 'saber-por-que'], variantes: ['La palanca está arriba. No me hagas decirlo dos veces.', 'Si la pierdes de vista, regresa por ella.', 'Despacio. Las bestias grandes no corren.'] },
    { id: 'ulme-saluda', quien: 'ulme', variantes: ['Entre roja y roja, agua honda. Fuera de ahí, tú sabrás.', 'Apaga ese farol si quieres llegar.', 'Mi casa es la del techo verde. Sí, abajo.'] },
    { id: 'ulme-copla', quien: 'ulme', requiere: ['aceite-entregado'], variantes: ['Luz quieta, nube quieta. Luz que anda, nube que sigue.', 'Mi abuela la cantaba remando: luz que anda, nube que sigue.', '¿Mansa? Porque se deja llevar. ¿Por qué más?'] },
    { id: 'ulme-anima', quien: 'ulme', requiere: ['aceite-entregado', 'faro-tapado'], variantes: ['¡Se movió! Prende tu farol y no corras.', 'Por la boca, entre las rojas. Yo toco la campana.', 'En la última boya hay una balsa. Déjasela.'] },
  ],
  finales: [
    { id: 'amanece', titulo: 'Amanece en Cornamusa', resultado: 'gana', requiere: ['llevarse-la-mansa'], texto: 'Por primera vez en años se oye el agua y no la lluvia. En la bahía, bajo la lancha, se prende una ventana. Luego otra. Tobán baja del faro con las manos vacías. Ulme ya está remando a su casa.' },
    { id: 'terca-hundida', titulo: 'La Terca se fue a pique', resultado: 'pierde', requiere: ['tercer-golpe'], texto: 'Ulme te saca del agua con un gancho. «Otra vez», dice, y ya está remendando el casco.' },
  ],
};
