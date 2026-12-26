# Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
# SPDX-License-Identifier: MIT
#
# sonido.gd: todo el sonido se calcula una vez al abrir y queda como muestra (AudioStreamWAV). Así también suena en la
# web, donde Godot no admite por defecto sonido generado en vivo.
class_name Sonido
extends Node

const RITMO := 22050

var _mar: AudioStreamPlayer
var _viento: AudioStreamPlayer
var _lluvia: AudioStreamPlayer
var _trueno: AudioStreamPlayer
var _campana: AudioStreamPlayer
var _golpe: AudioStreamPlayer
var _pendientes: Array[Vector2] = []  # x: segundos que faltan, y: cercanía
var _r := Mate.Azar.new(99)


func _ready() -> void:
	_mar = _voz(_ruido_en_bucle(3.0, .035, .5), true)
	_viento = _voz(_ruido_en_bucle(4.0, .10, .8), true)
	_lluvia = _voz(_ruido_en_bucle(2.0, .75, .0), true)
	_trueno = _voz(_hacer_trueno(), false)
	_campana = _voz(_hacer_campana(), false)
	_golpe = _voz(_hacer_golpe(), false)


func cuadro(dt: float, clima: Dictionary, jugando: bool) -> void:
	var baja := 1.0 if jugando else .45
	_volumen(_mar, (.20 + .16 * float(clima["olas"])) * baja)
	_volumen(_viento, .32 * pow(clima["viento"], 1.5) * baja)
	_volumen(_lluvia, .16 * float(clima["lluvia"]) * baja)
	for i in range(_pendientes.size() - 1, -1, -1):
		_pendientes[i].x -= dt
		if _pendientes[i].x <= 0.0:
			_trueno.pitch_scale = lerpf(.72, 1.05, _pendientes[i].y)
			_trueno.volume_db = linear_to_db(lerpf(.25, .75, _pendientes[i].y))
			_trueno.play()
			_pendientes.remove_at(i)


## El trueno llega después que la luz, según la distancia.
func trueno(retraso: float, cercania: float) -> void:
	_pendientes.append(Vector2(retraso, cercania))


func campana() -> void:
	_campana.volume_db = linear_to_db(.5)
	_campana.play()


func golpe(fuerza: float) -> void:
	_golpe.volume_db = linear_to_db(.3 + .5 * fuerza)
	_golpe.play()


## Calla todo. Se llama antes de cerrar para que Godot suelte las muestras.
func callar() -> void:
	for v in get_children():
		(v as AudioStreamPlayer).stop()


# El sonido corre aparte del juego: al cerrar hay que darle un instante para soltar las muestras, o Godot avisa.
func _exit_tree() -> void:
	callar()
	OS.delay_msec(120)


func _volumen(v: AudioStreamPlayer, x: float) -> void:
	v.volume_db = linear_to_db(maxf(x, .0001))


func _voz(muestra: AudioStreamWAV, ya: bool) -> AudioStreamPlayer:
	var v := AudioStreamPlayer.new()
	v.stream = muestra
	v.volume_db = -80.0
	add_child(v)
	if ya:
		v.play()
	return v


func _muestra(datos: PackedFloat32Array, bucle: bool) -> AudioStreamWAV:
	var b := PackedByteArray()
	b.resize(datos.size() * 2)
	for i in datos.size():
		b.encode_s16(i * 2, int(clampf(datos[i], -1.0, 1.0) * 32000.0))
	var w := AudioStreamWAV.new()
	w.format = AudioStreamWAV.FORMAT_16_BITS
	w.mix_rate = RITMO
	w.data = b
	if bucle:
		w.loop_mode = AudioStreamWAV.LOOP_FORWARD
		w.loop_end = datos.size()
	return w


# Ruido filtrado. «abre»: 0 grave, 1 agudo. «mece»: cuánto sube y baja. El final se funde con el comienzo.
func _ruido_en_bucle(dura: float, abre: float, mece: float) -> AudioStreamWAV:
	var n := int(dura * RITMO)
	var cola := int(.4 * RITMO)
	var a := PackedFloat32Array()
	a.resize(n + cola)
	var y := 0.0
	var y2 := 0.0
	for i in n + cola:
		y += (_r.sig() * 2.0 - 1.0 - y) * abre
		y2 += (y - y2) * minf(1.0, abre * 2.5)
		a[i] = y2 * (1.0 - mece * .5 + mece * .5 * sin(float(i) / n * TAU)) * (.9 / sqrt(abre))
	for i in cola:
		var k := float(i) / cola
		a[i] = a[i] * sqrt(k) + a[n + i] * sqrt(1.0 - k)
	a.resize(n)
	return _muestra(a, true)


func _hacer_trueno() -> AudioStreamWAV:
	var n := int(4.5 * RITMO)
	var a := PackedFloat32Array()
	a.resize(n)
	var y := 0.0
	var y2 := 0.0
	for i in n:
		var t := float(i) / RITMO
		var abre := .035 + .30 * exp(-t * 7.0)
		y += (_r.sig() * 2.0 - 1.0 - y) * abre
		y2 += (y - y2) * .22
		var retumba := .55 + .45 * sin(t * 9.0 + sin(t * 4.1) * 2.0)
		a[i] = y2 * 5.0 * minf(1.0, t * 40.0) * exp(-t * .95) * retumba
	return _muestra(a, false)


func _hacer_campana() -> AudioStreamWAV:
	var n := int(3.0 * RITMO)
	var a := PackedFloat32Array()
	a.resize(n)
	for i in n:
		var t := float(i) / RITMO
		var s := 0.0
		for p: Vector3 in [Vector3(392, .40, 1.1), Vector3(587.3, .24, 1.6), Vector3(941, .14, 2.6), Vector3(1489, .08, 4.0)]:
			s += sin(TAU * p.x * t) * p.y * exp(-t * p.z)
		a[i] = s * minf(1.0, t * 300.0) * .8
	return _muestra(a, false)


func _hacer_golpe() -> AudioStreamWAV:
	var n := int(.6 * RITMO)
	var a := PackedFloat32Array()
	a.resize(n)
	var y := 0.0
	for i in n:
		var t := float(i) / RITMO
		y += (_r.sig() * 2.0 - 1.0 - y) * .18
		a[i] = (sin(TAU * (70.0 - 40.0 * t) * t) * .8 + y * 1.4) * exp(-t * 9.0)
	return _muestra(a, false)
