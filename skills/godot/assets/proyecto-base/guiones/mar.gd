# Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
# SPDX-License-Identifier: MIT
#
# mar.gd: una sola cuenta de ola para el dibujo (sombreadores/mar.gdshader) y para lo que flota. Los seis datos y la
# fórmula son los de juego/motor/agua.js. Si cambias una ola, cámbiala solo aquí: el sombreador la recibe de este guion.
class_name Mar
extends MeshInstance3D

# [grados respecto al viento, largo en metros, altura en metros]
const OLAS := [[0, 61, .62], [-24, 37, .38], [31, 23.5, .24], [-52, 13.7, .13], [14, 8.3, .075], [63, 5.1, .04]]
const G := 9.81
const VIENTO := Vector2(.6, .8)
const FILO := .8  # cuánto se afila la cresta
const ESTELA := 28  # puntos que recuerda la estela del barco

## Multiplica la altura de todas las olas. La mueve el clima.
static var fuerza := 1.0
static var _dx := PackedFloat64Array()
static var _dz := PackedFloat64Array()
static var _k := PackedFloat64Array()
static var _alto := PackedFloat64Array()
static var _w := PackedFloat64Array()

## Segundos de mar. Solo avanza en el paso fijo del juego.
var t := 0.0
var _material: ShaderMaterial
var _estela: Array[Vector4] = []
var _para_estela := 0.0


static func _static_init() -> void:
	var base := atan2(VIENTO.y, VIENTO.x)
	for ola: Array in OLAS:
		var a := base + deg_to_rad(ola[0])
		var k := TAU / float(ola[1])
		_dx.append(cos(a))
		_dz.append(sin(a))
		_k.append(k)
		_alto.append(ola[2])
		_w.append(sqrt(G * k))


static func _desplazar(x: float, z: float, seg: float) -> Vector3:
	var ox := 0.0
	var oy := 0.0
	var oz := 0.0
	for i in OLAS.size():
		var a := _alto[i] * fuerza
		var q := _k[i] * (_dx[i] * x + _dz[i] * z) - _w[i] * seg
		var c := cos(q) * a * FILO
		ox += _dx[i] * c
		oz += _dz[i] * c
		oy += sin(q) * a
	return Vector3(ox, oy, oz)


## Altura del agua en (x, z) en el segundo «seg». La ola también empuja el agua de lado, así que se busca qué punto en
## reposo cayó aquí.
static func altura(x: float, z: float, seg: float) -> float:
	var px := x
	var pz := z
	for _i in 4:
		var o := _desplazar(px, pz, seg)
		px = x - o.x
		pz = z - o.z
	return _desplazar(px, pz, seg).y


func _ready() -> void:
	mesh = _malla()
	custom_aabb = AABB(Vector3(-9000, -30, -9000), Vector3(18000, 60, 18000))
	cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_material = material_override as ShaderMaterial
	for _i in ESTELA:
		_estela.append(Vector4.ZERO)


## Mapa del fondo: con él, el agua se aclara y hace espuma donde toca tierra.
func poner_fondo(mapa: Texture2D, ancho: float) -> void:
	_material.set_shader_parameter("fondo", mapa)
	_material.set_shader_parameter("fondo_ancho", ancho)


func reiniciar() -> void:
	t = 0.0
	_para_estela = 0.0
	for i in ESTELA:
		_estela[i] = Vector4.ZERO


## Paso fijo: avanza la ola y anota por dónde pasó la popa.
func paso(h: float, popa := Vector3.ZERO, rapidez := 0.0) -> void:
	t += h
	_para_estela -= h
	for i in ESTELA:
		_estela[i].z += h
	if _para_estela <= 0.0:
		_para_estela = 0.22
		_estela.pop_back()
		_estela.push_front(Vector4(popa.x, popa.z, 0.0, clampf(rapidez / 8.0, 0.0, 1.0)))
	_estela[0] = Vector4(popa.x, popa.z, 0.0, clampf(rapidez / 8.0, 0.0, 1.0))


## Cada cuadro: manda la fase a la tarjeta gráfica y centra la malla en la cámara.
func cuadro(camara: Vector3, atraso: float, lluvia: float) -> void:
	var olas := PackedVector4Array()
	var fase := PackedFloat32Array()
	for i in OLAS.size():
		olas.append(Vector4(_dx[i], _dz[i], _k[i], _alto[i] * fuerza))
		fase.append(fposmod(_w[i] * (t - atraso), TAU))
	_material.set_shader_parameter("ola", olas)
	_material.set_shader_parameter("fase", fase)
	_material.set_shader_parameter("fuerza", fuerza)
	_material.set_shader_parameter("lluvia", lluvia)
	_material.set_shader_parameter("estela", PackedVector4Array(_estela))
	global_position = Vector3(roundf(camara.x / 2.0) * 2.0, 0.0, roundf(camara.z / 2.0) * 2.0)


# Anillos finos junto a la cámara y cada vez más abiertos hasta el horizonte.
func _malla() -> ArrayMesh:
	const VUELTAS := 170
	const GAJOS := 200
	var pos := PackedVector3Array([Vector3.ZERO])
	var idx := PackedInt32Array()
	for r in range(1, VUELTAS + 1):
		var radio := 1.0 * r + 7000.0 * pow(float(r) / VUELTAS, 9.0)
		for a in GAJOS:
			var ang := (a + (r % 2) * .5) / GAJOS * TAU
			pos.append(Vector3(cos(ang) * radio, 0, sin(ang) * radio))
	# En Godot la cara visible gira como el reloj, al revés que en three.js.
	for a in GAJOS:
		idx.append_array([0, 1 + a, 1 + (a + 1) % GAJOS])
	for r in range(1, VUELTAS):
		for a in GAJOS:
			var p := 1 + (r - 1) * GAJOS + a
			var q := 1 + (r - 1) * GAJOS + (a + 1) % GAJOS
			idx.append_array([p, p + GAJOS, q, q, p + GAJOS, q + GAJOS])
	var partes := []
	partes.resize(Mesh.ARRAY_MAX)
	partes[Mesh.ARRAY_VERTEX] = pos
	partes[Mesh.ARRAY_INDEX] = idx
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, partes)
	return m
