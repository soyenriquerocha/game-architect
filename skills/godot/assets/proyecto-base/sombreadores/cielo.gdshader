// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// cielo.gdshader: cielo pintado con una paleta que mezcla el clima. También es la luz ambiente y lo que refleja el mar.
shader_type sky;

#include "ruido.gdshaderinc"

uniform vec3 sol_dir = vec3(.3, .3, -.9);
uniform vec3 sol_color = vec3(1., .8, .6);
uniform vec3 cenit = vec3(.1, .3, .7);
uniform vec3 horizonte = vec3(.6, .7, .9);
uniform vec3 halo = vec3(.6, .4, .2);
uniform vec3 suelo = vec3(.05, .09, .1);
uniform float nubes = .4; // 0 despejado, 1 cerrado
uniform float destello = 0.;
uniform vec3 destello_dir = vec3(0., .1, 1.);
uniform float reloj = 0.;
uniform bool salida_srgb = false; // en Compatibility, Godot 4.8 toma el COLOR del cielo como color de pantalla, no como luz

void sky() {
	vec3 d = normalize(EYEDIR);
	float y = max(d.y, 0.), s = max(dot(d, normalize(sol_dir)), 0.), bajo = exp(-y * 3.4);
	vec3 c = mix(cenit, horizonte, exp(-y * 5.));
	c += halo * (.30 * pow(s, 4.) + .50 * pow(s, 24.) + .9 * pow(s, 220.)) * mix(.4, 1., bajo);
	float sube = smoothstep(.0, .12, d.y);
	int n = AT_CUBEMAP_PASS ? 3 : 6;

	// Una capa de nubes sobre un plano: se aprietan hacia el horizonte como las de verdad.
	vec2 q = d.xz / (d.y + .13) * vec2(.62, .85) + vec2(reloj * .010, reloj * .006);
	vec2 dobla = vec2(capas(q * .8 + 3.1, 3), capas(q * .8 + 8.7, 3));
	float den = capas(q + dobla * 1.5, n), borde = capas(q + dobla * 1.5 + normalize(sol_dir.xz - d.xz + 1e-3) * .16, n);
	float corte = mix(.72, .20, nubes), tapa = smoothstep(corte, corte + mix(.26, .34, nubes), den) * sube;
	float relieve = clamp((den - borde) * 2.6 + .42, 0., 1.); // lado que da al sol contra lado en sombra
	vec3 oscura = mix(horizonte * .62 + cenit * .25, cenit * .55 + horizonte * .10, nubes);
	vec3 clara = horizonte * mix(1.05, .62, nubes) + halo * (.25 + .9 * pow(s, 5.)) + sol_color * .10;
	c = mix(c, mix(oscura, clara, relieve), tapa * mix(.82, .97, nubes));

	// El relámpago prende las nubes desde adentro, más cerca de donde cayó.
	float cerca = pow(max(dot(d, normalize(destello_dir)), 0.), 3.);
	c += vec3(.55, .66, .95) * destello * (.03 + .34 * cerca) * (.35 + 1.3 * relieve * tapa);

	if (!AT_CUBEMAP_PASS) {
		c += sol_color * 6. * smoothstep(.99982, .99994, dot(d, normalize(sol_dir))) * (1. - tapa);
	}
	c = d.y < 0. ? mix(c, suelo, smoothstep(0., -.22, d.y)) : c;
	COLOR = salida_srgb ? mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(vec3(.0031308), c)) : c;
}
