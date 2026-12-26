# Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
# SPDX-License-Identifier: MIT
#
# camara.gd: sigue al barco por detrás con retraso suave, nunca se mete al agua y se mece más con mal tiempo.
class_name Camara
extends Camera3D

const DETRAS := 13.5
const ARRIBA := 4.6
const DELANTE := 9.0  # mira un poco más allá del barco

## Con valor, la cámara se queda en ese encuadre: { "de": Vector3, "a": Vector3 }. Lo usan el título y las fotos.
var fija := {}
var _rumbo := 0.0
var _pos := Vector3.ZERO
var _tiempo := 0.0


func poner(barco: Vector3, rumbo: float) -> void:
	_rumbo = rumbo
	_pos = barco - Vector3(sin(rumbo), 0, cos(rumbo)) * DETRAS + Vector3.UP * ARRIBA


func cuadro(dt: float, barco: Vector3, rumbo: float, marcha: float, t: float, viento: float) -> void:
	_tiempo += dt
	if not fija.is_empty():
		var de: Vector3 = fija["de"]
		de.y = maxf(de.y, Mar.altura(de.x, de.z, t) + 1.4)
		look_at_from_position(de, fija["a"])
		fov = fija.get("fov", 55.0)
		return
	_rumbo = lerp_angle(_rumbo, rumbo, 1.0 - exp(-1.9 * dt))
	var frente := Vector3(sin(_rumbo), 0, cos(_rumbo))
	var meta := barco - frente * (DETRAS + marcha * .16) + Vector3.UP * ARRIBA
	_pos = _pos.lerp(meta, 1.0 - exp(-4.5 * dt))
	_pos.y = maxf(_pos.y, Mar.altura(_pos.x, _pos.z, t) + 1.7)
	look_at_from_position(_pos, barco + Vector3(sin(rumbo), 0, cos(rumbo)) * DELANTE * .4 + frente * DELANTE * .6 + Vector3.UP * 2.6)
	rotate_object_local(Vector3.BACK, sin(_tiempo * .9) * .018 * viento)
	fov = Mate.acercar(fov, 56.0 + clampf(marcha, 0.0, 11.0) * .7, 2.0, dt)
