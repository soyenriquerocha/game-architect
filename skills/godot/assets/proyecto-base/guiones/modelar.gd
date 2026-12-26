# Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
# SPDX-License-Identifier: MIT
#
# modelar.gd: piezas hechas con código, sin archivos de modelos. Todo en metros y con el frente hacia +z.
class_name Modelar
extends RefCounted


static func material(color: Color, aspereza := .8, brillo := Color.BLACK, energia := 0.0) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.roughness = aspereza
	if energia > 0.0:
		m.emission_enabled = true
		m.emission = brillo
		m.emission_energy_multiplier = energia
	return m


static func pieza(padre: Node3D, malla: Mesh, mat: Material, pos := Vector3.ZERO, giro := Vector3.ZERO, escala := Vector3.ONE) -> MeshInstance3D:
	var n := MeshInstance3D.new()
	n.mesh = malla
	n.material_override = mat
	n.position = pos
	n.rotation = giro
	n.scale = escala
	padre.add_child(n)
	return n


static func caja(x: float, y: float, z: float) -> BoxMesh:
	var m := BoxMesh.new()
	m.size = Vector3(x, y, z)
	return m


static func tubo(abajo: float, arriba: float, alto: float, lados := 12) -> CylinderMesh:
	var m := CylinderMesh.new()
	m.bottom_radius = abajo
	m.top_radius = arriba
	m.height = alto
	m.radial_segments = lados
	m.rings = 1
	return m


static func bola(radio: float, lados := 14) -> SphereMesh:
	var m := SphereMesh.new()
	m.radius = radio
	m.height = radio * 2.0
	m.radial_segments = lados
	m.rings = maxi(4, floori(lados / 2.0))
	return m


## Piedra: una esfera deformada con ruido, con caras planas.
static func piedra(semilla: float, dura := .5) -> ArrayMesh:
	var base := SphereMesh.new()
	base.radial_segments = 22
	base.rings = 12
	base.radius = 1.0
	base.height = 2.0
	var a := base.get_mesh_arrays()
	var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
	for i in v.size():
		var p := v[i]
		var n := Mate.capas(p.x * 1.5 + semilla, p.z * 1.5 + p.y * 1.9 + semilla * 1.7, 4)
		var m := Mate.ruido(p.x * 1.1 - p.y * 1.3 + semilla * 3.1, p.z * 1.1 + 4.0)
		v[i] = p * (1.0 + (n - .47) * dura * 1.7 + (m - .5) * dura)
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_smooth_group(-1)
	var idx: PackedInt32Array = a[Mesh.ARRAY_INDEX]
	for i in idx:
		st.add_vertex(v[i])
	st.generate_normals()
	return st.commit()


## Casco por costillas: cada una es una U; de popa (-z) a proa (+z). Devuelve casco y cubierta por separado.
static func casco(largo: float, ancho: float, hondo: float) -> Array[ArrayMesh]:
	const COSTILLAS := 26
	const PUNTOS := 13
	var lados := SurfaceTool.new()
	var cubierta := SurfaceTool.new()
	lados.begin(Mesh.PRIMITIVE_TRIANGLES)
	cubierta.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in COSTILLAS + 1:
		var t := float(i) / COSTILLAS
		var w := ancho / 2.0 * (1.0 - pow(maxf(0.0, (t - .42) / .58), 2.3)) * lerpf(.70, 1.0, Mate.suave(0.0, .38, t))
		w = maxf(w, .015)
		var d := hondo * (1.0 - .72 * pow(maxf(0.0, (t - .62) / .38), 2.0)) * lerpf(.80, 1.0, Mate.suave(0.0, .3, t))
		var borda := .52 + .62 * pow(t, 2.6) + .20 * pow(1.0 - t, 3.0)
		var z := (t - .5) * largo + .34 * pow(t, 6.0)
		for k in PUNTOS:
			var u := float(k) / (PUNTOS - 1) * 2.0 - 1.0  # -1 borda izquierda, 0 quilla, 1 borda derecha
			var a := absf(u)
			var x := signf(u) * w * pow(a, .62)
			var y := lerpf(-d, borda, pow(a, 2.1))
			lados.set_uv(Vector2(t, y))
			lados.add_vertex(Vector3(x, y, z))
		for lado: float in [-1.0, 1.0]:
			cubierta.set_uv(Vector2(lado * w, z))
			cubierta.add_vertex(Vector3(lado * w * .93, borda - .24, z))
	for i in COSTILLAS:
		for k in PUNTOS - 1:
			var p := i * PUNTOS + k
			for v: int in [p, p + PUNTOS, p + 1, p + 1, p + PUNTOS, p + PUNTOS + 1]:
				lados.add_index(v)
		var q := i * 2
		for v: int in [q, q + 2, q + 1, q + 1, q + 2, q + 3]:
			cubierta.add_index(v)
	# Tapa de popa
	for k in range(1, PUNTOS - 1):
		for v: int in [0, k, k + 1]:
			lados.add_index(v)
	lados.generate_normals()
	cubierta.generate_normals()
	return [lados.commit(), cubierta.commit()]


## Triángulo de tela con suficientes puntos para inflarse. pie: puño junto al mástil; alto: punta; fuera: orilla libre.
static func vela(pie: Vector3, punta: Vector3, fuera: Vector3) -> ArrayMesh:
	const N := 14
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for j in N + 1:
		var v := float(j) / N
		for i in N + 1:
			var u := float(i) / N
			st.set_uv(Vector2(u, v))
			st.add_vertex(pie.lerp(punta, v).lerp(fuera.lerp(punta, v), u))
	for j in N:
		for i in N:
			var p := j * (N + 1) + i
			for q: int in [p, p + N + 1, p + 1, p + 1, p + N + 1, p + N + 2]:
				st.add_index(q)
	st.generate_normals()
	return st.commit()


## Palmera de 1 unidad de alto. COLOR.a = cuánto la mueve el viento.
static func palmera(semilla: int) -> ArrayMesh:
	var azar := Mate.Azar.new(semilla)
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var dobla := Vector2(azar.entre(.05, .22), azar.entre(-.08, .16))
	var eje := func(t: float) -> Vector3: return Vector3(dobla.x * t * t, t, dobla.y * t * t)
	for i in 7:
		var t0 := i / 7.0
		var t1 := (i + 1) / 7.0
		var tono := Color(.36, .29, .20).lerp(Color(.52, .43, .30), fmod(i * .37, 1.0))
		for k in 7:
			var a0 := k / 7.0 * TAU
			var a1 := (k + 1) / 7.0 * TAU
			var r0 := lerpf(.030, .016, t0) + (.012 if i == 0 else 0.0)
			var r1 := lerpf(.030, .016, t1)
			var c0: Vector3 = eje.call(t0)
			var c1: Vector3 = eje.call(t1)
			var q := [c0 + Vector3(cos(a0), 0, sin(a0)) * r0, c0 + Vector3(cos(a1), 0, sin(a1)) * r0, c1 + Vector3(cos(a1), 0, sin(a1)) * r1, c1 + Vector3(cos(a0), 0, sin(a0)) * r1]
			for v: int in [0, 3, 1, 1, 3, 2]:
				st.set_color(Color(tono.r, tono.g, tono.b, (t0 if v < 2 else t1) * .25))
				st.add_vertex(q[v])
	var copa: Vector3 = eje.call(1.0)
	for h in 13:
		var rumbo := h / 13.0 * TAU + azar.entre(-.2, .2)
		var sube := azar.entre(.05, .30)
		var largo := azar.entre(.36, .47)
		var dir := Vector3(cos(rumbo), 0, sin(rumbo))
		var lado := Vector3(-dir.z, 0, dir.x)
		var verde := Color(.17, .30, .10).lerp(Color(.38, .48, .17), azar.sig())
		var punto := func(t: float) -> Vector3: return copa + dir * largo * t * (1.0 - .12 * t) + Vector3.UP * (sube * t - (.34 + sube * .8) * t * t)
		for s in 9:  # hojitas a cada lado del nervio
			var t0 := s / 9.0
			var t1 := (s + 1.0) / 9.0
			var a: Vector3 = punto.call(t0)
			var b: Vector3 = punto.call(t1)
			var ancho := .085 * sin((t0 * .86 + .14) * PI)
			for cara: float in [-1.0, 1.0]:
				var fin := (a + b) / 2.0 + lado * cara * ancho + dir * .035 + Vector3.DOWN * ancho * .55
				st.set_color(Color(verde.r, verde.g, verde.b, .25 + .75 * t0))
				st.add_vertex(a)
				st.set_color(Color(verde.r, verde.g, verde.b, .25 + .75 * t1))
				st.add_vertex(b)
				st.set_color(Color(verde.r * 1.25, verde.g * 1.2, verde.b, .35 + .65 * t1))
				st.add_vertex(fin)
	st.generate_normals()
	return st.commit()


## Mata: bola irregular de hojas, para cubrir las lomas.
static func mata(semilla: float) -> ArrayMesh:
	var base := SphereMesh.new()
	base.radial_segments = 12
	base.rings = 7
	base.radius = 1.0
	base.height = 1.5
	var a := base.get_mesh_arrays()
	var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
	var c := PackedColorArray()
	for i in v.size():
		var p := v[i]
		v[i] = p * (.72 + .62 * Mate.ruido(p.x * 2.6 + semilla, p.z * 2.6 + p.y * 3.0 + semilla)) + Vector3(0, .45, 0)
		var luz := clampf(.45 + .55 * p.y + .35 * (Mate.ruido(p.x * 5.0 + 3.0, p.z * 5.0 + semilla) - .5), .2, 1.0)
		var col := Color(.11, .20, .07).lerp(Color(.30, .40, .14), luz)
		c.append(Color(col.r, col.g, col.b, clampf(v[i].y * .25, 0.0, .4)))
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var idx: PackedInt32Array = a[Mesh.ARRAY_INDEX]
	for i in v.size():
		st.set_color(c[i])
		st.add_vertex(v[i])
	for i in idx:
		st.add_index(i)
	st.generate_normals()
	return st.commit()
