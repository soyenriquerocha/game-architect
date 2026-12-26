# Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
# SPDX-License-Identifier: MIT
#
# estado.gd: se carga solo como «Estado» (autoload en project.godot). Guarda lo que define una partida, sin dibujo.
# Con la misma semilla y las mismas órdenes, resumen() sale igual: por eso el azar de las reglas sale de aquí.
extends Node

const PARA_GANAR := 3

var semilla := 7
var azar: Mate.Azar
var pantalla := "titulo"  # titulo | jugando | pausa | fin
var resultado := ""  # "" | gana | pierde
var pasos := 0
var segundos := 0.0
var casco := 100.0
var boyas: Array[bool] = [false, false, false]
var menos_destellos := false
var argumentos := {}


func _ready() -> void:
	# Lo que viene después de «--» en la terminal: --prueba, --fotos=<carpeta>, --semilla=9, --menos-destellos
	for a in OS.get_cmdline_user_args():
		var par := a.trim_prefix("--").split("=", true, 1)
		argumentos[par[0]] = par[1] if par.size() > 1 else "si"
	if argumentos.has("semilla"):
		semilla = int(argumentos["semilla"])
	menos_destellos = argumentos.has("menos-destellos")
	reiniciar(semilla)


func reiniciar(nueva: int) -> void:
	semilla = nueva
	azar = Mate.Azar.new(nueva)
	resultado = ""
	pasos = 0
	segundos = 0.0
	casco = 100.0
	boyas = [false, false, false]


func prendidas() -> int:
	return boyas.count(true)


func resumen(barco: Vector3, clima: String) -> Dictionary:
	return {
		"semilla": semilla, "pasos": pasos, "segundos": snappedf(segundos, .01), "pantalla": pantalla,
		"resultado": resultado, "casco": snappedf(casco, .01), "boyas": prendidas(), "clima": clima,
		"barco": [snappedf(barco.x, .001), snappedf(barco.y, .001), snappedf(barco.z, .001)],
	}
