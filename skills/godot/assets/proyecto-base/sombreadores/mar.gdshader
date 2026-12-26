// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// mar.gdshader: la misma ola que Mar.altura() en guiones/mar.gd. Es opaco a propósito: así recibe sombras, niebla y
// reflejos igual en Forward+ y en Compatibility. El fondo que se ve en lo bajo se calcula con el mapa de alturas.
shader_type spatial;
render_mode world_vertex_coords, specular_schlick_ggx;

#include "ruido.gdshaderinc"

uniform vec4 ola[6]; // dirección x, dirección z, k, altura
uniform float fase[6];
uniform float fuerza = 1.;
uniform float lluvia = 0.;
uniform sampler2D fondo : filter_linear, repeat_disable, hint_default_black;
uniform float fondo_ancho = 0.;
uniform vec4 estela[28]; // x, z, edad en segundos, fuerza
uniform vec3 claro : source_color = vec3(.10, .52, .50);
uniform vec3 hondo : source_color = vec3(.012, .135, .19);
uniform vec3 arena : source_color = vec3(.80, .70, .50);

varying vec3 mundo;
varying vec2 plano;
varying float lejos;

// Devuelve el desplazamiento; «nor» sale como normal y «pico» dice qué tan apretada va la cresta.
vec3 olas(vec2 p, float d, out vec3 nor, out float pico) {
	vec3 s = vec3(0.);
	vec2 g = vec2(0.);
	pico = 0.;
	for (int i = 0; i < 6; i++) {
		vec4 o = ola[i];
		float a = o.w * exp(-d * o.z * .012), f = o.z * dot(o.xy, p) - fase[i], sf = sin(f), cf = cos(f);
		s += vec3(o.x * a * cf * .8, a * sf, o.y * a * cf * .8);
		g += o.xy * o.z * a * cf;
		pico += o.z * a * sf * .8;
	}
	nor = normalize(vec3(-g.x, 1. - pico, -g.y));
	return s;
}

vec2 rizo(vec2 p) {
	float a = ruido(p);
	return vec2(ruido(p + vec2(.2, 0.)) - a, ruido(p + vec2(0., .2)) - a) / .2;
}

float encaje(vec2 p) {
	float a = abs(ruido(p + TIME * .13) - .5), b = abs(ruido(p * 2.3 - TIME * .17) - .5);
	return smoothstep(.17, 0., min(a, b * 1.2));
}

void vertex() {
	plano = VERTEX.xz;
	lejos = distance(plano, CAMERA_POSITION_WORLD.xz);
	vec3 n;
	float p;
	VERTEX = vec3(plano.x, 0., plano.y) + olas(plano, lejos, n, p);
	NORMAL = n;
	mundo = VERTEX;
}

void fragment() {
	vec3 n;
	float pico;
	olas(plano, lejos, n, pico);
	vec3 ver = normalize(CAMERA_POSITION_WORLD - mundo);
	float px = fwidth(mundo.x) + fwidth(mundo.z);

	// Rizos: tres tamaños que se apagan antes de volverse más chicos que un píxel.
	vec2 r = rizo(mundo.xz * .9 + TIME * vec2(.5, .35)) * .15 * smoothstep(1.2, .2, px)
			+ rizo(mundo.xz * 2.7 - TIME * vec2(.4, .7)) * .09 * smoothstep(.5, .08, px)
			+ rizo(mundo.xz * .21 + TIME * .12) * .20;
	if (lluvia > 0.) { // anillos de gota
		vec2 q = mundo.xz * 2.6, c = floor(q);
		float t = fract(TIME * 1.6 + azar2(c) * 7.), l = length(q - c - .5);
		r += normalize(q - c - .5 + 1e-4) * sin((l - t * .5) * 38.) * smoothstep(.12, 0., abs(l - t * .5)) * (1. - t) * lluvia * .6 * smoothstep(.25, .03, px);
	}
	r *= (.4 + .5 * min(fuerza, 2.)) * mix(.5, 1., 1. / (1. + lejos * .012));
	n = normalize(n + vec3(-r.x, 0., -r.y));

	// Qué tan hondo está aquí.
	vec2 u = mundo.xz / max(fondo_ancho, 1.) + .5;
	float dentro = fondo_ancho > 0. ? step(0., u.x) * step(u.x, 1.) * step(0., u.y) * step(u.y, 1.) : 0.;
	float suelo = texture(fondo, u).r;
	float prof = mix(60., max(mundo.y - suelo, 0.), dentro), camino = prof / max(ver.y, .3);
	vec3 pasa = exp(-vec3(.50, .115, .10) * camino * .75);
	vec3 cuerpo = mix(hondo, claro, clamp(exp(-prof * .16) * .85 + max(pico, 0.) * .5, 0., 1.));
	vec3 piso = arena * (.75 + .3 * ruido(mundo.xz * .6 + r * .5));
	cuerpo = mix(cuerpo, piso * mix(vec3(.55, .9, .86), vec3(1.), pasa.r), pasa * .85);

	// Espuma: orilla, crestas con viento y estela del barco.
	float orilla = smoothstep(1.3, 0., prof + sin(TIME * .9 + ruido(mundo.xz * .08) * 9.) * .35) * dentro;
	float cresta = smoothstep(.13, .36, pico + (ruido(mundo.xz * .35 + TIME * .2) - .5) * .2) * smoothstep(.55, 1.4, fuerza);
	float rastro = 0.;
	if (lejos < 130.) {
		for (int i = 0; i < 27; i++) {
			vec4 a = estela[i], b = estela[i + 1];
			if (b.w <= 0.) continue;
			vec2 ab = b.xy - a.xy, ap = mundo.xz - a.xy;
			float k = clamp(dot(ap, ab) / max(dot(ab, ab), 1e-4), 0., 1.), edad = mix(a.z, b.z, k);
			float ancho = .75 + edad * .62, dist = length(ap - ab * k), vida = exp(-edad * .34) * mix(a.w, b.w, k);
			// Dos brazos claros a los lados y un centro que se deshace antes.
			float roto = .35 + 1.1 * ruido(mundo.xz * .9 + 7.);
			vida *= 1. - smoothstep(18., 27., float(i) + k);
			float brazos = smoothstep(1., 0., abs(dist - ancho) / (.40 + edad * .22)) * roto, centro = smoothstep(ancho, 0., dist) * exp(-edad * .55);
			rastro = max(rastro, (brazos * .8 + centro) * vida);
		}
	}
	// Vetas de espuma vieja que el viento peina entre las olas.
	float vetas = smoothstep(.56, .74, capas(vec2(dot(mundo.xz, vec2(.6, .8)) * .05, dot(mundo.xz, vec2(-.8, .6)) * .28), 3)) * smoothstep(1.3, 2.1, fuerza) * .5;
	float e = clamp(max(max(orilla * 1.15, cresta), max(rastro, vetas)), 0., 1.);
	float red = max(encaje(mundo.xz * .75), encaje(mundo.xz * 2.1 + 5.) * .85 * smoothstep(.3, .06, px));
	e = clamp(e * (.22 + .95 * red) + smoothstep(.6, 1.1, e) * .4, 0., 1.) * smoothstep(1500., 200., lejos);

	NORMAL = normalize((VIEW_MATRIX * vec4(mix(n, vec3(0., 1., 0.), e * .35), 0.)).xyz);
	ALBEDO = mix(cuerpo, vec3(.86, .91, .92), e);
	ROUGHNESS = mix(mix(.10, .26, smoothstep(20., 500., lejos)), .85, e);
	SPECULAR = .32; // el agua refleja menos que un plástico cuando se mira de frente
	METALLIC = 0.;
	// Luz que atraviesa la cresta delgada.
	BACKLIGHT = claro * smoothstep(.04, .34, pico) * (1. - e) * .7;
}
