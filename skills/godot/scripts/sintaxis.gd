# Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
# SPDX-License-Identifier: MIT
#
# sintaxis.gd: abre todos los guiones, sombreadores y escenas de un proyecto y dice cuáles no cargan. Lo corre
# revisar-godot.mjs con --script. Sirve donde --check-only falla: aquí los autoload sí existen.
extends SceneTree


func _initialize() -> void:
	var rutas := _lista("res://")
	var malos: Array[String] = []
	for ruta in rutas:
		var r: Resource = load(ruta)
		if r == null or (r is GDScript and not (r as GDScript).can_instantiate()):
			malos.append(ruta)
	print("SINTAXIS ", JSON.stringify({"revisados": rutas.size(), "malos": malos}))
	quit(1 if malos.size() > 0 else 0)


func _lista(carpeta: String) -> Array[String]:
	var s: Array[String] = []
	for f in DirAccess.get_files_at(carpeta):
		if f.get_extension() in ["gd", "gdshader", "tscn"]:
			s.append(carpeta.path_join(f))
	for c in DirAccess.get_directories_at(carpeta):
		if not c.begins_with(".") and not FileAccess.file_exists(carpeta.path_join(c).path_join(".gdignore")):
			s.append_array(_lista(carpeta.path_join(c)))
	return s
