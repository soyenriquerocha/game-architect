// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// casco.gdshader: pintura por altura. UV.x va de popa a proa; UV.y es la altura en metros sobre el agua.
shader_type spatial;
render_mode cull_disabled;

#include "ruido.gdshaderinc"

uniform vec3 fondo_rojo : source_color = vec3(.42, .11, .08);
uniform vec3 azul : source_color = vec3(.07, .23, .29);
uniform vec3 crema : source_color = vec3(.88, .81, .66);

void fragment() {
	float borda = .52 + .62 * pow(UV.x, 2.6) + .20 * pow(1. - UV.x, 3.);
	float gasto = ruido(vec2(UV.x * 60., UV.y * 9.)) * .6 + ruido(vec2(UV.x * 14., UV.y * 30.)) * .4;
	vec3 c = UV.y < .02 ? fondo_rojo : azul;
	if (UV.y > borda - .13) c = crema;
	float tabla = abs(fract((UV.y - borda) * 5.2) - .5);
	c *= mix(.72, 1.05, smoothstep(.0, .07, tabla)) * (.82 + .3 * gasto);
	if (!FRONT_FACING) c = vec3(.30, .20, .12) * (.8 + .3 * gasto);
	ALBEDO = c;
	ROUGHNESS = .42 + .3 * gasto;
}
