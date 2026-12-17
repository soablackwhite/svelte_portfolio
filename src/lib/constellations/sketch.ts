import type p5 from 'p5';
import faceCode from './portrait.base64?raw';
import outlines from './outlines.json';
import { cities, tech, work, intro } from './content';
const maps: Record<string, number[][]> = outlines;

// x and y are fractions of the shape's diameter. Depth controls parallax.
type Target = [x: number, y: number, opacity: number, radius: number, depth: number];
type Link = [from: number, to: number, alpha: number];
type Pulse = [start: number, count: number, speed: number];
type Shape = [Target[], Link[], Pulse[]];
type XY = [number, number];
type SkyPoint = { x: number; y: number; r: number; s: number; angle: number; px: number; py: number };
type Context = CanvasRenderingContext2D;

export function mountConstellations(root: HTMLElement, p: p5) {
	const q = (s: string) => root.querySelector<HTMLElement>(s)!;
	const state = root.dataset;
	const plane = q('.plane'),
		hit = q('.hit') as HTMLButtonElement,
		menu = Array.from(root.querySelectorAll<HTMLButtonElement>('.nav4 button')),
		hello = q('.greeting'),
		info = q('.details'),
		wheel = q('.wheel'),
		dial = q('.dial'),
		hint = q('.gesture'),
		readout = q('.xy');
	const TAU = Math.PI * 2,
		clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
		mix = (a: number, b: number, p: number) => a + (b - a) * p,
		ease = (t: number) => t * t * (3 - 2 * t),
		sin = Math.sin,
		cos = Math.cos,
		hyp = Math.hypot;
	const low = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	const iconURL = (key: string) => '/constellations/' + key + '.svg';
	const channels = [
		['github', 'GitHub', 'https://github.com/soablackwhite'],
		['linkedin', 'LinkedIn', 'https://www.linkedin.com/in/omarouldali/'],
		['twitter', 'Twitter', 'https://twitter.com/noiseOmie'],
		['mail', 'Email', 'mailto:ooa278@nyu.edu'],
	];
	channels.forEach(([k, name, url]) => {
		let a = document.createElement('a');
		a.href = url;
		a.target = '_blank';
		a.rel = 'noopener noreferrer';
		let im = new Image();
		im.alt = name;
		im.src = iconURL(k);
		a.appendChild(im);
		q('.net').appendChild(a);
	});
	let seed = 316982;
	const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
	const clock = () => performance.now();
	let W = 0,
		H = 0,
		X = 0,
		Y = 0,
		D = 0,
		S = 0,
		small = false,
		msc = 1,
		scene = 0,
		index = [0, 0, 0, 0],
		active = 0,
		born = clock(),
		last = 0,
		switched = 0;
	const particles: ReturnType<typeof point>[] = [];
	let dest: Target[] = [],
		joins: Link[] = [],
		fx: Pulse[] = [],
		showPhoto = false,
		film = 0,
		mode = 0,
		show = 0;
	const sky: SkyPoint[] = [],
		flier: number[][] = [];
	let spin = 0,
		twist = 0,
		lastScroll = -1000,
		scrollSum = 0,
		typingTime = born,
		lastXY = -1;
	let mouse = {
			x: 0,
			y: 0,
			in: false,
			down: false,
			at: 0,
			vx: 0,
			vy: 0,
			drag: 0,
			id: null as number | null,
			sx: 0,
			sy: 0,
			onDisc: false,
		},
		wave = { x: 0, y: 0, at: -5000 },
		trail: number[][] = [];
	const localCanvas = (n: number) => {
		const a = document.createElement('canvas');
		a.width = a.height = n;
		return a;
	};
	const photo = localCanvas(370),
		pg = photo.getContext('2d')!,
		pimg = pg.createImageData(370, 370),
		raw = new Uint8Array(370 * 370);
	const encoded = Uint8Array.from(atob(faceCode), (c) => c.charCodeAt(0));
	for (let i = 0, y = 0; y < 370; y++)
		while (i < encoded.length) {
			let x = encoded[i++] * 256 + encoded[i++];
			if (x === 65535) break;
			const len = encoded[i++] * 256 + encoded[i++];
			raw.set(encoded.subarray(i, i + len), y * 370 + x);
			i += len;
		}
	for (let i = 0; i < raw.length; i++) {
		const c = raw[i];
		pimg.data.set([c, c, c, c ? 255 : 0], i * 4);
	}
	pg.putImageData(pimg, 0, 0);
	// Each row stores (start, length, grayscale pixels) runs terminated by 0xffff.
	const face: Target[] = [];
	for (let y = 2, row = 0; y < 369; y += 2.6, row++)
		for (let x = 1 + (row % 2) * 1.3; x < 369; x += 2.6) {
			const u = x + (rand() - 0.5) * 0.74,
				v = y + (rand() - 0.5) * 0.74;
			const value = raw[Math.floor(v) * 370 + Math.floor(u)] / 255;
			if (value > 0) {
				const z = Math.min(1, value * 1.26),
					a = clamp(0.2 + 0.92 * Math.pow(z, 0.73));
				face.push([u / 370 - 0.5, v / 370 - 0.5, a, 0.00128 + 0.003 * Math.sqrt(z), 0.1 + 0.8 * z]);
			}
		}
	function shuffle(t: Target[]) {
		for (let i = t.length - 1; i > 0; i--) {
			const j = Math.floor((i + 1) * rand());
			[t[i], t[j]] = [t[j], t[i]];
		}
		return t;
	}
	shuffle(face);
	const silhouettes: Record<string, Target[]> = {};
	function rasterize(k: string, im: HTMLImageElement | null, label: string) {
		const n = 154,
			b = localCanvas(n),
			ctx = b.getContext('2d', { willReadFrequently: true })!,
			out: Target[] = [];
		if (im) {
			const h = im.naturalHeight || 1,
				w = im.naturalWidth || 1,
				f = 148 / Math.max(w, h);
			ctx.drawImage(im, (n - w * f) / 2, (n - h * f) / 2, w * f, h * f);
		} else {
			ctx.fillStyle = 'white';
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			ctx.font = 'bold ' + Math.floor(154 / Math.max(1, label.length * 0.63)) + 'px Arial';
			ctx.fillText(label, n / 2, n / 2);
		}
		const image = ctx.getImageData(0, 0, n, n).data;
		for (let y = 0; y < n; y += 2)
			for (let x = 0; x < n; x += 2) {
				let a = image[(x + y * n) * 4 + 3] / 255;
				if (a < 0.32) continue;
				let edge =
					!image[(x + 2 + y * n) * 4 + 3] ||
					!image[(x + (y + 2) * n) * 4 + 3] ||
					!image[(x + (y - 2) * n) * 4 + 3] ||
					!image[(x - 2 + y * n) * 4 + 3];
				out.push([
					(x - 77) / 154,
					(y - 77) / 154,
					edge ? 0.97 : 0.64 + rand() * 0.35,
					edge ? 0.0075 : 0.0056,
					rand() * 0.6 + 0.3,
				]);
			}
		if (out.length > 12) silhouettes[k] = shuffle(out);
	}
	function loadSkills() {
		tech.forEach(([name, , k]) => {
			let im = new Image();
			im.onload = () => {
				try {
					rasterize(k, im, name);
					if (scene === 2 && tech[active][2] === k) target(false);
				} catch {}
			};
			im.src = iconURL(k);
		});
	}
	function project(id: number): Shape {
		let out: Target[] = [],
			lines: Link[] = [],
			lights: Pulse[] = [];
		function curve(fn: (t: number) => XY, n: number, a = 1, r = 0.0038, depth = 0.8, flow = 0) {
			const start = out.length;
			for (let i = 0; i <= n; i++) {
				const p = fn(i / n);
				out.push([p[0], p[1], a * (0.65 + 0.35 * rand()), r, depth]);
				if (i) lines.push([start + i - 1, start + i, a * 0.45]);
			}
			if (flow) lights.push([start, n, flow]);
		}
		function line(x: number, y: number, x1: number, y1: number, a = 1, z = 0.6, f = 0) {
			curve(
				(t) => [mix(x, x1, t), mix(y, y1, t)],
				Math.ceil(hyp(x - x1, y - y1) * 115),
				a,
				0.0038,
				z,
				f,
			);
		}
		function shape(points: XY[], a = 1, z = 0.6) {
			for (let i = 1; i < points.length; i++) line(...points[i - 1], ...points[i], a, z);
		}
		function oval(
			x: number,
			y: number,
			w: number,
			h: number,
			a = 1,
			z = 0.7,
			start = 0,
			end = TAU,
			f = 0,
		) {
			curve(
				(t) => [x + cos(mix(start, end, t)) * w, y + sin(mix(start, end, t)) * h],
				Math.max(14, Math.round((end - start) * Math.max(w, h) * 130)),
				a,
				0.004,
				z,
				f,
			);
		}
		if (id === 0) {
			for (let i = 2; i >= 0; i--) {
				const x = -0.36 + i * 0.085,
					y = -0.253 - i * 0.084,
					w = 0.56,
					h = 0.66,
					z = 1 - 0.38 * i;
				if (!i)
					shape(
						[
							[x, y],
							[x + w, y],
							[x + w, y + h],
							[x, y + h],
							[x, y],
						],
						1,
						z,
					);
				else
					shape(
						[
							[x, y + 0.082],
							[x, y],
							[x + w, y],
							[x + w, y + h],
							[x + w - 0.082, y + h],
						],
						1 - i * 0.25,
						z,
					);
				line(i ? x + w - 0.082 : x, y + 0.12, x + w, y + 0.12, 0.8, z);
				for (let j = 0; j < 4; j++) {
					const l = x + 0.08 + j * 0.13;
					line(l, y - 0.033, l, y + 0.035, 1 - i * 0.22, z);
				}
				if (i === 0)
					for (let j = 0; j < 3; j++) {
						const yy = y + 0.245 + j * 0.14;
						shape(
							[
								[x + 0.077, yy],
								[x + 0.111, yy + 0.03],
								[x + 0.164, yy - 0.043],
							],
							1,
							z,
						);
						line(x + 0.225, yy, x + 0.476 - j * 0.04, yy, 0.84, z, 1.8);
					}
			}
		} else if (id === 1) {
			const nodes = [
				[-0.3, -0.16, 0.12],
				[-0.29, 0.21, 0.096],
				[0.29, -0.24, 0.083],
				[0.34, 0.14, 0.11],
				[0.02, 0.32, 0.072],
				[-0.044, -0.37, 0.064],
				[0.015, -0.022, 0.105],
			];
			for (let [i, j] of [
				[0, 1],
				[0, 5],
				[1, 4],
				[3, 4],
				[3, 2],
				[2, 5],
				[0, 6],
				[1, 6],
				[2, 6],
				[3, 6],
				[4, 6],
				[5, 6],
			]) {
				let [x, y, r] = nodes[i],
					[u, v, s] = nodes[j],
					d = hyp(u - x, v - y);
				line(
					mix(x, u, r / d),
					mix(y, v, r / d),
					mix(u, x, s / d),
					mix(v, y, s / d),
					i === 0 || j === 6 ? 0.88 : 0.46,
					0.5,
					j === 6 ? 1.05 + rand() : 0,
				);
			}
			nodes.forEach(([x, y, r], i) => {
				oval(x, y, r, r, 1, 0.7);
				oval(x, y, r * 0.89, r * 0.89, 0.4, 0.8);
				for (let j = 0; j < 4; j++) oval(x, y, r * cos((j + 1) * 0.32), r, 0.26, 0.45);
				for (let j = 0; j < 90; j++) {
					const t = rand() * TAU,
						d = rand() * r * 0.9;
					out.push([x + cos(t) * d, y + sin(t) * d, 0.35 + 0.62 * rand(), 0.0035, rand()]);
				}
			});
		} else if (id === 2) {
			for (const [x, y] of [
				[-0.32, -0.114],
				[0.32, 0.114],
			]) {
				oval(x, y - 0.157, 0.146, 0.062);
				for (let i = 0; i < 3; i++) oval(x, y - 0.05 + i * 0.103, 0.146, 0.062, 0.9, 0.7, 0, Math.PI);
				for (let sign of [-1, 1]) line(x + 0.146 * sign, y - 0.157, x + 0.146 * sign, y + 0.157);
			}
			for (let j = -1; j <= 1; j++)
				curve(
					(t) => [-0.174 + t * 0.348, -0.114 + ease(t) * 0.228 + j * 0.065],
					65,
					0.66,
					0.0035,
					0.75,
					1.6 + j * 0.32,
				);
		} else {
			shape(
				[
					[-0.442, -0.24],
					[0.252, -0.24],
					[0.252, 0.229],
					[-0.442, 0.229],
					[-0.442, -0.24],
				],
				0.8,
				0.2,
			);
			shape(
				[
					[-0.4, 0.182],
					[-0.18, -0.076],
					[0.04, 0.182],
					[-0.4, 0.182],
				],
				0.94,
				0.45,
			);
			shape(
				[
					[-0.086, 0.038],
					[0.014, -0.06],
					[0.104, 0.06],
				],
				0.63,
				0.45,
			);
			oval(-0.298, -0.115, 0.043, 0.043);
			shape(
				[
					[0.098, -0.335],
					[0.43, -0.335],
					[0.43, 0.335],
					[0.098, 0.335],
					[0.098, -0.335],
				],
				1,
				1,
			);
			line(0.098, -0.247, 0.43, -0.247, 1, 1);
			line(0.098, 0.221, 0.43, 0.221, 1, 1);
			oval(0.264, 0.279, 0.023, 0.023, 1, 1);
			const a: XY = [0.167, -0.074],
				b: XY = [0.264, -0.132],
				c: XY = [0.364, -0.074],
				d: XY = [0.264, -0.012];
			shape([a, b, c, d, a], 1, 1);
			for (let [x, y] of [a, c, d]) line(x, y, x, y + 0.124, 1, 1);
			shape(
				[
					[0.167, 0.05],
					[0.264, 0.112],
					[0.364, 0.05],
				],
				1,
				1,
			);
		}
		return [out, lines, lights];
	}
	function atlas(key: string): Shape {
		const base = maps[key],
			out: Target[] = [],
			lines: Link[] = [],
			lights: Pulse[] = [];
		base.forEach(([x, y], i) => {
			const [u, v] = base[(i + 1) % base.length],
				d = hyp(x - u, y - v);
			out.push([
				x / 1000,
				y / 1000,
				0.7 + rand() * 0.3,
				i % 9 === 0 ? 0.0063 : 0.004,
				0.35 + rand() * 0.55,
			]);
			if (d < 46) lines.push([i, (i + 1) % base.length, 0.68]);
		});
		for (let layer = 1; layer <= 3; layer++)
			for (let i = 0; i < base.length; i++) {
				let [x, y] = base[i],
					f = (1 + 0.046 * layer) / 1000;
				out.push([x * f, y * f, 0.28 / layer, 0.0029, 0.2 / layer]);
			}
		return [out, lines, lights];
	}
	const geo = cities.map((a) => atlas(a[3])),
		cases = work.map((a, i) => project(i));

	const list = () => [[], cities, tech, work][scene];
	function point(x: number, y: number, r: number, a: number, z: number) {
		return {
			x,
			y,
			ax: x,
			ay: y,
			bx: x,
			by: y,
			ox: x,
			oy: y,
			dx: 0,
			dy: 0,
			vx: 0,
			vy: 0,
			r,
			ra: r,
			rb: r,
			a,
			aa: a,
			ab: a,
			z,
			phase: rand(),
			depth: rand(),
			u: rand(),
			v: rand(),
			turn: rand() - 0.5,
		};
	}
	// Retarget the existing particles, keeping their current positions through interruptions.
	function target(first: boolean) {
		const t = clock();
		switched = t;
		if (!scene) {
			dest = face;
			joins = [];
			fx = [];
			S = D * 0.991;
		}
		if (scene === 1) {
			[dest, joins, fx] = geo[active];
			S = D * 0.9;
		}
		if (scene === 2) {
			const [name, , k] = tech[active];
			if (!silhouettes[k]) rasterize(k, null, name);
			dest = silhouettes[k] || face;
			joins = [];
			fx = [];
			S = D * 0.72;
		}
		if (scene === 3) {
			[dest, joins, fx] = cases[active];
			S = D;
		}
		if (!particles.length)
			for (let i = 0; i < face.length; i++) {
				const angle = rand() * TAU,
					rad = Math.pow(rand(), 0.88) * W * 0.65;
				particles.push(point(X + cos(angle) * rad, Y + sin(angle) * rad, 0.45, 0.25, 0));
			}
		particles.forEach((p, i) => {
			const b = dest[i];
			p.ax = p.ox;
			p.ay = p.oy;
			p.ra = p.r;
			p.aa = p.a;
			if (b) {
				p.bx = X + b[0] * S;
				p.by = Y + b[1] * S;
				p.ab = b[2];
				p.rb = b[3] * S;
				p.z = b[4];
			} else {
				p.bx = p.u * W;
				p.by = p.v * H;
				p.ab = i % 16 ? 0 : 0.08 + p.phase * 0.25;
				p.rb = 0.32 + p.depth * 0.48;
				p.z = 0.16;
			}
			if (low || (!first && W === 0)) {
				p.ox = p.x = p.ax = p.bx;
				p.oy = p.y = p.ay = p.by;
				p.a = p.aa = p.ab;
				p.r = p.ra = p.rb;
			}
		});
		root.dataset.shape = scene === 0 ? 'portrait' : list()[active][0];
	}
	function button(
		container: Element,
		label: string,
		title: string,
		onclick: () => void,
		pressed?: boolean,
	) {
		let b = document.createElement('button');
		b.type = 'button';
		b.textContent = label;
		b.setAttribute('aria-label', title);
		b.onclick = onclick;
		if (pressed !== undefined) b.setAttribute('aria-pressed', String(pressed));
		container.appendChild(b);
		return b;
	}
	function layout() {
		small = W < 630;
		state.compact = String(small);
		msc = clamp(W / 1280, 0.64, 1.2);
		const ps = small || scene === 0 || scene === 2;
		D = small
			? scene !== 1 && scene !== 3
				? Math.min(W * 0.65, 217)
				: Math.min(W * 0.74, 235)
			: ps
				? Math.min(Math.max(W * 0.205, 184), H * 0.416, 318)
				: Math.min(W * 0.327, H * 0.62, 468);
		X = ps ? W * 0.5 : W * 0.766;
		Y = small ? 207 + clamp((H - 640) * 0.4, 0, 170) : H * 0.5;
		let mx = ps ? X + D / 2 - 1 : W * 0.431,
			mw = Math.min(150, Math.max(90, W * 0.09));
		for (let [k, v] of Object.entries({
			cx: X,
			cy: Y,
			d: D,
			mx,
			mw,
			lt: W * (small ? 0.1 : 0.086),
			unit: msc,
		}))
			root.style.setProperty('--' + k, v + 'px');
		if (!small && scene === 2) {
			const step = 0.328;
			Array.from(wheel.querySelectorAll('button')).forEach((el, i) => {
				const a = i * step,
					d = D * 0.5 + Math.max(17, D * 0.1);
				el.style.left = X - d * cos(a) + 'px';
				el.style.top = Y + d * sin(a) + 'px';
				el.style.transform = 'translate(-100%,-50%) rotate(' + -a + 'rad)';
			});
		}
	}
	function updateHint() {
		hint.textContent = low
			? scene === 0
				? 'Tap to switch portraits'
				: 'Tap to explore'
			: scene === 0
				? showPhoto
					? 'Tap to return to points'
					: small
						? 'Drag or tap the portrait'
						: 'Move through the portrait · hold to pull'
				: scene === 1
					? small
						? 'Tap to travel'
						: 'Scroll through my map'
					: scene === 2
						? small
							? 'Tap to spin'
							: 'Scroll to spin the wheel'
						: small
							? 'Tap for the next project'
							: 'Scroll to explore projects';
	}
	function ui() {
		state.scene = menu[scene].textContent!;
		menu.forEach((b, i) => b.setAttribute('aria-pressed', String(scene === i)));
		hello.hidden = !!scene;
		info.hidden = scene === 0 || scene === 2;
		wheel.hidden = scene !== 2 || small;
		dial.hidden = scene !== 2;
		hit.setAttribute(
			'aria-label',
			['Switch between portrait and points', 'Next city', 'Next skill', 'Next project'][scene],
		);
		if (scene) {
			const items = list(),
				[name, category, copy] = items[active],
				panel = scene === 2 ? dial : info;
			panel.querySelector('.meta')!.textContent = category;
			if (scene !== 2) {
				q('.name').textContent = name;
				q('.copy').textContent = copy;
			}
			const strip = panel.querySelector('.picks')!;
			strip.replaceChildren();
			button(strip, '‹', 'Previous ' + ['', 'city', 'skill', 'project'][scene], () => step(-1, 'prev'));
			if (scene === 2) {
				let s = document.createElement('span');
				s.textContent = name;
				s.setAttribute('aria-live', 'polite');
				strip.appendChild(s);
				wheel.replaceChildren();
				for (let j = -2; j <= 2; j++) {
					let k = (active + j + tech.length) % tech.length;
					button(wheel, tech[k][0], tech[k][0], () => change(2, k, 'wheel'), j === 0);
				}
			} else
				items.forEach(([n], k) => {
					button(strip, '', n, () => change(scene, k, 'pick'), k === active).className = 'step';
				});
			button(strip, '›', 'Next ' + ['', 'city', 'skill', 'project'][scene], () => step(1, 'next'));
		}
		layout();
		updateHint();
	}
	function change(n: number, k?: number, focus?: string) {
		const prior = scene,
			old = index[n];
		scene = n;
		if (k !== undefined) index[n] = k;
		active = index[n];
		showPhoto = false;
		if (n === 0) typingTime = clock();
		if (n === 2) {
			let delta = active - old;
			if (Math.abs(delta) > 6) delta -= 12 * Math.sign(delta);
			twist += delta * 0.328;
		}
		ui();
		target(false);
		if (focus && n) {
			const strip = (n === 2 ? dial : info).querySelector('.picks')!;
			const b =
				focus === 'wheel'
					? wheel.children[2]
					: focus === 'prev'
						? strip.firstElementChild
						: focus === 'next'
							? strip.lastElementChild
							: strip.children[active + 1];
			if (b instanceof HTMLElement) b.focus({ preventScroll: true });
		}
		if (prior !== scene) scrollSum = 0;
	}
	function step(d: number, focus?: string) {
		if (!scene) {
			showPhoto = !showPhoto;
			updateHint();
			return;
		}
		change(scene, (active + d + list().length) % list().length, focus);
	}
	menu.forEach((b, i) => {
		b.onclick = () => change(i);
	});
	q('.ooa').onclick = () => change(0);
	function locate(e: PointerEvent) {
		const r = root.getBoundingClientRect(),
			x = e.clientX - r.left,
			y = e.clientY - r.top;
		const m = mouse;
		m.vx = m.in ? clamp(x - m.x, -22, 22) : 0;
		m.vy = m.in ? clamp(y - m.y, -22, 22) : 0;
		m.in = true;
		m.x = x;
		m.y = y;
		if (m.down) m.drag = Math.max(m.drag, hyp(x - m.sx, y - m.sy));
		trail.push([x, y, clock()]);
		if (trail.length > 32) trail.shift();
	}
	root.addEventListener('pointermove', (e) => {
		if (mouse.id === null || mouse.id === e.pointerId) locate(e);
	});
	root.addEventListener('pointerdown', (e) => {
		if (
			e.button !== 0 ||
			mouse.down ||
			(e.target instanceof Element && e.target.closest('a,button') && e.target !== hit)
		)
			return;
		locate(e);
		const m = mouse;
		m.sx = m.x;
		m.sy = m.y;
		m.down = true;
		m.drag = 0;
		m.id = e.pointerId;
		m.at = clock();
		m.onDisc = e.target === hit;
		if (root.setPointerCapture) root.setPointerCapture(e.pointerId);
	});
	function release(e: PointerEvent) {
		if (!mouse.down || e.pointerId !== mouse.id) return;
		let m = mouse;
		const t = clock();
		m.down = false;
		m.id = null;
		if (e.type === 'pointerup') {
			if (m.drag < 8 && t - m.at < 280 && m.onDisc) step(1);
			else if (
				m.drag > 45 &&
				t - m.at < 310 &&
				scene &&
				Math.abs(m.x - m.sx) > Math.abs(m.y - m.sy) * 1.6
			)
				step(m.x < m.sx ? 1 : -1);
			wave = { x: m.x, y: m.y, at: t };
		}
		if (e.pointerType !== 'mouse') m.in = false;
	}
	for (const event of ['pointerup', 'lostpointercapture', 'pointercancel'] as const)
		root.addEventListener(event, release);
	root.addEventListener('pointerleave', () => {
		if (!mouse.down) mouse.in = false;
	});
	hit.onclick = (e) => {
		if (e.detail === 0) step(1);
	};
	root.addEventListener('keydown', (e) => {
		if (e.key === 'Escape') {
			change(0);
			menu[0].focus();
			return;
		}
		if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
		e.preventDefault();
		const d = e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 1;
		if (menu.some((b) => b === e.target) || !scene) {
			change((scene + d + 4) % 4);
			menu[scene].focus({ preventScroll: true });
		} else step(d, e.target === hit ? undefined : d > 0 ? 'next' : 'prev');
	});
	root.addEventListener(
		'wheel',
		(e) => {
			if (!scene || e.ctrlKey || e.metaKey) return;
			if (
				hyp(mouse.x - X, mouse.y - Y) > D * 0.72 &&
				e.target !== hit &&
				!(e.target instanceof Node && wheel.contains(e.target))
			)
				return;
			if (e.cancelable) e.preventDefault();
			const t = clock();
			if (t - lastScroll < 360) return;
			scrollSum += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
			if (Math.abs(scrollSum) > 18 || e.deltaMode) {
				step(Math.sign(scrollSum) || 1);
				scrollSum = 0;
				lastScroll = t;
			}
		},
		{ passive: false },
	);
	function resize() {
		const newW = root.clientWidth;
		if (newW < 2) return;
		small = newW < 630;
		state.compact = String(small);
		const nextH = root.clientHeight;
		if (newW === W && nextH === H && particles.length) return;
		const first = !particles.length;
		W = newW;
		H = nextH;
		p.resizeCanvas(W, H, true);
		ui();
		target(first);
		// Keep the background sparse when a desktop window narrows or a phone rotates.
		const count = Math.ceil(clamp((W * H) / 4900, 53, 220));
		if (sky.length > count) sky.length = count;
		while (sky.length < count)
			sky.push({
				px: 0,
				py: 0,
				x: rand(),
				y: rand(),
				r: 0.55 + rand() * 1.2,
				s: rand() * 8,
				angle: rand() * TAU,
			});
		if (!flier.length)
			for (let i = 0; i < 3; i++) flier.push([0.08 + 0.17 * i, 0.24 + 0.56 * rand(), rand() * TAU]);
	}
	function type(t: number) {
		if (scene) return;
		const period = 3550,
			p = low ? 0 : (t - typingTime) / period,
			n = Math.floor(p) % intro.length,
			cur = intro[n],
			next = intro[(n + 1) % intro.length],
			s = p % 1;
		let l = 0;
		while (cur[l] === next[l] && l < cur.length) l++;
		const str =
			s < 0.65
				? cur
				: s < 0.8
					? cur.slice(0, Math.round(mix(cur.length, l, (s - 0.65) / 0.15)))
					: next.slice(0, Math.round(mix(l, next.length, (s - 0.8) / 0.2)));
		if (hello.textContent !== str) hello.textContent = str;
	}

	function circle(g: Context, x: number, y: number, r: number, a: number, outline = false) {
		if (a <= 0 || r <= 0) return;
		g.globalAlpha = clamp(a);
		g.beginPath();
		g.arc(x, y, r, 0, TAU);
		outline ? g.stroke() : g.fill();
	}
	function segment(g: Context, x: number, y: number, u: number, v: number, a: number) {
		g.globalAlpha = clamp(a);
		g.beginPath();
		g.moveTo(x, y);
		g.lineTo(u, v);
		g.stroke();
	}
	function background(g: Context, t: number, dt: number) {
		const m = mouse;
		g.lineWidth = 0.8;
		const tick = low ? 0 : t * 0.00019;
		for (let j = 0; j < sky.length; j++) {
			const s = sky[j];
			if (!low) {
				const n = p.noise(s.s, t * 0.000065) * TAU;
				s.x = (s.x + dt * 0.00023 * cos(n + s.angle) + 1) % 1;
				s.y = (s.y + dt * 0.00042 * sin(n + s.angle) + 1) % 1;
			}
			s.px = s.x * W;
			s.py = s.y * H;
			let d = m.in ? hyp(m.x - s.px, m.y - s.py) : 999;
			if (d < 125) segment(g, s.px, s.py, m.x, m.y, 0.38 * (1 - d / 125));
			circle(g, s.px, s.py, s.r, 0.33 + 0.19 * sin(tick * 2 + s.s) + 0.42 * clamp(1 - d / 100));
			for (let k = 0; k < j; k++) {
				const p = sky[k],
					x = s.px - p.px,
					y = s.py - p.py,
					rr = x * x + y * y;
				if (rr < 11100) segment(g, s.px, s.py, p.px, p.py, 0.145 * (1 - rr / 11100));
			}
		}
		const beacons = flier.map(([x, y, z], i) => [
			(x + sin(tick * 0.9 + z) * 0.072) * W,
			(y + cos(tick + z * 3) * 0.13) * H,
		]);
		if (m.in) beacons.push([m.x, m.y]);
		g.lineWidth = 0.7;
		g.beginPath();
		function grid(x: number, y: number, w: number, h: number, level: number) {
			let inside = false;
			for (let [a, b] of beacons)
				if (x <= a && a < x + w && y <= b && b < y + h) {
					inside = true;
					break;
				}
			if (level > 5 || w < 18 || (level > 1 && !inside)) return;
			const u = w / 2,
				v = h / 2;
			g.moveTo(x + u, y);
			g.lineTo(x + u, y + h);
			g.moveTo(x, y + v);
			g.lineTo(x + w, y + v);
			grid(x, y, u, v, level + 1);
			grid(x + u, y, u, v, level + 1);
			grid(x, y + v, u, v, level + 1);
			grid(x + u, y + v, u, v, level + 1);
		}
		grid(0, 0, W, H, 0);
		g.globalAlpha = 0.064;
		g.stroke();
		for (let j = 0; j < 3; j++) {
			const [x, y] = beacons[j],
				r = 5.4 * msc;
			let a = hyp(x - X, y - Y) < D * 0.56 ? 0.08 : 1;
			if (!scene && Math.abs(y - Y) < 65 && x < W / 2) a *= 0.12;
			if (scene === 1 || scene === 3) a *= 0.22;
			circle(g, x, y, r, a);
		}
		if (!low && m.in) {
			trail = trail.filter((p) => t - p[2] < 480);
			for (let i = 1; i < trail.length; i++) {
				const [x, y, at] = trail[i];
				const [px, py] = trail[i - 1];
				if (hyp(x - px, y - py) < 100) segment(g, px, py, x, y, 0.48 * (1 - (t - at) / 480));
			}
		}
	}
	// A pointer repels points. A long press adds a rotating four-arm attractor.
	// The restoring spring and a radial wave take over when the pointer lifts.
	function physics(t: number, dt: number) {
		const m = mouse,
			anim = low ? 0 : t * 0.001,
			f = low ? 1 : clamp((t - switched) / 1050),
			first = switched - born < 120;
		const force = m.in && !low,
			down = m.down && force;
		const radius = Math.max(28, D * (scene === 0 ? 0.155 : 0.2)),
			rr = radius * radius;
		const elapsed = t - wave.at,
			burst = elapsed < 720 && !low,
			rad = elapsed * 0.64;
		const px = force ? clamp((m.x - X) / (D * 0.65), -1, 1) : 0,
			py = force ? clamp((m.y - Y) / (D * 0.65), -1, 1) : 0;
		const reach = down ? clamp((t - m.at) / 510) : 0;
		const spring = Math.pow(0.78, dt),
			eclipse = D * 0.026;
		const sway = low ? 0 : sin(anim * 1.15) * 0.44;
		const focusX = px * eclipse,
			focusY = py * eclipse;
		const tilt = sin(anim * 0.52),
			j1 = cos(anim * 0.74);
		for (let i = 0; i < particles.length; i++) {
			const p = particles[i],
				main = i < dest.length;
			if (!main && f >= 1 && !p.ab) {
				p.a = 0;
				p.ox = p.bx;
				p.oy = p.by;
				p.dx = p.dy = p.vx = p.vy = 0;
				continue;
			}
			if (f < 1) {
				let u = ease(clamp((f - 0.19 * p.phase) / 0.81)),
					v = u * (1 - u) * 4;
				const bend = v * p.turn * Math.min(W * 0.46, 280);
				p.ox = mix(p.ax, p.bx, u) + bend * (p.depth - 0.5) * 2;
				p.oy = mix(p.ay, p.by, u) + bend;
				p.r = mix(p.ra, p.rb, u) + v * 0.15;
				p.a = mix(p.aa, p.ab, u) + (first ? 0 : v * 0.13);
			} else {
				p.ox = p.bx;
				p.oy = p.by;
				p.a = p.ab;
				p.r = p.rb;
			}
			let x = p.ox,
				y = p.oy;
			if (main && !low) {
				const z = p.z - 0.32;
				x += z * focusX + sway * (p.phase - 0.5);
				y += z * focusY + sway * (p.depth - 0.5);
				if (scene === 3) {
					x += z * tilt * 8;
					y += z * j1 * 7;
				}
				if (scene === 1 && i >= maps[cities[active][3]].length) {
					x += tilt * (y - Y) * 0.012;
					y += j1 * (x - X) * 0.014;
				}
				if (scene === 2) {
					const a = p.ox - X,
						b = p.oy - Y;
					x += a * (cos(spin) - 1) - b * sin(spin);
					y += b * (cos(spin) - 1) + a * sin(spin);
				}
			}
			let ax = -0.056 * p.dx,
				ay = -0.056 * p.dy;
			if (force) {
				const dx = x + p.dx - m.x,
					dy = y + p.dy - m.y,
					d2 = dx * dx + dy * dy;
				if (down) {
					const range = D * (0.5 + reach * 2) + 40;
					if (d2 < range * range) {
						const d = Math.sqrt(d2) + 0.1;
						const power = (1 - d / range) * (0.25 + 0.75 * reach);
						const velocity = 0.076 * power;
						ax += (-dx + dy * 0.91) * velocity;
						ay += (-dy - dx * 0.91) * velocity;
						const curl = ease(clamp((t - m.at - 165) / 640)) * clamp((range - d) / (0.43 * range));
						if (curl && main) {
							const radius = 0.43 * D * (0.035 + 0.965 * p.phase ** 1.2);
							const angle =
								(TAU * (i % 4)) / 4 +
								6.7 * p.phase -
								anim * (2.45 - 1.23 * p.phase) +
								p.turn * (0.18 + 1.08 * p.depth);
							const u = cos(angle) * radius,
								v = sin(angle) * radius;
							ax = mix(ax, (u - dx) * 0.066, curl);
							ay = mix(ay, (v - dy) * 0.066, curl);
						}
					}
				} else if (d2 < rr) {
					const d = Math.sqrt(d2) + 0.5,
						amount = 1 - d / radius;
					const power = amount * amount * 4.25;
					ax += (dx / d) * power + m.vx * 0.044 * amount;
					ay += (dy / d) * power + m.vy * 0.044 * amount;
				}
			}
			if (burst) {
				const dx = x - wave.x,
					dy = y - wave.y,
					d = Math.sqrt(dx * dx + dy * dy) + 0.01;
				const h = Math.abs(d - rad);
				if (h < 32) {
					let shock = 3.05 * (1 - h / 32) * (1 - elapsed / 720);
					ax += (dx / d) * shock;
					ay += (dy / d) * shock;
				}
			}
			p.vx = (p.vx + ax * dt) * spring;
			p.vy = (p.vy + ay * dt) * spring;
			p.dx += p.vx * dt;
			p.dy += p.vy * dt;
			p.x = x + p.dx;
			p.y = y + p.dy;
		}
		m.vx *= 0.7;
		m.vy *= 0.7;
	}
	function render(g: Context, t: number) {
		const dt = clamp((t - last) / 16.667, 0.18, 1.7);
		last = t;
		if (!W || !H) return;
		type(t);
		const m = mouse;
		if (t - lastXY > 40) {
			lastXY = t;
			const x = m.in ? m.x : X,
				y = m.in ? m.y : Y;
			const pretty = (v: number) => String(Math.round(v)).padStart(3, '0');
			if (!scene && m.in && hyp(x - X, y - Y) < D / 2) {
				const a = clamp((x - X) / S + 0.5),
					b = clamp((y - Y) / S + 0.5);
				readout.textContent = 'face  x ' + pretty(a * 369) + '  y ' + pretty(b * 369);
			} else readout.textContent = 'x ' + pretty(x) + '   y ' + pretty(y);
		}
		if (showPhoto && m.down && (t - m.at > 205 || m.drag > 12)) {
			showPhoto = false;
			updateHint();
		}
		film = mix(film, showPhoto && scene === 0 ? 1 : 0, low ? 1 : 0.16 * dt);
		mode = mix(mode, scene === 0 || scene === 2 ? 1 : 0, low ? 1 : 0.17 * dt);
		show = mix(show, scene === 2 ? 1 : 0, low ? 1 : 0.15 * dt);
		spin = low ? 0 : spin * 0.85 + twist * 0.14;
		twist = low ? 0 : twist * 0.86;
		g.globalAlpha = 1;
		g.fillStyle = '#101016';
		g.fillRect(0, 0, W, H);
		g.fillStyle = '#fff';
		g.strokeStyle = '#fff';
		background(g, t, dt);
		physics(t, dt);
		const done = low ? 1 : ease(clamp((t - switched - 520) / 540));
		if (mode > 0.01 && (scene === 0 || scene === 2)) {
			g.fillStyle = '#101016';
			circle(g, X, Y, D / 2, mode);
			g.fillStyle = '#fff';
			g.lineWidth = 1.9;
			circle(g, X, Y, D / 2, mode, true);
			if (show > 0.02) {
				g.lineWidth = 1;
				for (let i = 0; i < 120; i++) {
					const a = (TAU * i) / 120 + twist,
						r = D / 2 + 5,
						l = r + (i % 10 === 0 ? 11 : 4);
					segment(
						g,
						X + cos(a) * r,
						Y + sin(a) * r,
						X + cos(a) * l,
						Y + sin(a) * l,
						show * (i % 10 === 0 ? 0.84 : 0.42),
					);
				}
			}
		}
		if (done > 0 && joins.length) {
			g.lineWidth = 0.85;
			for (let j = 0; j < joins.length; j++) {
				const [a, b, k] = joins[j],
					p = particles[a],
					q = particles[b],
					dx = p.x - q.x,
					dy = p.y - q.y;
				if (dx * dx + dy * dy < 784) segment(g, p.x, p.y, q.x, q.y, k * done);
			}
		}
		const fade = 1 - film,
			crisp = scene === 0 && done > 0.15;
		for (let i = 0; i < particles.length; i++) {
			const p = particles[i];
			if (p.a < 0.017) continue;
			g.globalAlpha = clamp(p.a * fade);
			if (p.r < 1.08 || crisp) g.fillRect(p.x - p.r * 0.92, p.y - p.r * 0.92, p.r * 1.84, p.r * 1.84);
			else {
				g.beginPath();
				g.arc(p.x, p.y, p.r, 0, TAU);
				g.fill();
			}
		}
		if (film > 0.005 && scene === 0) {
			g.save();
			g.globalAlpha = film;
			g.beginPath();
			g.arc(X, Y, D / 2 - 1.2, 0, TAU);
			g.clip();
			g.drawImage(photo, X - D / 2, Y - D / 2, D, D);
			g.restore();
		}
		if (done > 0.01) {
			for (let [start, n, speed] of fx) {
				const k = low ? 0.6 : (t * 0.00036 * speed) % 1;
				for (let j = 0; j < 8; j++) {
					let a = particles[start + Math.floor(k * n) - j];
					if (a && k * n >= j) circle(g, a.x, a.y, 3.1 - j * 0.33, (1 - j * 0.12) * done);
				}
			}
			if (scene === 1) {
				let count = maps[cities[active][3]].length;
				const now = low ? 0 : Math.floor((((t - switched) * 0.000145) % 1) * count);
				const a = particles[now];
				circle(g, a.x, a.y, 3.4, done);
				g.lineWidth = 1;
				circle(g, a.x, a.y, 9, done * 0.75, true);
			}
		}
		if (m.in) {
			const on = hyp(m.x - X, m.y - Y) < D * 0.63;
			if (on && film < 0.5) {
				g.lineWidth = 0.75;
				let near = 0;
				for (let i = 0; i < dest.length && near < 11; i += scene === 0 ? 8 : 2) {
					const p = particles[i],
						dx = m.x - p.x,
						dy = m.y - p.y,
						d = dx * dx + dy * dy;
					if (d > 280 && d < 2350) {
						segment(g, m.x, m.y, p.x, p.y, 0.26 * (1 - d / 2450));
						near++;
					}
				}
			}
			if (on || m.down) {
				g.lineWidth = 0.9;
				circle(g, m.x, m.y, 2, 1);
				circle(g, m.x, m.y, m.down ? 16 : 8, 0.64, true);
				if (m.down) {
					segment(g, m.x, 0, m.x, H, 0.13);
					segment(g, 0, m.y, W, m.y, 0.13);
				}
			}
		}
		g.globalAlpha = 1;
	}

	const observer = new ResizeObserver(resize);
	p.setup = () => {
		p.pixelDensity(Math.min(2, window.devicePixelRatio || 1));
		p.createCanvas(1, 1).parent(plane);
		p.frameRate(low ? 15 : 60);
		loadSkills();
		resize();
		observer.observe(root);
	};
	p.draw = () => {
		if (!document.hidden) render(p.drawingContext, clock());
	};
	return () => {
		observer.disconnect();
		p.remove();
	};
}
