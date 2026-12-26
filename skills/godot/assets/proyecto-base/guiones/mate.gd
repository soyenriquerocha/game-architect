# Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
# SPDX-License-Identifier: MIT
#
# mate.gd: las mismas cuentas cortas que juego/motor/mate.js, número por número. Como el ruido y el azar dan los
# mismos valores que en la versión web, un terreno o una colocación con semilla se puede traer sin que cambie.
class_name Mate
extends RefCounted

# Las cuentas de JavaScript son de 32 bits y las de Godot de 64: esta máscara deja solo los 32 de abajo.
const M32 := 0xFFFFFFFF


static func suave(a: float, b: float, x: float) -> float:
	var t := clampf((x - a) / (b - a), 0.0, 1.0)
	return t * t * (3.0 - 2.0 * t)


## Acerca «a» hacia «b» a un ritmo que no depende de los cuadros por segundo.
static func acercar(a: float, b: float, ritmo: float, dt: float) -> float:
	return lerpf(a, b, 1.0 - exp(-ritmo * dt))


static func revolver(x: int, y: int) -> float:
	var h := ((x & M32) * 374761393 + (y & M32) * 668265263) & M32
	h = ((h ^ (h >> 13)) * 1274126177) & M32
	return float(h ^ (h >> 16)) / 4294967296.0


## Ruido de valores, de 0 a 1.
static func ruido(x: float, y: float) -> float:
	var i := floori(x)
	var j := floori(y)
	var f := x - i
	var g := y - j
	var u := f * f * (3.0 - 2.0 * f)
	var v := g * g * (3.0 - 2.0 * g)
	return lerpf(lerpf(revolver(i, j), revolver(i + 1, j), u), lerpf(revolver(i, j + 1), revolver(i + 1, j + 1), u), v)


## Varias capas de ruido, cada una más chica y más débil.
static func capas(x: float, y: float, n: int = 4) -> float:
	var s := 0.0
	var a := 0.5
	for _i in n:
		s += a * ruido(x, y)
		var t := x * 1.6 - y * 1.2
		y = x * 1.2 + y * 1.6
		x = t
		a *= 0.5
	return s


## Azar con semilla: con la misma semilla sale siempre la misma lista de números.
class Azar extends RefCounted:
	var semilla: int

	func _init(s: int) -> void:
		semilla = s & M32

	func sig() -> float:
		semilla = (semilla + 0x6D2B79F5) & M32
		var t := ((semilla ^ (semilla >> 15)) * (1 | semilla)) & M32
		t = ((t + (((t ^ (t >> 7)) * (61 | t)) & M32)) & M32) ^ t
		return float(t ^ (t >> 14)) / 4294967296.0

	func entre(a: float, b: float) -> float:
		return lerpf(a, b, sig())


## Resorte que llega sin rebotar. w: qué tan rápido (2 perezoso, 12 firme).
class Resorte extends RefCounted:
	var x: float
	var v := 0.0
	var w: float

	func _init(inicio: float = 0.0, rapidez: float = 6.0) -> void:
		x = inicio
		w = rapidez

	func hacia(meta: float, dt: float) -> float:
		var d := x - meta
		var k := exp(-w * dt)
		var c := v + w * d
		x = meta + (d + c * dt) * k
		v = (v - w * c * dt) * k
		return x

	func poner(valor: float) -> void:
		x = valor
		v = 0.0
