# Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
# SPDX-License-Identifier: MIT
#
# juego.gd: une todo. Las reglas y el movimiento van solo en _physics_process (120 pasos por segundo) y en este orden:
# mar, clima, barco, reglas. El dibujo va en _process y no cambia ninguna regla.
extends Node3D

const SALIDA := Vector2(62, -262)
const CERCA_BOYA := 12.0
const CERCA_MUELLE := 13.0
const RUMBO_INICIAL := -.18

@onready var mar: Mar = %Mar
@onready var terreno: Terreno = %Terreno
@onready var paisaje: Paisaje = %Paisaje
@onready var barco: Barco = %Barco
@onready var clima: Clima = %Clima
@onready var camara: Camara = %Camara
@onready var sonido: Sonido = %Sonido
@onready var pantallas: Pantallas = %Pantallas

## Si la prueba maneja, devuelve aquí el timón y la vela; si está vacía, manda la persona.
var piloto := Callable()


func _ready() -> void:
	mar.poner_fondo(terreno.mapa(), Terreno.ANCHO + Terreno.ANCHO / Terreno.CELDAS)
	clima.trueno.connect(sonido.trueno)
	barco.golpe.connect(_golpe)
	pantallas.pide.connect(_pide)
	reiniciar(Estado.semilla)
	_ir_a("titulo")
	if Estado.argumentos.has("prueba") or Estado.argumentos.has("fotos"):
		var p: Node = load("res://pruebas/puente.gd").new()
		p.set("juego", self)
		add_child(p)


func reiniciar(semilla: int) -> void:
	Estado.reiniciar(semilla)
	clima.reiniciar("calma")
	mar.reiniciar()
	barco.poner(SALIDA, RUMBO_INICIAL, 0.0)
	camara.poner(barco.global_position, barco.rumbo)


func empezar() -> void:
	reiniciar(Estado.semilla)
	_ir_a("jugando")
	pantallas.avisar("Busca la primera boya, a la izquierda de la isla")


func _ir_a(cual: String) -> void:
	Estado.pantalla = cual
	camara.fija = {"de": Vector3(24, 5.5, -236), "a": Vector3(20, 17, 0), "fov": 50.0} if cual == "titulo" else {}
	pantallas.mostrar(cual)


func _pide(que: String) -> void:
	match que:
		"jugar", "reiniciar":
			empezar()
		"seguir":
			_ir_a("jugando")
		"titulo":
			reiniciar(Estado.semilla)
			_ir_a("titulo")


func _unhandled_input(e: InputEvent) -> void:
	if e.is_action_pressed("pausa"):
		if Estado.pantalla == "jugando":
			_ir_a("pausa")
		elif Estado.pantalla == "pausa":
			_ir_a("jugando")


# Si la ventana pierde el foco, el juego se detiene. Las pruebas no dependen de eso.
func _notification(que: int) -> void:
	if que == NOTIFICATION_APPLICATION_FOCUS_OUT and is_node_ready() and Estado.pantalla == "jugando" and not piloto.is_valid():
		_ir_a("pausa")


func _physics_process(h: float) -> void:
	if Estado.pantalla == "pausa":
		return
	var jugando := Estado.pantalla == "jugando"
	mar.paso(h, barco.popa(), absf(barco.marcha))
	clima.paso(h, Estado.azar, barco.global_position)
	var orden := Vector2.ZERO
	if jugando:
		orden = piloto.call() if piloto.is_valid() else Vector2(Input.get_axis("babor", "estribor"), Input.get_axis("frenar", "avanzar"))
	barco.paso(h, orden, mar.t, clima.racha(mar.t, Estado.semilla) if jugando else Vector2.ZERO)
	if jugando:
		_reglas(h)


func _reglas(h: float) -> void:
	Estado.pasos += 1
	Estado.segundos += h
	var aqui := Vector2(barco.global_position.x, barco.global_position.z)
	for i in Paisaje.BOYAS.size():
		if not Estado.boyas[i] and aqui.distance_to(Paisaje.BOYAS[i]) < CERCA_BOYA:
			Estado.boyas[i] = true
			sonido.campana()
			var van := Estado.prendidas()
			if van == 1:
				clima.ir("viento", 14.0)
				pantallas.avisar("Primera boya encendida. El viento está cambiando")
			elif van == 2:
				clima.ir("tormenta", 16.0)
				pantallas.avisar("Segunda boya encendida. Ya viene la tormenta")
			else:
				pantallas.avisar("Tres de tres. Vuelve al muelle, junto al faro", 6.0)
	if Estado.prendidas() == Estado.PARA_GANAR and aqui.distance_to(Paisaje.MUELLE) < CERCA_MUELLE:
		_terminar("gana")
	elif Estado.casco <= 0.0:
		_terminar("pierde")


func _golpe(fuerza: float) -> void:
	if Estado.pantalla != "jugando":
		return
	Estado.casco = maxf(0.0, Estado.casco - 8.0 - 26.0 * fuerza)
	sonido.golpe(fuerza)
	pantallas.avisar("El casco se golpeó", 2.0)


func _terminar(como: String) -> void:
	Estado.resultado = como
	_ir_a("fin")
	pantallas.fin(como == "gana")


func _process(dt: float) -> void:
	# La física va por pasos: el dibujo muestra el punto intermedio que toca a este cuadro.
	var atraso := (1.0 - Engine.get_physics_interpolation_fraction()) / Engine.physics_ticks_per_second
	if Estado.pantalla == "pausa":
		dt = 0.0
	var t := mar.t - atraso
	var viento: float = clima.hoy["viento"]
	var donde := barco.get_global_transform_interpolated().origin
	camara.cuadro(dt, donde, barco.rumbo, barco.marcha, t, viento)
	clima.cuadro(dt, camara.global_position)
	mar.cuadro(camara.global_position, atraso, clima.hoy["lluvia"])
	barco.cuadro(dt, viento, clima.hoy["noche"])
	paisaje.cuadro(t, viento, clima.hoy["noche"], Estado.boyas)
	(terreno.material_override as ShaderMaterial).set_shader_parameter("mojado", clima.mojado())
	sonido.cuadro(dt, clima.hoy, Estado.pantalla == "jugando")
	pantallas.cuadro(dt)


func resumen() -> Dictionary:
	return Estado.resumen(barco.global_position, clima.nombre)
