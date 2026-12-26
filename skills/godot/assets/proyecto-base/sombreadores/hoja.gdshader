// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// hoja.gdshader: plantas que se mecen. COLOR.a dice cuánto se mueve cada punto (0 en el tronco, 1 en la punta).
shader_type spatial;
render_mode cull_disabled, world_vertex_coords;

uniform float viento = .3;

void vertex() {
	vec3 base = MODEL_MATRIX[3].xyz;
	float f = TIME * (1.1 + viento * 2.6) + base.x * .13 + base.z * .11;
	float m = COLOR.a * COLOR.a * (.10 + viento * .95);
	VERTEX.xz += vec2(.6, .8) * m * (.7 * viento + .5 * sin(f) + .22 * sin(f * 2.7 + VERTEX.y));
	VERTEX.y += COLOR.a * .12 * viento * sin(f * 3.1 + VERTEX.x * 2.);
}

void fragment() {
	ALBEDO = COLOR.rgb;
	ROUGHNESS = .75;
	SPECULAR = .25;
	BACKLIGHT = COLOR.rgb * COLOR.a * .5;
}
