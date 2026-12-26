# Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
# SPDX-License-Identifier: MIT
#
# terreno.gd: la isla. Terreno.altura(x, z), en metros, es la única verdad del suelo: la usan la malla, el mapa del
# fondo que lee el mar, el barco cuando encalla y todo lo que se coloca encima.
class_name Terreno
extends MeshInstance3D

const ANCHO := 640.0
const CELDAS := 320  # 2 m por celda: suficiente para verla desde el agua
const FARO := Vector2(-92, -78)
const CALA := Vector2(30, -112)
const CIMA := Vector2(34, 42)

static var _alturas := PackedFloat32Array()


## Metros de costa: positivo tierra adentro, negativo mar afuera.
static func costa(x: float, z: float) -> float:
	var r := sqrt(x * x + z * z)
	if r < 1.0:
		return 110.0
	var ux := x / r
	var uz := z / r
	var borde := 112.0 + (Mate.capas(ux * 1.7 + 5.3, uz * 1.7 + 9.1, 4) - .47) * 150.0
	return borde - r


static func altura(x: float, z: float) -> float:
	var s := costa(x, z)
	# El cabo del faro sale de la costa y la cala se le mete.
	var df := Vector2(x, z).distance_to(FARO)
	s = maxf(s, 34.0 - df)
	var dc := Vector2(x, z).distance_to(CALA)
	s -= 58.0 * (1.0 - Mate.suave(12.0, 52.0, dc))
	if s < -120.0:
		return -20.0
	var n := Mate.capas(x * .018 + 3.0, z * .018 + 7.0, 5)
	if s <= 0.0:
		return maxf(-20.0, s * .13 - pow(-s * .035, 2.0) + (n - .5) * minf(-s * .12, 3.0))
	# Playa, luego lomas, luego el cerro.
	var alto := minf(s, 26.0) * .13
	var adentro := Mate.suave(14.0, 74.0, s)
	var cresta := 1.0 - absf(Mate.capas(x * .0125 + 11.0, z * .0125 + 2.0, 4) * 2.0 - 1.0)
	alto += adentro * (6.0 + 26.0 * n * cresta)
	var cerro := exp(-Vector2(x, z).distance_squared_to(CIMA) / 1900.0)
	# Barrancas que bajan de la cima: sin ellas el cerro parece un cono de arena.
	var rc := Vector2(x, z) - CIMA
	var gajo := atan2(rc.x, rc.y)
	var filo := absf(Mate.capas(cos(gajo) * 2.6 + 8.0, sin(gajo) * 2.6 + rc.length() * .012 + 3.0, 4) * 2.0 - .95)
	alto += cerro * (34.0 + 26.0 * cresta + 16.0 * n) * Mate.suave(4.0, 40.0, s)
	alto -= Mate.suave(.20, .0, filo) * minf(cerro * 16.0, 9.0) * Mate.suave(3.0, 20.0, rc.length())
	# Acantilado: en algunos rumbos la playa se vuelve pared.
	var pared := Mate.suave(.50, .64, Mate.ruido(atan2(x, z) * 2.4 + 40.0, 3.5))
	alto += pared * Mate.suave(1.0, 9.0, s) * (9.0 + 8.0 * n)
	# Mesa donde se para el faro.
	var mesa := 1.0 - Mate.suave(7.0, 24.0, df)
	return lerpf(alto, 10.5 + (n - .5) * .8, mesa)


## Pendiente como normal, para colocar cosas y para resbalar en la orilla.
static func normal(x: float, z: float, e := 1.0) -> Vector3:
	return Vector3(altura(x - e, z) - altura(x + e, z), 2.0 * e, altura(x, z - e) - altura(x, z + e)).normalized()


func _ready() -> void:
	var n := CELDAS + 1
	var paso := ANCHO / CELDAS
	if _alturas.is_empty():
		_alturas.resize(n * n)
		for j in n:
			for i in n:
				_alturas[j * n + i] = altura(i * paso - ANCHO / 2.0, j * paso - ANCHO / 2.0)
	var pos := PackedVector3Array()
	var nor := PackedVector3Array()
	pos.resize(n * n)
	nor.resize(n * n)
	for j in n:
		for i in n:
			var k := j * n + i
			var izq := _alturas[j * n + maxi(i - 1, 0)]
			var der := _alturas[j * n + mini(i + 1, CELDAS)]
			var atras := _alturas[maxi(j - 1, 0) * n + i]
			var frente := _alturas[mini(j + 1, CELDAS) * n + i]
			pos[k] = Vector3(i * paso - ANCHO / 2.0, _alturas[k], j * paso - ANCHO / 2.0)
			nor[k] = Vector3(izq - der, 2.0 * paso, atras - frente).normalized()
	var idx := PackedInt32Array()
	for j in CELDAS:
		for i in CELDAS:
			var p := j * n + i
			if maxf(maxf(_alturas[p], _alturas[p + 1]), maxf(_alturas[p + n], _alturas[p + n + 1])) < -7.0:
				continue  # el fondo hondo no se ve: no se dibuja
			idx.append_array([p, p + 1, p + n, p + 1, p + n + 1, p + n])
	var partes := []
	partes.resize(Mesh.ARRAY_MAX)
	partes[Mesh.ARRAY_VERTEX] = pos
	partes[Mesh.ARRAY_NORMAL] = nor
	partes[Mesh.ARRAY_INDEX] = idx
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, partes)
	mesh = m


## Alturas como textura, para que el mar sepa qué tan hondo está.
func mapa() -> ImageTexture:
	var n := CELDAS + 1
	var img := Image.create_from_data(n, n, false, Image.FORMAT_RF, _alturas.to_byte_array())
	img.convert(Image.FORMAT_RH)  # media precisión: WebGL 2 la suaviza sin extensiones
	return ImageTexture.create_from_image(img)
