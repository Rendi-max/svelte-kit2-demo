<script lang="ts">
	import { GradientText, SpotlightCard } from '$lib/components/svelte-bits';

	const features = [
		{
			badge: '01 • TIPOGRAFI',
			title: 'Tambah Teks & Gaya Die-Cut',
			desc: 'Tulis caption tebal khas stiker dengan kontras tinggi agar langsung terbaca baik di latar terang maupun gelap.',
			color: '#ff3e00'
		},
		{
			badge: '02 • FILTER WARNA',
			title: 'Filter Instan Sekali Klik',
			desc: 'Ganti suasana stiker seketika mulai dari Retro Pop, Neon Cyber, Sunset Warm, hingga gaya Mono Noir.',
			color: '#00d8ff'
		},
		{
			badge: '03 • TATA LETAK EMOJI',
			title: 'Atur Posisi & Skala Bebas',
			desc: 'Geser koordinat X/Y dan ukuran emoji secara presisi supaya komposisi stiker pas tanpa menutupi teks utama.',
			color: '#34d399'
		},
		{
			badge: '04 • HASIL RAPI',
			title: 'Siap Pakai untuk Konten',
			desc: 'Bingkai sudut membulat dan bayangan bersih menjadikan desain stiker rapi untuk paket chat tim atau media sosial.',
			color: '#8b5cf6'
		}
	];
</script>

<section id="fitur" class="mx-auto max-w-6xl px-6 py-20">
	<div class="mb-12 flex flex-col justify-between gap-4 md:flex-row md:items-end">
		<div>
			<p class="font-mono text-xs font-semibold uppercase tracking-widest text-svelte-light">
				Fitur Unggulan
			</p>
			<h2 class="mt-2 text-3xl font-extrabold text-white sm:text-4xl">
				<GradientText colors={['#ff3e00', '#fbbf24', '#ffffff']} animationSpeed={7}>
					Semua Alat Stiker dalam Satu Kanvas
				</GradientText>
			</h2>
		</div>
		<p class="max-w-md text-sm text-slate-400">
			Setiap kartu fitur di bawah ini dibangun dengan komponen <code class="font-mono text-slate-200"
				>SpotlightCard</code
			> dari Svelte Bits.
		</p>
	</div>

	<div class="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
		{#each features as feature (feature.title)}
			<SpotlightCard
				theme="dark"
				spotlightColor={feature.color}
				intensity={0.34}
				borderGlow={0.7}
				class="border border-white/10 p-6"
			>
				<span class="font-mono text-xs font-semibold tracking-wider" style:color={feature.color}>
					{feature.badge}
				</span>
				<h3 class="mt-3 text-lg font-bold text-white">{feature.title}</h3>
				<p class="mt-2.5 text-sm leading-relaxed text-slate-300">{feature.desc}</p>
			</SpotlightCard>
		{/each}
	</div>
</section>
