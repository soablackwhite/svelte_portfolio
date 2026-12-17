<script lang="ts">
	import { onDestroy } from 'svelte';
	import P5 from 'p5-svelte';
	import { mountConstellations } from '$lib/constellations/sketch';
	import '$lib/constellations/portfolio.css';
	let root: HTMLElement;
	let dispose: (() => void) | undefined;
	onDestroy(() => dispose?.());
</script>

<svelte:head>
	<title>Omar Ould Ali</title>
	<meta
		name="description"
		content="Omar Ould Ali’s interactive portfolio. Explore my work, the tools I use and the places I’ve lived through a moving portrait."
	/>
	<meta name="theme-color" content="#101016" />
	<link
		rel="preload"
		href="/constellations/montserrat-regular.woff"
		as="font"
		type="font/woff"
		crossorigin="anonymous"
	/>
</svelte:head>

<main bind:this={root} id="omar-field" data-compact="false">
	<div class="plane" aria-hidden="true">
		<P5
			sketch={(p) => {
				if (root?.isConnected) dispose = mountConstellations(root, p);
			}}
		/>
	</div>
	<div class="cap">
		<button type="button" class="ooa" aria-label="Omar Ould Ali, home"
			><img src="/constellations/logo.svg" alt="" /></button
		>
		<div class="net"></div>
	</div>
	<div class="greeting" aria-label="Hi I'm Omar!">Hi I'm Omar!</div>
	<div class="details" aria-live="polite" hidden>
		<div class="meta"></div>
		<div class="name"></div>
		<div class="copy"></div>
		<div class="picks"></div>
	</div>
	<div class="wheel" hidden></div>
	<div class="dial" hidden>
		<div class="meta"></div>
		<div class="picks"></div>
	</div>
	<button type="button" class="hit" aria-label="Switch between the portrait and its points"></button>
	<nav class="nav4" aria-label="Portfolio">
		<button type="button" aria-pressed="true">home</button><button type="button">about</button><button
			type="button">skills</button
		><button type="button">projects</button>
	</nav>
	<div class="trace"><span class="gesture"></span><span class="xy"></span></div>
</main>
