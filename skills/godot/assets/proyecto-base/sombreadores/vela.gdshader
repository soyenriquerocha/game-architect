// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// vela.gdshader: tela con panza y aleteo. UV.x va del mástil a la orilla libre; UV.y, de abajo a arriba.
shader_type spatial;
render_mode cull_disabled;

uniform float viento = .3;
uniform float panza = .7; // con signo: hacia qué lado se infla
uniform vec3 tela : source_color = vec3(.90, .83, .70);
uniform vec3 franja : source_color = vec3(.72, .20, .13);

void vertex() {
	float libre = sin(UV.x * PI * .78) * sin(clamp(UV.y * 1.05 + .08, 0., 1.) * PI * .9);
	VERTEX.x += panza * libre + sin(TIME * (5. + viento * 9.) - UV.x * 7. + UV.y * 4.) * .05 * UV.x * (.3 + viento);
}

void fragment() {
	float costura = smoothstep(.04, .0, abs(fract(UV.y * 6.) - .5) * .4);
	vec3 c = mix(tela, franja, step(.40, UV.y) * step(UV.y, .56));
	ALBEDO = c * (1. - costura * .16);
	ROUGHNESS = .9;
	SPECULAR = .1;
	BACKLIGHT = c * .55;
}
