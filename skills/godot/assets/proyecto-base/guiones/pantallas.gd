# Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
# SPDX-License-Identifier: MIT
#
# pantallas.gd: título, juego, pausa y fin. Todo se maneja con teclado, mando o ratón: cada pantalla enfoca su primer
# botón al abrir. Los botones miden al menos 48 puntos de alto.
class_name Pantallas
extends CanvasLayer

signal pide(que: String)  # jugar | seguir | reiniciar | titulo | salir

const TINTA := Color(.96, .94, .88)
const ACENTO := Color(.99, .78, .42)
const FONDO := Color(.02, .05, .07, .78)

var _grupos := {}
var _boyas: Label
var _casco: ProgressBar
var _aviso: Label
var _aviso_queda := 0.0
var _fin_titulo: Label
var _fin_texto: Label
var _casillas: Array[Button] = []


func _ready() -> void:
	_grupos["titulo"] = _tarjeta("Tres boyas", "Hay una tormenta en camino y el faro necesita señales.\nEnciende las tres boyas y vuelve al muelle.", [["Zarpar", "jugar"]], true)
	_grupos["pausa"] = _tarjeta("Pausa", "W o flecha arriba para avanzar, A y D para girar, S para frenar.\nCon mando: gatillo derecho y palanca izquierda.", [["Seguir", "seguir"], ["Empezar de nuevo", "reiniciar"], ["Ir al título", "titulo"]], true)
	_grupos["fin"] = _tarjeta("", "", [["Jugar otra vez", "reiniciar"], ["Ir al título", "titulo"]], false)
	_grupos["jugando"] = _tablero()
	mostrar("titulo")


func mostrar(cual: String) -> void:
	for g: String in _grupos:
		(_grupos[g] as Control).visible = g == cual
	for c in _casillas:
		c.text = _texto_destellos()
	var primero := (_grupos[cual] as Control).find_children("*", "Button", true, false)
	if not primero.is_empty():
		(primero[0] as Button).grab_focus()


func fin(gana: bool) -> void:
	_fin_titulo.text = "La costa tiene luz" if gana else "El casco no aguantó"
	_fin_texto.text = "Las tres boyas quedaron encendidas en %d segundos.\nCasco: %d de 100." % [Estado.segundos, Estado.casco] if gana else "Encendiste %d de 3 boyas.\nFrena antes de las piedras y deja que la ola te lleve." % Estado.prendidas()
	mostrar("fin")


func avisar(texto: String, segundos := 4.0) -> void:
	_aviso.text = texto
	_aviso_queda = segundos


func cuadro(dt: float) -> void:
	_boyas.text = "Boyas  %d de 3" % Estado.prendidas()
	_casco.value = Estado.casco
	_aviso_queda -= dt
	_aviso.modulate.a = clampf(_aviso_queda, 0.0, 1.0)


func _letra(texto: String, talla: int, color := TINTA) -> Label:
	var l := Label.new()
	l.text = texto
	l.add_theme_font_size_override("font_size", talla)
	l.add_theme_color_override("font_color", color)
	l.add_theme_color_override("font_shadow_color", Color(0, 0, 0, .6))
	l.add_theme_constant_override("shadow_offset_y", 2)
	return l


func _estilo(color: Color, borde: Color, radio := 10) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = color
	s.border_color = borde
	s.set_border_width_all(2)
	s.set_corner_radius_all(radio)
	s.set_content_margin_all(12)
	return s


func _texto_destellos() -> String:
	return "Destellos suaves: " + ("sí" if Estado.menos_destellos else "no")


func _boton(texto: String) -> Button:
	var b := Button.new()
	b.text = texto
	b.custom_minimum_size = Vector2(150, 52)
	b.add_theme_font_size_override("font_size", 21)
	b.add_theme_color_override("font_color", TINTA)
	b.add_theme_color_override("font_focus_color", Color(.08, .07, .04))
	b.add_theme_color_override("font_hover_color", ACENTO)
	b.add_theme_color_override("font_hover_pressed_color", Color(.08, .07, .04))
	b.add_theme_stylebox_override("normal", _estilo(Color(.10, .17, .20), Color(1, 1, 1, .22)))
	b.add_theme_stylebox_override("hover", _estilo(Color(.14, .23, .27), ACENTO))
	b.add_theme_stylebox_override("focus", _estilo(ACENTO, Color.WHITE))
	b.add_theme_stylebox_override("pressed", _estilo(ACENTO.darkened(.2), Color.WHITE))
	return b


func _tarjeta(titulo: String, texto: String, botones: Array, casilla: bool) -> Control:
	var hoja := MarginContainer.new()
	hoja.set_anchors_preset(Control.PRESET_FULL_RECT)
	for m: String in ["margin_left", "margin_right"]:
		hoja.add_theme_constant_override(m, 72)
	for m: String in ["margin_top", "margin_bottom"]:
		hoja.add_theme_constant_override(m, 56)
	add_child(hoja)
	var panel := PanelContainer.new()
	var caja := _estilo(FONDO, Color(1, 1, 1, .10), 18)
	caja.set_content_margin_all(34)
	panel.add_theme_stylebox_override("panel", caja)
	panel.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	panel.size_flags_vertical = Control.SIZE_SHRINK_END
	hoja.add_child(panel)
	var pila := VBoxContainer.new()
	pila.add_theme_constant_override("separation", 14)
	panel.add_child(pila)
	var t := _letra(titulo, 54, ACENTO)
	var p := _letra(texto, 21)
	pila.add_child(t)
	pila.add_child(p)
	if titulo.is_empty():
		_fin_titulo = t
		_fin_texto = p
	var fila := HBoxContainer.new()
	fila.add_theme_constant_override("separation", 12)
	pila.add_child(fila)
	for b: Array in botones:
		var boton := _boton(b[0])
		boton.pressed.connect(pide.emit.bind(b[1]))
		fila.add_child(boton)
	if casilla:
		var c := _boton(_texto_destellos())
		c.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
		c.pressed.connect(func() -> void:
			Estado.menos_destellos = not Estado.menos_destellos
			c.text = _texto_destellos())
		_casillas.append(c)
		pila.add_child(c)
	return hoja


func _tablero() -> Control:
	var hoja := MarginContainer.new()
	hoja.set_anchors_preset(Control.PRESET_FULL_RECT)
	hoja.mouse_filter = Control.MOUSE_FILTER_IGNORE
	for m: String in ["margin_left", "margin_right", "margin_top", "margin_bottom"]:
		hoja.add_theme_constant_override(m, 28)
	add_child(hoja)
	var arriba := VBoxContainer.new()
	arriba.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	arriba.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	hoja.add_child(arriba)
	_boyas = _letra("", 25)
	arriba.add_child(_boyas)
	var fila := HBoxContainer.new()
	fila.add_theme_constant_override("separation", 12)
	arriba.add_child(fila)
	fila.add_child(_letra("Casco", 20))
	_casco = ProgressBar.new()
	_casco.custom_minimum_size = Vector2(190, 14)
	_casco.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	_casco.show_percentage = false
	var lleno := _estilo(ACENTO, ACENTO, 7)
	var vacio := _estilo(Color(0, 0, 0, .5), Color(1, 1, 1, .25), 7)
	for e: StyleBoxFlat in [lleno, vacio]:
		e.set_content_margin_all(0)
		e.set_border_width_all(1)
	_casco.add_theme_stylebox_override("fill", lleno)
	_casco.add_theme_stylebox_override("background", vacio)
	fila.add_child(_casco)
	_aviso = _letra("", 25)
	_aviso.size_flags_vertical = Control.SIZE_SHRINK_END
	_aviso.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hoja.add_child(_aviso)
	return hoja
