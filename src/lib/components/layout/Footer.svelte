<script lang="ts">
	import { GradientText, Magnet } from '$lib/components/svelte-bits';
</script>

<footer class="border-t border-white/10 bg-surface-elevated/60">
	<div class="mx-auto max-w-6xl px-6 py-12">
		<div class="flex flex-col justify-between gap-8 md:flex-row md:items-center">
			<div>
				<div class="flex items-center gap-3">
					<GradientText
						colors={['#ff3e00', '#00d8ff', '#34d399']}
						animationSpeed={7}
						class="text-2xl font-extrabold tracking-tight"
					>
						StickCraft
					</GradientText>
					<span
						class="rounded-full border border-accent-emerald/30 bg-accent-emerald/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-accent-emerald"
					>
						SvelteKit 2 • $lib
					</span>
				</div>
				<p class="mt-2 max-w-md text-sm text-slate-400">
					Studio dummy pembuat stiker interaktif yang dibangun sepenuhnya dengan komponen animasi dari
					<span class="font-mono text-slate-200">sveltebits.xyz</span>.
				</p>
			</div>

			<div class="flex flex-wrap items-center gap-6 text-sm text-slate-300">
				<a href="#beranda" class="transition hover:text-white">Beranda</a>
				<a href="#studio" class="transition hover:text-white">Studio</a>
				<a href="#fitur" class="transition hover:text-white">Fitur</a>
				<a href="#preset" class="transition hover:text-white">Preset</a>
				<Magnet padding={32} magnetStrength={1.8} scale={1.04}>
					<a
						href="#beranda"
						class="inline-flex items-center rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white transition hover:border-svelte/60 hover:bg-svelte/15"
					>
						↑ Kembali ke Atas
					</a>
				</Magnet>
			</div>
		</div>

		<div
			class="mt-10 flex flex-col items-start justify-between gap-3 border-t border-white/10 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center"
		>
			<p>© 2026 StickCraft Studio • Proyek Demo Lokal Svelte 5 + Tailwind CSS v4.</p>
			<p class="font-mono text-slate-400">Komponen UI: Aurora • SplitText • PillNav • ClickSpark • PixelCard</p>
		</div>
	</div>
</footer>
