// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
float azar2(vec2 p) {
	vec3 q = fract(vec3(p.xyx) * .1031);
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}

float ruido(vec2 p) {
	vec2 i = floor(p), f = p - i;
	f = f * f * (3. - 2. * f);
	return mix(mix(azar2(i), azar2(i + vec2(1., 0.)), f.x), mix(azar2(i + vec2(0., 1.)), azar2(i + 1.), f.x), f.y);
}

float capas(vec2 p, int n) {
	float s = 0., a = .5;
	for (int i = 0; i < n; i++) {
		s += a * ruido(p);
		p = mat2(vec2(1.6, 1.2), vec2(-1.2, 1.6)) * p;
		a *= .5;
	}
	return s;
}
