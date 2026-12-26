// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// haz.gdshader: rayo de luz del faro hecho con un cono que suma luz. Se ve en los dos dibujantes, sin niebla volumétrica.
shader_type spatial;
render_mode unshaded, blend_add, cull_disabled, depth_draw_never, shadows_disabled, fog_disabled;

uniform vec3 color : source_color = vec3(1., .84, .55);
uniform float fuerza = 1.;

void fragment() {
	float orilla = pow(abs(dot(normalize(NORMAL), normalize(VIEW))), 1.6);
	ALBEDO = color;
	ALPHA = orilla * UV.y * UV.y * .55 * fuerza; // UV.y = 1 en la lámpara y 0 donde se pierde
}
