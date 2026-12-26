# Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
# SPDX-License-Identifier: MIT
#
# barco.gd: flota con Mar.altura(), se maneja con las acciones «avanzar», «frenar», «babor» y «estribor», choca con las
# piedras (física de Godot) y encalla donde el suelo sube (Terreno.altura).
class_name Barco
extends CharacterBody3D

signal golpe(fuerza: float)

# Números que se ajustan jugando.
const VELOCIDAD := 11.0  # metros por segundo a toda vela
const ARRANQUE := .55  # qué tan rápido toma velocidad
const FRENADO := .9
const GIRO := .85  # radianes por segundo con buena marcha
const LARGO := 7.2
const ANCHO := 2.5
const HUNDIDO := .05  # cuánto baja el casco del nivel del agua en reposo
const CALADO := .75  # agua que necesita debajo para no encallar

var rumbo := 0.0  # 0 mira a +z
var marcha := 0.0
var timon := 0.0
var _y := Mate.Resorte.new(0.0, 5.0)
var _cabeceo := Mate.Resorte.new(0.0, 4.0)
var _balanceo := Mate.Resorte.new(0.0, 4.4)
var _antes := 0.0
var _espera_golpe := 0.0
var _vela: ShaderMaterial
var _foque: ShaderMaterial
var _botavara: Node3D
var _rocio: GPUParticles3D
var _farol: OmniLight3D


func _ready() -> void:
	motion_mode = CharacterBody3D.MOTION_MODE_FLOATING
	_armar()


func poner(donde: Vector2, hacia: float, t: float) -> void:
	rumbo = hacia
	marcha = 0.0
	timon = 0.0
	velocity = Vector3.ZERO
	_espera_golpe = 0.0
	_antes = 0.0
	_y.poner(Mar.altura(donde.x, donde.y, t) - HUNDIDO)
	_cabeceo.poner(0.0)
	_balanceo.poner(0.0)
	global_transform = Transform3D(Basis.from_euler(Vector3(0, rumbo, 0)), Vector3(donde.x, _y.x, donde.y))
	reset_physics_interpolation()


func popa() -> Vector3:
	return global_position - Vector3(sin(rumbo), 0, cos(rumbo)) * LARGO * .42


## Paso fijo. orden: x = timón (-1 babor, 1 estribor), y = vela (-1 a 1). viento: empuje lateral en m/s.
func paso(h: float, orden: Vector2, t: float, viento: Vector2) -> void:
	var s := sin(rumbo)
	var c := cos(rumbo)
	var x := global_position.x
	var z := global_position.z
	# Alturas del agua en proa, popa y costados.
	var L := LARGO / 2.0
	var A := ANCHO / 2.0
	var proa := Mar.altura(x + s * L, z + c * L, t)
	var atras := Mar.altura(x - s * L, z - c * L, t)
	var izq := Mar.altura(x + c * A, z - s * A, t)
	var der := Mar.altura(x - c * A, z + s * A, t)

	timon = Mate.acercar(timon, orden.x, 5.0, h)
	# Bajar una ola acelera y subirla frena.
	var meta := VELOCIDAD * (orden.y if orden.y > 0.0 else orden.y * .35) - clampf((proa - atras) / LARGO, -.5, .5) * 4.0 * absf(orden.y)
	marcha = Mate.acercar(marcha, meta, ARRANQUE if absf(meta) > absf(marcha) else FRENADO, h)
	# Sin marcha el timón casi no sirve, como en un barco real.
	rumbo = wrapf(rumbo - timon * GIRO * clampf(absf(marcha) / 5.0, .15, 1.0) * signf(marcha + .01) * h, -PI, PI)

	var y := _y.hacia((proa + atras + izq + der) / 4.0 - HUNDIDO, h)
	var cabeceo := _cabeceo.hacia(-atan2(proa - atras, LARGO), h)
	var escora := timon * clampf(marcha / VELOCIDAD, 0.0, 1.0) * -.16  # se recuesta hacia afuera de la vuelta
	var balanceo := _balanceo.hacia(atan2(izq - der, ANCHO) * .7 + escora, h)
	if _antes < -.10 and _cabeceo.v > _antes + .002 and cabeceo > .02 and marcha > 3.0:
		_rocio.restart()
	_antes = _cabeceo.v

	velocity = Vector3(s * marcha + viento.x, 0, c * marcha + viento.y)
	_espera_golpe = maxf(0.0, _espera_golpe - h)
	_encallar(h)
	global_position.y = y
	global_basis = Basis.from_euler(Vector3(cabeceo, rumbo, balanceo))
	move_and_slide()
	for i in get_slide_collision_count():
		var n := get_slide_collision(i).get_normal()
		n.y = 0.0
		if n.length() > .1:
			_chocar(n.normalized())
			break


func _encallar(h: float) -> void:
	for lado: float in [.5, -.5]:
		var px := global_position.x + sin(rumbo) * LARGO * lado
		var pz := global_position.z + cos(rumbo) * LARGO * lado
		var suelo := Terreno.altura(px, pz)
		if suelo > -CALADO:
			var n := Terreno.normal(px, pz, 2.0)
			var fuera := Vector3(n.x, 0, n.z)
			if fuera.length() < .01:
				fuera = Vector3(px, 0, pz)
			fuera = fuera.normalized()
			_chocar(fuera)
			velocity += fuera * (2.0 + (suelo + CALADO) * 4.0)
			marcha = Mate.acercar(marcha, 0.0, 2.5, h)


func _chocar(normal: Vector3) -> void:
	var frente := Vector3(sin(rumbo), 0, cos(rumbo))
	var contra := -(frente * marcha).dot(normal)
	if contra > 1.2:
		if _espera_golpe <= 0.0:
			_espera_golpe = .8
			golpe.emit(clampf(contra / VELOCIDAD, 0.0, 1.0))
		marcha *= -.35  # rebota


## Cada cuadro: vela, rocío y farol.
func cuadro(dt: float, fuerza_viento: float, noche: float) -> void:
	var lado := clampf(sin(rumbo - atan2(Mar.VIENTO.x, Mar.VIENTO.y)) * 3.0, -1.0, 1.0)
	if absf(lado) < .25:
		lado = .25
	var panza := -lado * (.35 + .55 * fuerza_viento)
	for m: ShaderMaterial in [_vela, _foque]:
		m.set_shader_parameter("viento", fuerza_viento)
		m.set_shader_parameter("panza", panza)
	_botavara.rotation.y = Mate.acercar(_botavara.rotation.y, lado * .42, 2.5, dt)
	_farol.light_energy = lerpf(.5, 3.2, noche)


func _armar() -> void:
	var piezas := Modelar.casco(LARGO, ANCHO, .75)
	var pintura := ShaderMaterial.new()
	pintura.shader = preload("res://sombreadores/casco.gdshader")
	var tablas := ShaderMaterial.new()
	tablas.shader = preload("res://sombreadores/cubierta.gdshader")
	var madera := Modelar.material(Color(.36, .22, .12), .6)
	var bronce := Modelar.material(Color(.55, .42, .22), .35)
	bronce.metallic = .7
	Modelar.pieza(self, piezas[0], pintura)
	Modelar.pieza(self, piezas[1], tablas)
	# Cabina
	Modelar.pieza(self, Modelar.caja(1.25, .55, 1.5), Modelar.material(Color(.86, .82, .72), .6), Vector3(0, .62, .35))
	Modelar.pieza(self, Modelar.caja(1.42, .08, 1.7), madera, Vector3(0, .93, .35))
	for lado: float in [-.64, .64]:
		for z: float in [.0, .7]:
			var ojo := Modelar.pieza(self, Modelar.tubo(.13, .13, .04, 14), Modelar.material(Color(1, .8, .5), .3, Color(1, .62, .28), 1.6), Vector3(lado, .66, z))
			ojo.rotation.z = PI / 2.0
	# Mástil, botavara y bauprés
	Modelar.pieza(self, Modelar.tubo(.09, .05, 7.4, 10), madera, Vector3(0, 4.1, 1.35))
	Modelar.pieza(self, Modelar.tubo(.06, .04, 1.7, 8), madera, Vector3(0, 1.22, 4.35), Vector3(PI / 2.0 - .22, 0, 0))
	_botavara = Node3D.new()
	_botavara.position = Vector3(0, 0, 1.35)
	add_child(_botavara)
	Modelar.pieza(_botavara, Modelar.tubo(.05, .04, 4.1, 8), madera, Vector3(0, 1.62, -2.05), Vector3(PI / 2.0, 0, 0))
	_vela = ShaderMaterial.new()
	_vela.shader = preload("res://sombreadores/vela.gdshader")
	_foque = _vela.duplicate()
	_foque.set_shader_parameter("franja", Color(.90, .83, .70))
	Modelar.pieza(_botavara, Modelar.vela(Vector3(0, 1.72, -.08), Vector3(0, 7.5, -.10), Vector3(0, 1.80, -3.95)), _vela)
	Modelar.pieza(self, Modelar.vela(Vector3(0, 1.45, 4.95), Vector3(0, 6.7, 1.45), Vector3(0, 1.75, 1.75)), _foque)
	# Jarcia: cables del mástil a la borda
	for lado: float in [-1.0, 1.0]:
		_cable(Vector3(0, 7.4, 1.35), Vector3(lado * 1.12, .62, .6))
	_cable(Vector3(0, 7.7, 1.35), Vector3(0, .75, -3.5))
	_cable(Vector3(0, 7.7, 1.35), Vector3(0, 1.42, 5.1))
	# Timonel con impermeable
	var amarillo := Modelar.material(Color(.92, .66, .12), .55)
	Modelar.pieza(self, Modelar.tubo(.30, .17, .95, 10), amarillo, Vector3(0, .88, -2.0))
	Modelar.pieza(self, Modelar.bola(.19, 12), Modelar.material(Color(.62, .42, .30), .7), Vector3(0, 1.50, -1.97))
	Modelar.pieza(self, Modelar.tubo(.33, .10, .26, 12), amarillo, Vector3(0, 1.64, -2.0))
	for lado: float in [-1.0, 1.0]:
		Modelar.pieza(self, Modelar.tubo(.075, .06, .62, 7), amarillo, Vector3(lado * .25, 1.12, -1.78), Vector3(1.15, lado * -.35, 0))
	var rueda := TorusMesh.new()
	rueda.inner_radius = .24
	rueda.outer_radius = .30
	Modelar.pieza(self, rueda, madera, Vector3(0, 1.0, -1.45), Vector3(PI / 2.0, 0, 0))
	Modelar.pieza(self, Modelar.tubo(.07, .07, .7, 8), bronce, Vector3(0, .65, -1.38))
	# Farol de popa
	Modelar.pieza(self, Modelar.tubo(.03, .03, 1.1, 6), bronce, Vector3(.0, 1.1, -3.35))
	Modelar.pieza(self, Modelar.bola(.13, 10), Modelar.material(Color(1, .8, .5), .3, Color(1, .62, .26), 7.0), Vector3(0, 1.72, -3.35))
	_farol = OmniLight3D.new()
	_farol.position = Vector3(0, 1.95, -3.1)
	_farol.light_color = Color(1, .64, .32)
	_farol.omni_range = 11.0
	add_child(_farol)
	_rocio = _gotas()
	add_child(_rocio)


func _cable(a: Vector3, b: Vector3) -> void:
	var n := Modelar.pieza(self, Modelar.tubo(.013, .013, a.distance_to(b), 4), Modelar.material(Color(.16, .14, .12), .9), (a + b) / 2.0)
	n.basis = Basis(Quaternion(Vector3.UP, (a - b).normalized()))


# Rocío de proa: un abanico corto cada vez que la proa cae al agua.
func _gotas() -> GPUParticles3D:
	var g := GPUParticles3D.new()
	g.position = Vector3(0, .3, 3.0)
	g.amount = 110
	g.lifetime = 1.15
	g.one_shot = true
	g.explosiveness = .82
	g.emitting = false
	g.local_coords = false
	g.visibility_aabb = AABB(Vector3(-14, -6, -16), Vector3(28, 16, 32))
	var p := ParticleProcessMaterial.new()
	p.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	p.emission_box_extents = Vector3(.7, .1, .7)
	p.direction = Vector3(0, 1, .35)
	p.spread = 48.0
	p.initial_velocity_min = 2.5
	p.initial_velocity_max = 7.0
	p.gravity = Vector3(1.2, -9.8, 1.6)
	p.scale_min = .5
	p.scale_max = 1.6
	g.process_material = p
	var hoja := QuadMesh.new()
	hoja.size = Vector2(.34, .34)
	var m := StandardMaterial3D.new()
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	m.albedo_color = Color(.92, .96, 1, .42)
	m.roughness = 1.0
	var mancha := GradientTexture2D.new()
	mancha.fill = GradientTexture2D.FILL_RADIAL
	mancha.fill_from = Vector2(.5, .5)
	mancha.fill_to = Vector2(.5, 0)
	mancha.width = 64
	mancha.height = 64
	var deg := Gradient.new()
	deg.set_color(0, Color(1, 1, 1, 1))
	deg.set_color(1, Color(1, 1, 1, 0))
	mancha.gradient = deg
	m.albedo_texture = mancha
	hoja.material = m
	g.draw_pass_1 = hoja
	return g
