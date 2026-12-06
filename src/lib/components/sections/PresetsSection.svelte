<script lang="ts">
	import { PixelCard } from '$lib/components/svelte-bits';

	interface PresetPack {
		variant: 'pink' | 'blue' | 'yellow';
		badge: string;
		emoji: string;
		title: string;
		desc: string;
		tagColor: string;
	}

	const PRESETS: PresetPack[] = [
		{
			variant: 'yellow',
			badge: 'RETRO POP PACK',
			emoji: '🔥',
			title: 'Energi Cerah & Kontras',
			desc: 'Kombinasi gradasi jingga hangat, saturasi tinggi, dan teks kapital tegas untuk stiker reaksi cepat.',
			tagColor: 'text-amber-300'
		},
		{
			variant: 'blue',
			badge: 'NEON CYBER PACK',
			emoji: '⚡',
			title: 'Nuansa Futuristik Gelap',
			desc: 'Sorotan cyan-violet dengan efek cahaya tajam, cocok untuk stiker komunitas developer & gaming.',
			tagColor: 'text-sky-300'
		},
		{
			variant: 'pink',
			badge: 'SUNSET VIBES PACK',
			emoji: '✨',
			title: 'Palet Warna Ekspresif',
			desc: 'Perpaduan coral, magenta, dan ornamen kilau untuk stiker ucapan, perayaan, dan pengumuman tim.',
			tagColor: 'text-pink-300'
		}
	];
</script>

<section id="preset" class="mx-auto max-w-6xl px-6 pb-24 pt-10">
	<div class="mb-12 text-center">
		<p class="font-mono text-xs font-semibold uppercase tracking-widest text-accent-emerald">
			Koleksi Preset Populer
		</p>
		<h2 class="mt-2 text-3xl font-extrabold text-white sm:text-4xl">
			Arahkan Kursor ke Kartu Preset
		</h2>
		<p class="mx-auto mt-3 max-w-xl text-sm text-slate-400">
			Menampilkan efek animasi piksel dari komponen <code class="font-mono text-slate-200"
				>PixelCard</code
			> untuk inspirasi paket gaya stiker.
		</p>
	</div>

	<div class="grid gap-6 md:grid-cols-3">
		{#each PRESETS as preset (preset.title)}
			<PixelCard
				variant={preset.variant}
				theme="dark"
				trigger="hover"
				class="w-full! h-[310px]! p-8 text-center"
			>
				<div class="flex flex-col items-center">
					<span class="text-5xl drop-shadow">{preset.emoji}</span>
					<span class={['mt-5 font-mono text-xs font-bold tracking-widest', preset.tagColor]}>
						{preset.badge}
					</span>
					<h3 class="mt-2 text-xl font-bold text-white">{preset.title}</h3>
					<p class="mt-3 text-sm leading-relaxed text-slate-300">{preset.desc}</p>
				</div>
			</PixelCard>
		{/each}
	</div>
</section>
