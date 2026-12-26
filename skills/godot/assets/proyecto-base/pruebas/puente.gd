# Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
# SPDX-License-Identifier: MIT
#
# puente.gd: juega solo y lo cuenta. Entra con argumentos después de «--»:
#   --prueba            gana una partida, pierde otra, compara semillas y reinicia diez veces. Sale 0 si todo pasa.
#   --fotos=<carpeta>   guarda una foto por momento (necesita ventana: sin ella no hay nada que fotografiar).
# Imprime una sola línea que empieza con PRUEBA o FOTOS y sigue con JSON, para que otro programa la lea.
extends Node

# Por dónde pasa el piloto para rodear la isla sin tocarla. Los que valen boya coinciden con Paisaje.BOYAS.
const RUTA := [Vector2(150, -120), Vector2(196, 0), Vector2(176, 96), Vector2(60, 205), Vector2(-70, 200), Vector2(-150, 128),
	Vector2(-205, 10), Vector2(-185, -130), Vector2(-60, -215), Vector2(24, -165), Vector2(30, -100)]
const TOPE := 240.0  # segundos de juego por partida

var juego: Node3D
var _meta := 0
var _fallas: Array[String] = []


func _ready() -> void:
	_correr.call_deferred()


func _correr() -> void:
	await get_tree().process_frame
	if Estado.argumentos.has("fotos"):
		await _fotos(Estado.argumentos["fotos"])
	else:
		await _prueba()


func _hacia(p: Vector2, vela := 1.0) -> Vector2:
	var b: Barco = juego.barco
	var d := p - Vector2(b.global_position.x, b.global_position.z)
	var falta := wrapf(atan2(d.x, d.y) - b.rumbo, -PI, PI)
	return Vector2(clampf(-falta * 2.4, -1.0, 1.0), vela * (1.0 if absf(falta) < .9 else .45))


func _navegar() -> Vector2:
	var b: Barco = juego.barco
	if Vector2(b.global_position.x, b.global_position.z).distance_to(RUTA[_meta]) < 11.0 and _meta < RUTA.size() - 1:
		_meta += 1
	return _hacia(RUTA[_meta], .55 if _meta == RUTA.size() - 1 else 1.0)


func _chocar() -> Vector2:
	return _hacia(Vector2(0, 0))


func _arrancar(semilla: int, quien: Callable) -> void:
	Estado.semilla = semilla
	_meta = 0
	juego.piloto = quien
	juego.empezar()


func _hasta_el_fin(tope := TOPE) -> Dictionary:
	while Estado.resultado.is_empty() and Estado.segundos < tope:
		await get_tree().physics_frame
	return juego.resumen()


func _cerrar(salida: int) -> void:
	juego.set_process(false)
	juego.sonido.callar()
	await get_tree().process_frame
	get_tree().quit(salida)


func _pedir(si: bool, falla: String) -> void:
	if not si:
		_fallas.append(falla)


func _prueba() -> void:
	var semilla := Estado.semilla
	_arrancar(semilla, _navegar)
	var gana := await _hasta_el_fin()
	_pedir(gana["resultado"] == "gana", "la partida que debía ganar terminó en «%s»" % gana["resultado"])
	_pedir(gana["clima"] == "tormenta", "la tormenta nunca llegó")

	_arrancar(semilla, _chocar)
	var pierde := await _hasta_el_fin()
	_pedir(pierde["resultado"] == "pierde", "la partida que debía perder terminó en «%s»" % pierde["resultado"])

	# Misma semilla, mismo estado. Otra semilla, otras rachas de viento.
	var huellas: Array[String] = []
	for s: int in [semilla, semilla, semilla + 1]:
		_arrancar(s, _navegar)
		while Estado.pasos < 2400:
			await get_tree().physics_frame
		huellas.append(JSON.stringify(juego.resumen()["barco"]))
	_pedir(huellas[0] == huellas[1], "con la misma semilla salió distinto: %s y %s" % [huellas[0], huellas[1]])
	_pedir(huellas[0] != huellas[2], "la semilla no cambia nada")

	# El mar es uno solo: el barco no debe volar ni hundirse.
	var b: Barco = juego.barco
	var aire := absf(b.global_position.y - Mar.altura(b.global_position.x, b.global_position.z, juego.mar.t))
	_pedir(aire < 1.2, "el barco está a %.2f m del agua" % aire)

	# Reiniciar no debe dejar nodos sueltos.
	await get_tree().process_frame
	var antes := Performance.get_monitor(Performance.OBJECT_NODE_COUNT)
	for i in 10:
		_arrancar(semilla + i, _navegar)
		for _k in 20:
			await get_tree().physics_frame
	var luego := Performance.get_monitor(Performance.OBJECT_NODE_COUNT)
	_pedir(luego <= antes, "al reiniciar quedaron %d nodos de más" % (luego - antes))

	# Pausa: nada avanza.
	juego._ir_a("pausa")
	var quieto := Estado.pasos
	for _k in 20:
		await get_tree().physics_frame
	_pedir(Estado.pasos == quieto, "en pausa el juego siguió avanzando")

	var piedras_sin_forma := 0
	for c in get_tree().get_nodes_in_group("piedras"):
		if c.find_children("*", "CollisionShape3D", false, false).is_empty():
			piedras_sin_forma += 1
	_pedir(piedras_sin_forma == 0, "%d piedras sin forma de choque" % piedras_sin_forma)

	print("PRUEBA ", JSON.stringify({"pasa": _fallas.is_empty(), "fallas": _fallas, "gana": gana, "pierde": pierde,
		"motor_de_fisica": ProjectSettings.get_setting("physics/3d/physics_engine"), "version": Engine.get_version_info()["string"]}))
	_cerrar(0 if _fallas.is_empty() else 1)


# Cada momento: nombre, clima, segundos que se dejan correr, dónde está el barco, rumbo y cámara fija (o seguimiento).
func _fotos(carpeta: String) -> void:
	if DisplayServer.get_name() == "headless":
		print("FOTOS ", JSON.stringify({"pasa": false, "fallas": ["sin ventana no hay imagen: quita --headless"], "fotos": []}))
		_cerrar(1)
		return
	DirAccess.make_dir_recursive_absolute(carpeta)
	var hechas: Array[String] = []
	var momentos := [
		{"n": "01-titulo", "pantalla": "titulo"},
		{"n": "02-calma", "clima": "calma", "en": Vector2(40, -225), "rumbo": -.12},
		{"n": "03-costa", "clima": "calma", "en": Vector2(120, -92), "rumbo": -1.0, "de": Vector3(146, 5, -104), "a": Vector3(60, 12, -8)},
		{"n": "04-barco", "clima": "calma", "en": Vector2(20, -190), "rumbo": .9, "de": Vector3(15, 2.6, -204), "a": Vector3(23, 3.1, -188), "fov": 48.0},
		{"n": "05-boya", "clima": "viento", "en": Vector2(150, -146), "rumbo": 0.0, "boyas": 1},
		{"n": "06-tormenta", "clima": "tormenta", "en": Vector2(-150, -190), "rumbo": .62, "boyas": 2},
		{"n": "07-relampago", "clima": "tormenta", "en": Vector2(-150, -190), "rumbo": .62, "boyas": 2, "rayo": .25},
		{"n": "08-faro", "clima": "tormenta", "en": Vector2(-118, -150), "rumbo": 1.2, "boyas": 3, "de": Vector3(-140, 3.5, -156), "a": Vector3(-96, 14, -90), "rayo": 2.6},
		{"n": "09-pausa", "pantalla": "pausa", "clima": "viento", "en": Vector2(40, -225), "rumbo": -.12},
		{"n": "10-fin", "pantalla": "fin", "clima": "tormenta", "en": Vector2(30, -118), "rumbo": 0.0, "boyas": 3},
	]
	var solo: String = Estado.argumentos.get("solo", "")
	for m: Dictionary in momentos:
		if not solo.is_empty() and not (m["n"] as String).contains(solo):
			continue
		juego.piloto = func() -> Vector2: return Vector2(0, .9)
		juego.empezar()
		if m.has("clima"):
			juego.clima.reiniciar(m["clima"])
			juego.clima._espera = 1e6
			juego.barco.poner(m["en"], m["rumbo"], 0.0)
			juego.barco.marcha = 8.5
			juego.camara.poner(juego.barco.global_position, m["rumbo"])
		for i in m.get("boyas", 0):
			Estado.boyas[i] = true
		if m.has("de"):
			juego.camara.fija = {"de": m["de"], "a": m["a"], "fov": m.get("fov", 55.0)}
		if m.get("pantalla", "") == "titulo":
			juego._ir_a("titulo")
		juego.pantallas.avisar("", 0.0)
		for _k in 100:
			await get_tree().process_frame
		if m.has("rayo"):
			var c: Camera3D = juego.camara
			var f := -c.global_basis.z
			juego.clima.rayo_ya(c.global_position, atan2(f.x, f.z) + float(m["rayo"]))
			for _k in 3:
				await get_tree().process_frame
		if m.get("pantalla", "") == "pausa":
			juego._ir_a("pausa")
		if m.get("pantalla", "") == "fin":
			Estado.segundos = 118.0
			juego._terminar("gana")
		await get_tree().process_frame
		await RenderingServer.frame_post_draw
		var ruta := carpeta.path_join(m["n"] + ".png")
		var img := get_viewport().get_texture().get_image()
		if img != null and img.save_png(ruta) == OK:
			hechas.append(ruta)
		else:
			_fallas.append("no se pudo guardar " + ruta)
	print("FOTOS ", JSON.stringify({"pasa": _fallas.is_empty(), "fallas": _fallas, "fotos": hechas, "dibujante": RenderingServer.get_current_rendering_method()}))
	_cerrar(0 if _fallas.is_empty() else 1)
