// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// cubierta.gdshader: tablas a lo largo del barco. UV en metros.
shader_type spatial;
render_mode cull_disabled;

#include "ruido.gdshaderinc"

void fragment() {
	float x = UV.x * 7., tabla = floor(x), junta = smoothstep(.0, .07, min(fract(x), 1. - fract(x)));
	float veta = ruido(vec2(x * 5., UV.y * 1.6 + tabla * 7.));
	ALBEDO = vec3(.42, .27, .15) * (.72 + .34 * azar2(vec2(tabla, 3.)) + .22 * veta) * mix(.35, 1., junta);
	ROUGHNESS = .7;
}
