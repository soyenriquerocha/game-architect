# Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
# SPDX-License-Identifier: MIT
#
# clima.gd: calma, viento y tormenta. Un solo juego de números mueve cielo, luz, niebla, mar, lluvia y sonido a la vez.
class_name Clima
extends Node3D

signal trueno(retraso: float, cercania: float)

# Separación mínima entre destellos, en segundos. Las guías de accesibilidad marcan un tope de tres por segundo; aquí
# va muy por debajo, y cada destello es uno solo que se apaga, sin parpadeo.
const ENTRE_RAYOS := 4.0

const CLIMAS := {
	"calma": {
		"sol_dir": Vector3(-.62, .20, .52), "sol_color": Color(1.0, .66, .40), "sol": 2.1,
		"cenit": Color(.028, .095, .27), "horizonte": Color(.50, .31, .235), "halo": Color(.62, .24, .07), "suelo": Color(.06, .13, .16),
		"nubes": .36, "niebla": .0011, "niebla_color": Color(.70, .55, .49), "exposicion": .95, "ambiente": 1.0,
		"viento": .28, "lluvia": 0.0, "olas": .55, "rayos": 0.0, "noche": .12,
	},
	"viento": {
		"sol_dir": Vector3(-.62, .20, .52), "sol_color": Color(.95, .70, .52), "sol": 1.3,
		"cenit": Color(.050, .085, .14), "horizonte": Color(.27, .25, .25), "halo": Color(.42, .20, .08), "suelo": Color(.05, .09, .11),
		"nubes": .68, "niebla": .0018, "niebla_color": Color(.50, .49, .49), "exposicion": 1.0, "ambiente": 1.0,
		"viento": .62, "lluvia": 0.0, "olas": 1.05, "rayos": 0.0, "noche": .4,
	},
	"tormenta": {
		"sol_dir": Vector3(-.62, .20, .52), "sol_color": Color(.62, .74, .88), "sol": .34,
		"cenit": Color(.009, .016, .026), "horizonte": Color(.050, .080, .092), "halo": Color(.16, .085, .03), "suelo": Color(.008, .016, .020),
		"nubes": 1.0, "niebla": .0032, "niebla_color": Color(.19, .25, .275), "exposicion": 1.25, "ambiente": 1.15,
		"viento": 1.0, "lluvia": 1.0, "olas": 2.1, "rayos": 1.0, "noche": 1.0,
	},
}

@export var ambiente: WorldEnvironment
@export var sol: DirectionalLight3D

var hoy: Dictionary = {}
var nombre := "calma"
var destello := 0.0
var capa_lluvia := true
var _de: Dictionary = {}
var _a: Dictionary = {}
var _k := 1.0
var _dura := 1.0
var _espera := 3.0
var _mojado := 0.0
var _cae := 0.0
var _deriva := Vector2.ZERO
var _reloj := 0.0
var _rayo_dir := Vector3(0, .1, 1)
var _cielo: ShaderMaterial
var _lluvia: MultiMeshInstance3D
var _lluvia_mat: ShaderMaterial
var _rayo: MeshInstance3D
var _rayo_mat: StandardMaterial3D
var _luz_rayo: DirectionalLight3D
var _suma_luz := 0.0


func _ready() -> void:
	_cielo = ambiente.environment.sky.sky_material as ShaderMaterial
	_armar_lluvia()
	_armar_rayo()
	_calidad()
	reiniciar("calma")


# Lo caro solo se pide donde existe: en la web Godot usa Compatibility y ahí estos efectos no hacen nada.
func _calidad() -> void:
	var e := ambiente.environment
	if RenderingServer.get_current_rendering_method() == "forward_plus":
		e.ssil_enabled = true
		e.volumetric_fog_enabled = true
		e.volumetric_fog_density = .0
		e.volumetric_fog_length = 160.0
		e.volumetric_fog_sky_affect = 0.0
		e.volumetric_fog_ambient_inject = .4
	else:
		_luz_rayo.shadow_enabled = false
		_suma_luz = .9  # sin luz rebotada ni niebla con volumen, la tormenta queda más negra: se compensa
	_cielo.set_shader_parameter("salida_srgb", RenderingServer.get_current_rendering_method() == "gl_compatibility")


func reiniciar(cual: String) -> void:
	nombre = cual
	_de = CLIMAS[cual]
	_a = _de
	_k = 1.0
	hoy = _de.duplicate()
	_espera = 3.0
	destello = 0.0
	_mojado = hoy["lluvia"]
	Mar.fuerza = hoy["olas"]


## Cambia de clima sin cortar: ir("tormenta", 20) tarda 20 segundos.
func ir(cual: String, segundos := 15.0) -> void:
	if cual == nombre:
		return
	nombre = cual
	_de = hoy.duplicate()
	_a = CLIMAS[cual]
	_k = 0.0
	_dura = maxf(segundos, .01)


func paso(h: float, azar: Mate.Azar, centro: Vector3) -> void:
	if _k < 1.0:
		_k = minf(1.0, _k + h / _dura)
		var s := _k * _k * (3.0 - 2.0 * _k)
		for q: String in _a:
			hoy[q] = lerp(_de[q], _a[q], s)
		Mar.fuerza = hoy["olas"]
	destello = maxf(0.0, destello - h * 2.1)
	_espera -= h * float(hoy["rayos"])
	if hoy["rayos"] > .3 and _espera <= 0.0:
		_espera = ENTRE_RAYOS + azar.sig() * 6.0
		_caer(azar, centro)


## Racha de viento lateral, en metros por segundo. Es parte de las reglas: sale del tiempo del juego, no del reloj.
func racha(t: float, semilla: int) -> Vector2:
	var v: float = hoy["viento"]
	return Mar.VIENTO * v * v * 1.3 * (.4 + Mate.ruido(t * .45, semilla * 3.7))


func cuadro(dt: float, camara: Vector3) -> void:
	_reloj += dt * (.4 + float(hoy["viento"]) * 2.4)
	var e := ambiente.environment
	var pico := destello * destello * (.10 if Estado.menos_destellos else 1.0)
	var dir: Vector3 = (hoy["sol_dir"] as Vector3).normalized()
	sol.look_at_from_position(dir * 100.0, Vector3.ZERO)
	sol.light_color = hoy["sol_color"]
	sol.light_energy = hoy["sol"]
	for q: String in ["cenit", "horizonte", "halo", "suelo", "sol_color"]:
		var c: Color = hoy[q]
		_cielo.set_shader_parameter(q, Vector3(c.r, c.g, c.b))
	_cielo.set_shader_parameter("sol_dir", dir)
	_cielo.set_shader_parameter("nubes", hoy["nubes"])
	_cielo.set_shader_parameter("reloj", _reloj)
	_cielo.set_shader_parameter("destello", pico)
	_cielo.set_shader_parameter("destello_dir", _rayo_dir)
	e.fog_density = hoy["niebla"]
	e.fog_light_color = (hoy["niebla_color"] as Color).lerp(Color(.34, .42, .60), pico * .45)
	e.tonemap_exposure = hoy["exposicion"]
	e.ambient_light_energy = float(hoy["ambiente"]) * (1.0 + _suma_luz * float(hoy["noche"]))
	if e.volumetric_fog_enabled:
		e.volumetric_fog_density = float(hoy["lluvia"]) * .006
	_luz_rayo.light_energy = pico * 1.5
	_luz_rayo.visible = pico > .01
	_rayo.visible = destello > .45
	_rayo_mat.albedo_color.a = .25 if Estado.menos_destellos else 1.0

	var q: float = hoy["lluvia"] if capa_lluvia else 0.0
	_mojado = Mate.acercar(_mojado, q, .35, dt)
	_lluvia.visible = q > .01
	_lluvia.global_position = camara
	_cae += dt * 21.0
	_deriva += Vector2(hoy["viento"] * 7.0, hoy["viento"] * 9.0) * dt
	_lluvia_mat.set_shader_parameter("cuanta", q)
	_lluvia_mat.set_shader_parameter("cae", _cae)
	_lluvia_mat.set_shader_parameter("deriva", _deriva)
	_lluvia_mat.set_shader_parameter("aire", Vector2(hoy["viento"] * 5.0, hoy["viento"] * 6.5))
	var hz: Color = hoy["horizonte"]
	_lluvia_mat.set_shader_parameter("color", Vector3(hz.r, hz.g, hz.b) * 3.4 + Vector3(.5, .6, .8) * pico)


func mojado() -> float:
	return _mojado


func _armar_lluvia() -> void:
	const GOTAS := 6000
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for p: Vector2 in [Vector2(-1, 0), Vector2(1, 0), Vector2(1, 1), Vector2(-1, 1)]:
		st.set_uv(p)
		st.add_vertex(Vector3(p.x, p.y, 0))
	for i: int in [0, 1, 2, 0, 2, 3]:
		st.add_index(i)
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_custom_data = true
	mm.mesh = st.commit()
	mm.instance_count = GOTAS
	mm.custom_aabb = AABB(Vector3(-40, -30, -40), Vector3(80, 60, 80))
	var r := Mate.Azar.new(11)
	for i in GOTAS:
		mm.set_instance_transform(i, Transform3D.IDENTITY)
		mm.set_instance_custom_data(i, Color(r.sig(), r.sig(), r.sig(), r.sig()))
	_lluvia_mat = ShaderMaterial.new()
	_lluvia_mat.shader = preload("res://sombreadores/lluvia.gdshader")
	_lluvia = MultiMeshInstance3D.new()
	_lluvia.multimesh = mm
	_lluvia.material_override = _lluvia_mat
	_lluvia.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(_lluvia)


func _armar_rayo() -> void:
	_rayo = MeshInstance3D.new()
	_rayo.mesh = ArrayMesh.new()
	_rayo_mat = StandardMaterial3D.new()
	_rayo_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_rayo_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_rayo_mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	_rayo_mat.disable_fog = true
	_rayo_mat.albedo_color = Color(2.0, 2.3, 2.9)
	_rayo.material_override = _rayo_mat
	_rayo.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_rayo.visible = false
	add_child(_rayo)
	_luz_rayo = DirectionalLight3D.new()
	_luz_rayo.light_color = Color(.72, .82, 1)
	_luz_rayo.light_energy = 0.0
	_luz_rayo.shadow_enabled = true
	_luz_rayo.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	_luz_rayo.directional_shadow_max_distance = 120.0
	_luz_rayo.sky_mode = DirectionalLight3D.SKY_MODE_LIGHT_ONLY
	_luz_rayo.visible = false
	add_child(_luz_rayo)


## Un rayo lejos, con dos o tres ramas. «rumbo» fijo sirve para las fotos.
func _caer(azar: Mate.Azar, centro: Vector3, rumbo := INF) -> void:
	var an := azar.sig() * TAU
	if is_finite(rumbo):
		an = rumbo
	var d := azar.entre(420.0, 1300.0)
	var pie := Vector3(centro.x + sin(an) * d, 0, centro.z + cos(an) * d)
	var ancho := Vector3(cos(an), 0, -sin(an))
	var alto := d * .62
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var tronco := _rama(st, azar, pie + Vector3.UP * alto + ancho * azar.entre(-.12, .12) * d, pie, d * .0016, ancho, 26)
	for _i in 3:
		var de: Vector3 = tronco[3 + int(azar.sig() * 14.0)]
		var lado := -1.0 if azar.sig() < .5 else 1.0
		_rama(st, azar, de, de + ancho * lado * d * azar.entre(.08, .20) - Vector3.UP * de.y * azar.entre(.35, .7), d * .0007, ancho, 12)
	_rayo.mesh = st.commit()
	_rayo_dir = Vector3(sin(an), .22, cos(an))
	_luz_rayo.look_at_from_position(Vector3(sin(an), .55, cos(an)) * 50.0, Vector3.ZERO)
	destello = 1.0
	trueno.emit(d / 340.0, 1.0 - (d - 420.0) / 880.0)


func _rama(st: SurfaceTool, azar: Mate.Azar, a: Vector3, b: Vector3, grueso: float, ancho: Vector3, n: int) -> PackedVector3Array:
	var puntos := PackedVector3Array()
	var largo := a.distance_to(b)
	var corre := 0.0
	for i in n + 1:
		var k := float(i) / n
		corre += (azar.sig() - .5) * largo * .075
		puntos.append(a.lerp(b, k) + ancho * corre * sin(k * PI))
	for i in n:
		var g0 := ancho * grueso * lerpf(1.0, .35, float(i) / n)
		var g1 := ancho * grueso * lerpf(1.0, .35, float(i + 1) / n)
		for v: Vector3 in [puntos[i] - g0, puntos[i] + g0, puntos[i + 1] - g1, puntos[i] + g0, puntos[i + 1] + g1, puntos[i + 1] - g1]:
			st.add_vertex(v)
	return puntos


## Para fotos y pruebas: un rayo ahora mismo, hacia donde mira la cámara.
func rayo_ya(centro: Vector3, rumbo: float) -> void:
	_caer(Mate.Azar.new(5), centro, rumbo)
