// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// tierra.gdshader: el color sale de la altura y la pendiente. Arena abajo, pasto en lo plano, roca en lo empinado.
shader_type spatial;
render_mode world_vertex_coords;

#include "ruido.gdshaderinc"

uniform vec3 arena : source_color = vec3(.86, .76, .56);
uniform vec3 pasto : source_color = vec3(.30, .43, .17);
uniform vec3 pasto_seco : source_color = vec3(.55, .54, .26);
uniform vec3 roca : source_color = vec3(.42, .37, .33);
uniform float mojado = 0.; // sube con la lluvia

varying vec3 mundo;
varying vec3 normal_mundo;

void vertex() {
	mundo = VERTEX;
	normal_mundo = NORMAL;
}

void fragment() {
	vec3 n = normalize(normal_mundo);
	vec2 p = mundo.xz;
	float grande = capas(p * .021, 4), medio = ruido(p * .35), fino = ruido(p * 1.7);
	vec3 col = arena * (.86 + .16 * medio + .08 * fino);
	float borde = mundo.y + (grande - .5) * 5. + (medio - .5) * 1.2;
	float verde = smoothstep(2.4, 4.6, borde) * smoothstep(.62, .78, n.y + (medio - .5) * .08);
	vec3 hierba = mix(pasto, pasto_seco, smoothstep(.40, .68, grande)) * (.62 + .42 * medio + .30 * fino);
	col = mix(col, hierba, verde);
	// Roca con vetas horizontales, como capas de lava.
	float r = smoothstep(.80, .60, n.y + (ruido(p * .5) - .5) * .16) * smoothstep(-1.5, 1., mundo.y);
	float veta = mix(ruido(vec2(mundo.y * .55 + ruido(p * .16) * 5., dot(p, vec2(.09)))), ruido(vec2(p.x * .5 + mundo.y * .3, p.y * .5 - mundo.y * .4)), .55);
	vec3 piedra = roca * (.50 + .62 * veta) * (.78 + .40 * fino);
	float musgo = smoothstep(.42, .60, capas(p * .06 + mundo.y * .03, 3) + (fino - .5) * .15) * smoothstep(.30, .55, n.y) * smoothstep(2., 6., mundo.y);
	piedra = mix(piedra, pasto * (.45 + .5 * medio), musgo * .85);
	col = mix(col, piedra, r);
	float moja = max(smoothstep(1.7, .3, mundo.y + (medio - .5) * .7), mojado * .7);
	col *= 1. - .42 * moja;

	float cerca = smoothstep(260., 30., distance(mundo, CAMERA_POSITION_WORLD));
	vec2 g = vec2(ruido(p * 1.3 + mundo.y * 1.1) - .5, ruido(p * 1.3 + 17. - mundo.y * 1.3) - .5) * mix(.35, 1.1, r) * cerca;
	NORMAL = normalize((VIEW_MATRIX * vec4(normalize(n + vec3(g.x, 0., g.y)), 0.)).xyz);
	ALBEDO = col;
	ROUGHNESS = mix(.95, .42, moja);
	SPECULAR = .35;
}
