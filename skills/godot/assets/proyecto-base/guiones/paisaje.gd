# Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
# SPDX-License-Identifier: MIT
#
# paisaje.gd: lo que vive sobre la isla y alrededor. Plantas en MultiMesh (miles de copias en una sola llamada),
# piedras con choque, faro, muelle y las tres boyas.
class_name Paisaje
extends Node3D

## Las boyas rodean la isla; el barco va de una a otra y termina en el muelle.
const BOYAS := [Vector2(150, -120), Vector2(176, 96), Vector2(-150, 128)]
const MUELLE := Vector2(30, -96)  # punta del muelle
const SEMILLA := 4107  # del lugar, no de la partida: la isla siempre es la misma

var _hojas: Array[ShaderMaterial] = []
var _boyas: Array[Node3D] = []
var _focos: Array[StandardMaterial3D] = []
var _luces: Array[OmniLight3D] = []
var _haz: Node3D
var _haz_mat: ShaderMaterial
var _foco_faro: SpotLight3D
var _farol: OmniLight3D


func _ready() -> void:
	var azar := Mate.Azar.new(SEMILLA)
	_plantas(azar)
	_piedras(azar)
	_faro()
	_muelle()
	for p: Vector2 in BOYAS:
		_boya(p)


func _plantas(azar: Mate.Azar) -> void:
	var palmas: Array[Array] = [[], []]
	var matas: Array[Transform3D] = []
	var tonos: Array[Color] = []
	for _i in 9000:
		var x := azar.entre(-190, 190)
		var z := azar.entre(-190, 190)
		var y := Terreno.altura(x, z)
		var suerte := azar.sig()
		var giro := azar.sig() * TAU
		var talla := azar.sig()
		if y < 1.8 or Vector2(x, z).distance_to(Terreno.FARO) < 13.0:
			continue
		var n := Terreno.normal(x, z, 1.5)
		var manchas := Mate.capas(x * .03 + 9.0, z * .03, 3)
		if y < 13.0 and n.y > .86 and manchas > .40 and suerte < .30:
			var alto := lerpf(6.5, 11.0, talla)
			palmas[int(giro * 10.0) % 2].append(Transform3D(Basis(Vector3.UP, giro).scaled(Vector3(alto * 1.05, alto, alto * 1.05)), Vector3(x, y - .15, z)))
		elif y > 3.0 and n.y > .60 and manchas > .37:
			var t := lerpf(.9, 2.9, talla * talla) * (1.25 if y > 12.0 else .8)
			matas.append(Transform3D(Basis(Vector3.UP, giro).scaled(Vector3(t, t * lerpf(.8, 1.25, suerte), t)), Vector3(x, y - .3, z)))
			tonos.append(Color.WHITE.lerp(Color(1.35, 1.2, .8), suerte * .8))
	_sembrar(Modelar.palmera(3), palmas[0], [])
	_sembrar(Modelar.palmera(8), palmas[1], [])
	_sembrar(Modelar.mata(2.3), matas, tonos)


func _sembrar(malla: Mesh, lugares: Array, tonos: Array[Color]) -> void:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = not tonos.is_empty()
	mm.mesh = malla
	mm.instance_count = lugares.size()
	for i in lugares.size():
		mm.set_instance_transform(i, lugares[i])
		if mm.use_colors:
			mm.set_instance_color(i, tonos[i])
	var nodo := MultiMeshInstance3D.new()
	nodo.multimesh = mm
	var mat := ShaderMaterial.new()
	mat.shader = preload("res://sombreadores/hoja.gdshader")
	nodo.material_override = mat
	_hojas.append(mat)
	add_child(nodo)


func _piedras(azar: Mate.Azar) -> void:
	var mat := ShaderMaterial.new()
	mat.shader = preload("res://sombreadores/tierra.gdshader")
	mat.set_shader_parameter("arena", Color(.34, .31, .29))
	mat.set_shader_parameter("pasto", Color(.27, .33, .18))
	var mallas: Array[ArrayMesh] = [Modelar.piedra(1.0), Modelar.piedra(5.2), Modelar.piedra(9.7, .7)]
	var puestas := 0
	while puestas < 22:
		var a := azar.sig() * TAU
		var d := azar.entre(6.0, 30.0)
		var r := 112.0
		while Terreno.costa(sin(a) * r, cos(a) * r) > -d and r < 260.0:
			r += 2.0
		var p := Vector2(sin(a), cos(a)) * r
		var talla := azar.entre(1.6, 4.4)
		var giro := azar.sig() * TAU
		if p.distance_to(Terreno.CALA) < 62.0 or p.distance_to(Terreno.FARO) < 26.0:
			continue  # la entrada al muelle queda libre
		var cuerpo := StaticBody3D.new()
		cuerpo.position = Vector3(p.x, azar.entre(-.5, .4), p.y)
		cuerpo.add_to_group("piedras")
		var malla := mallas[puestas % 3]
		var b := Basis(Vector3.UP, giro).scaled(Vector3(talla, talla * azar.entre(.9, 2.1), talla * azar.entre(.7, 1.1)))
		var vista := Modelar.pieza(cuerpo, malla, mat)
		vista.transform.basis = b
		var forma := CollisionShape3D.new()
		var puntos := PackedVector3Array()
		for v: Vector3 in malla.get_faces():
			puntos.append(b * v)
		var hull := ConvexPolygonShape3D.new()
		hull.points = puntos
		forma.shape = hull
		cuerpo.add_child(forma)
		add_child(cuerpo)
		puestas += 1


func _faro() -> void:
	var y := Terreno.altura(Terreno.FARO.x, Terreno.FARO.y)
	var f := Node3D.new()
	f.position = Vector3(Terreno.FARO.x, y - .4, Terreno.FARO.y)
	add_child(f)
	var cal := Modelar.material(Color(.90, .87, .80), .85)
	var rojo := Modelar.material(Color(.66, .17, .12), .7)
	var oscuro := Modelar.material(Color(.13, .14, .15), .5)
	var piedra := Modelar.material(Color(.42, .39, .36), .95)
	Modelar.pieza(f, Modelar.tubo(4.4, 4.0, 1.6, 8), piedra, Vector3(0, .8, 0))
	for i in 5:
		var r0 := lerpf(3.0, 1.95, i / 5.0)
		var r1 := lerpf(3.0, 1.95, (i + 1) / 5.0)
		Modelar.pieza(f, Modelar.tubo(r0, r1, 3.6, 20), cal if i % 2 == 0 else rojo, Vector3(0, 3.4 + i * 3.6, 0))
	Modelar.pieza(f, Modelar.tubo(2.0, 2.8, .7, 20), oscuro, Vector3(0, 19.95, 0))
	for i in 12:
		var a := i / 12.0 * TAU
		Modelar.pieza(f, Modelar.tubo(.05, .05, 1.1, 5), oscuro, Vector3(cos(a) * 2.65, 20.8, sin(a) * 2.65))
	Modelar.pieza(f, Modelar.tubo(1.35, 1.35, 2.5, 12), Modelar.material(Color(1, .9, .7), .3, Color(1, .80, .46), 5.0), Vector3(0, 21.5, 0))
	for i in 6:
		var a := i / 6.0 * TAU
		Modelar.pieza(f, Modelar.tubo(.07, .07, 2.6, 5), oscuro, Vector3(cos(a) * 1.55, 21.5, sin(a) * 1.55))
	Modelar.pieza(f, Modelar.tubo(2.05, .1, 1.7, 12), rojo, Vector3(0, 23.6, 0))
	Modelar.pieza(f, Modelar.bola(.25, 8), oscuro, Vector3(0, 24.5, 0))
	# Casita del guardafaros
	Modelar.pieza(f, Modelar.caja(5, 3.2, 4), cal, Vector3(6.6, 1.7, 1.5))
	var techo := PrismMesh.new()
	techo.size = Vector3(5.8, 1.9, 4.8)
	Modelar.pieza(f, techo, rojo, Vector3(6.6, 4.2, 1.5))
	Modelar.pieza(f, Modelar.caja(.9, .9, .1), Modelar.material(Color(1, .8, .5), .4, Color(1, .66, .3), 2.5), Vector3(5.6, 2.0, -.55))
	# Haz que gira
	_haz = Node3D.new()
	_haz.position = Vector3(0, 21.6, 0)
	f.add_child(_haz)
	_haz_mat = ShaderMaterial.new()
	_haz_mat.shader = preload("res://sombreadores/haz.gdshader")
	for lado: float in [0.0, PI]:
		var cono := MeshInstance3D.new()
		cono.mesh = _cono(1.0, 15.0, 190.0)
		cono.material_override = _haz_mat
		cono.rotation.y = lado
		cono.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		_haz.add_child(cono)
	_foco_faro = SpotLight3D.new()
	_foco_faro.light_color = Color(1, .84, .58)
	_foco_faro.spot_range = 260.0
	_foco_faro.spot_angle = 9.0
	_foco_faro.rotation = Vector3(-.075, PI, 0)  # las luces miran a -z: se giran para seguir al cono
	_haz.add_child(_foco_faro)


# Cono abierto hacia +z; UV.y = 1 en la lámpara.
func _cono(cerca: float, lejos: float, largo: float) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	const LADOS := 28
	for i in LADOS + 1:
		var a := float(i) / LADOS * TAU
		for t: float in [0.0, 1.0]:
			var r := lerpf(cerca, lejos, t)
			st.set_uv(Vector2(float(i) / LADOS, 1.0 - t))
			st.set_normal(Vector3(cos(a), sin(a), 0))
			st.add_vertex(Vector3(cos(a) * r, sin(a) * r - largo * t * .075, largo * t))
	for i in LADOS:
		for v: int in [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3]:
			st.add_index(v)
	return st.commit()


func _muelle() -> void:
	var m := Node3D.new()
	m.position = Vector3(MUELLE.x, 0, MUELLE.y)
	add_child(m)
	var tabla := Modelar.material(Color(.42, .31, .21), .9)
	var tabla2 := Modelar.material(Color(.35, .26, .18), .95)
	var poste := Modelar.material(Color(.23, .18, .14), .95)
	for i in 46:
		Modelar.pieza(m, Modelar.caja(2.7, .12, .62), tabla if i % 3 else tabla2, Vector3(0, 1.45, i * .68))
	for i in 8:
		for lado: float in [-1.25, 1.25]:
			Modelar.pieza(m, Modelar.tubo(.14, .12, 6.0, 7), poste, Vector3(lado, -.9, i * 4.4 + .3))
	Modelar.pieza(m, Modelar.tubo(.08, .07, 3.4, 6), poste, Vector3(1.2, 3.0, .4))
	Modelar.pieza(m, Modelar.bola(.24, 10), Modelar.material(Color(1, .8, .5), .4, Color(1, .62, .26), 6.0), Vector3(1.2, 4.8, .4))
	_farol = OmniLight3D.new()
	_farol.position = Vector3(1.2, 4.8, .4)
	_farol.light_color = Color(1, .66, .34)
	_farol.light_energy = 3.0
	_farol.omni_range = 22.0
	m.add_child(_farol)


func _boya(p: Vector2) -> void:
	var b := Node3D.new()
	b.position = Vector3(p.x, 0, p.y)
	add_child(b)
	var rojo := Modelar.material(Color(.78, .20, .12), .45)
	var blanco := Modelar.material(Color(.92, .90, .84), .5)
	var fierro := Modelar.material(Color(.16, .17, .18), .5)
	Modelar.pieza(b, Modelar.tubo(1.0, 1.25, .9, 18), rojo, Vector3(0, .1, 0))
	Modelar.pieza(b, Modelar.tubo(1.25, .9, .35, 18), blanco, Vector3(0, .72, 0))
	for i in 4:
		var a := i / 4.0 * TAU + .4
		var pata := Modelar.pieza(b, Modelar.tubo(.06, .05, 2.6, 6), fierro, Vector3(cos(a) * .48, 2.1, sin(a) * .48))
		pata.rotation = Vector3(-sin(a) * .2, 0, cos(a) * .2)
	Modelar.pieza(b, Modelar.tubo(.42, .42, .12, 12), fierro, Vector3(0, 3.35, 0))
	var foco := Modelar.material(Color(.30, .33, .34), .2)
	foco.emission_enabled = true
	foco.emission = Color(.35, 1, .75)
	foco.emission_energy_multiplier = 0.0
	Modelar.pieza(b, Modelar.bola(.34, 14), foco, Vector3(0, 3.7, 0))
	var luz := OmniLight3D.new()
	luz.position = Vector3(0, 4.0, 0)
	luz.light_color = Color(.4, 1, .78)
	luz.omni_range = 30.0
	luz.light_energy = 0.0
	b.add_child(luz)
	_boyas.append(b)
	_focos.append(foco)
	_luces.append(luz)


## Cada cuadro: viento en las hojas, boyas a flote, haz del faro. «noche» va de 0 (día) a 1 (tormenta).
func cuadro(t: float, viento: float, noche: float, prendidas: Array) -> void:
	for m in _hojas:
		m.set_shader_parameter("viento", viento)
	for i in _boyas.size():
		var p: Vector2 = BOYAS[i]
		var b := _boyas[i]
		b.position.y = Mar.altura(p.x, p.y, t) - .1
		b.rotation = Vector3((Mar.altura(p.x, p.y - 1.2, t) - Mar.altura(p.x, p.y + 1.2, t)) * .3, 0, (Mar.altura(p.x + 1.2, p.y, t) - Mar.altura(p.x - 1.2, p.y, t)) * .3)
		var si := 1.0 if prendidas[i] else 0.0
		_focos[i].emission_energy_multiplier = si * 7.0
		_luces[i].light_energy = si * 4.0
	_haz.rotation.y = t * .42  # una vuelta cada 15 segundos: barre, no parpadea
	_haz_mat.set_shader_parameter("fuerza", lerpf(.05, 1.0, noche))
	_foco_faro.light_energy = lerpf(0.0, 26.0, noche)
	_farol.light_energy = lerpf(.6, 4.0, noche)
