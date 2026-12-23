<script lang="ts">
	import { onMount } from 'svelte';
	import { GradientText, Magnet, PillNav } from '$lib/components/svelte-bits';

	let activeHref = $state('#beranda');

	const pillStyle = [
		'--pn-surface: rgba(14, 10, 28, 0.74)',
		'--pn-solid: #0e0a1c',
		'--pn-edge: rgba(255, 255, 255, 0.12)',
		'--pn-rim: rgba(255, 255, 255, 0.14)',
		'--pn-shadow: 0 18px 40px -16px rgba(0, 0, 0, 0.85), 0 0 28px -12px rgba(139, 92, 246, 0.35)',
		'--pn-tile: linear-gradient(180deg, rgba(255, 255, 255, 0.07) 0%, rgba(255, 255, 255, 0.02) 100%)',
		'--pn-tile-rim: inset 0 0 0 1px rgba(255, 255, 255, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.12)',
		'--pn-text: rgba(226, 232, 240, 0.8)',
		'--pn-strong: #ffffff',
		'--pn-pill: linear-gradient(135deg, #ff3e00 0%, #ff5c26 48%, #8b5cf6 100%)',
		'--pn-pill-ink: #ffffff',
		'--pn-pill-shadow: 0 8px 24px -6px rgba(255, 62, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.28)',
		'--pn-dot: #00d8ff',
		'--pn-ring: rgba(0, 216, 255, 0.55)',
		'--pn-row-hover: rgba(139, 92, 246, 0.18)'
	].join('; ');

	const navItems = [
		{ label: 'Beranda', href: '#beranda', icon: iconHome },
		{ label: 'Studio', href: '#studio', icon: iconStudio },
		{ label: 'Fitur', href: '#fitur', icon: iconSpark },
		{ label: 'Preset', href: '#preset', icon: iconLayers }
	];

	onMount(() => {
		const sections = navItems
			.map((item) => item.href)
			.filter((href): href is string => Boolean(href))
			.map((href) => document.querySelector(href))
			.filter((el): el is Element => Boolean(el));

		if (!sections.length) return;

		const observer = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					if (entry.isIntersecting && entry.target.id) {
						activeHref = `#${entry.target.id}`;
					}
				}
			},
			{ rootMargin: '-35% 0px -55% 0px', threshold: 0 }
		);

		for (const section of sections) observer.observe(section);
		return () => observer.disconnect();
	});
</script>

{#snippet brandIcon()}
	<svg viewBox="0 0 24 24" fill="none" class="h-5 w-5" aria-hidden="true">
		<rect x="3" y="3" width="18" height="18" rx="6" fill="#ff3e00" />
		<path
			d="M14.5 3.2L20.8 9.5H16.5C15.4 9.5 14.5 8.6 14.5 7.5V3.2Z"
			fill="#ffffff"
			fill-opacity="0.85"
		/>
		<circle cx="9.5" cy="12" r="2.2" fill="#ffffff" />
	</svg>
{/snippet}

{#snippet iconHome()}
	<svg viewBox="0 0 24 24" fill="none" class="h-4 w-4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		<path d="M3 10.5L12 3l9 7.5" />
		<path d="M5 9.5V20a1 1 0 0 0 1 1h4.5v-5.5a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1V21H18a1 1 0 0 0 1-1V9.5" />
	</svg>
{/snippet}

{#snippet iconStudio()}
	<svg viewBox="0 0 24 24" fill="none" class="h-4 w-4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		<rect x="3" y="3" width="18" height="18" rx="5" />
		<path d="M14 3v4a2 2 0 0 0 2 2h5" />
		<circle cx="9.5" cy="12.5" r="2" />
	</svg>
{/snippet}

{#snippet iconSpark()}
	<svg viewBox="0 0 24 24" fill="none" class="h-4 w-4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		<path d="M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6L4.5 10.5l5.6-1.9L12 3z" />
		<path d="M19 3v3m-1.5-1.5h3" />
	</svg>
{/snippet}

{#snippet iconLayers()}
	<svg viewBox="0 0 24 24" fill="none" class="h-4 w-4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		<path d="M12 3l9 4.5-9 4.5-9-4.5L12 3z" />
		<path d="M3 12l9 4.5 9-4.5" />
		<path d="M3 16.5L12 21l9-4.5" />
	</svg>
{/snippet}

<header
	class="sticky top-0 z-50 border-b border-white/10 bg-surface/75 backdrop-blur-xl"
>
	<span
		aria-hidden="true"
		class="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-svelte/40 to-transparent"
	></span>
	<div class="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-3.5">
		<a href="#beranda" class="group flex items-center gap-2.5 no-underline">
			<GradientText
				colors={['#ff3e00', '#00d8ff', '#8b5cf6']}
				animationSpeed={6}
				class="text-xl font-extrabold tracking-tight transition-transform duration-300 group-hover:scale-[1.03]"
			>
				StickCraft
			</GradientText>
			<span
				class="hidden rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 font-mono text-[11px] text-slate-300 transition-all duration-300 group-hover:border-svelte/45 group-hover:bg-svelte/15 group-hover:text-white group-hover:shadow-[0_0_16px_rgba(255,62,0,0.3)] sm:inline-block"
			>
				SvelteKit 2
			</span>
		</a>

		<PillNav
			logo={brandIcon}
			logoAlt="StickCraft"
			logoHref="#beranda"
			items={navItems}
			{activeHref}
			onItemClick={(item) => {
				if (item.href) activeHref = item.href;
			}}
			theme="dark"
			layout="split"
			surface="glass"
			itemStyle="pill"
			hoverEffect="fill"
			indicator="pill"
			size="md"
			collapse="auto"
			ariaLabel="Navigasi Utama"
			class="stickcraft-nav"
			style={pillStyle}
		/>

		<div class="hidden md:block">
			<Magnet padding={36} magnetStrength={1.8} scale={1.04}>
				<a
					href="#studio"
					class="group relative inline-flex items-center gap-1.5 overflow-hidden rounded-full bg-gradient-to-r from-svelte via-[#ff5c26] to-violet-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-svelte/25 ring-1 ring-white/15 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_0_26px_rgba(255,62,0,0.55)] hover:ring-white/30"
				>
					<span
						aria-hidden="true"
						class="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/30 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-full"
					></span>
					<span class="relative">Coba Studio</span>
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2.2"
						stroke-linecap="round"
						stroke-linejoin="round"
						class="relative h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5"
						aria-hidden="true"
					>
						<path d="M5 12h14" />
						<path d="M13 6l6 6-6 6" />
					</svg>
				</a>
			</Magnet>
		</div>
	</div>
</header>

<style>
	header :global(.stickcraft-nav li > a) {
		transition:
			color 250ms ease,
			transform 320ms cubic-bezier(0.22, 1, 0.36, 1),
			box-shadow 360ms cubic-bezier(0.22, 1, 0.36, 1);
	}

	header :global(.stickcraft-nav li > a > span[aria-hidden='true']:first-child) {
		transition-property: transform, opacity;
	}

	header :global(.stickcraft-nav li:not([data-on]) > a > span[aria-hidden='true']:first-child) {
		opacity: 0.4;
	}

	header :global(.stickcraft-nav li[data-on] > a > span[aria-hidden='true']:first-child) {
		opacity: 1;
	}

	header :global(.stickcraft-nav li[data-on] > a) {
		box-shadow:
			0 0 22px -3px rgba(255, 62, 0, 0.72),
			0 0 14px -2px rgba(139, 92, 246, 0.55),
			inset 0 1px 0 rgba(255, 255, 255, 0.35);
	}

	header :global(.stickcraft-nav li[data-on][data-hover] > a) {
		transform: translateY(-1px);
	}

	header :global(.stickcraft-nav li[data-hover]:not([data-on]) > a) {
		transform: translateY(-1px);
		box-shadow:
			0 0 18px -4px rgba(255, 62, 0, 0.32),
			0 0 12px -3px rgba(139, 92, 246, 0.25),
			inset 0 0 0 1px rgba(255, 110, 64, 0.32);
	}

	header :global(.stickcraft-nav > span:first-child) {
		transition:
			transform 320ms cubic-bezier(0.22, 1, 0.36, 1),
			box-shadow 360ms ease;
	}

	header :global(.stickcraft-nav > span:first-child:hover) {
		transform: scale(1.06);
		box-shadow:
			0 0 22px -2px rgba(255, 62, 0, 0.55),
			0 0 14px -2px rgba(0, 216, 255, 0.4);
	}
</style>
