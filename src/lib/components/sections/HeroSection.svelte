<script lang="ts">
	import { Aurora, Magnet, ShinyText, SplitText, StarBorder } from '$lib/components/svelte-bits';
</script>

<section
	id="beranda"
	class="relative flex min-h-[82vh] flex-col items-center justify-center overflow-hidden px-6 py-24"
>
	<div class="pointer-events-none absolute inset-0">
		<Aurora
			colorStops={['#ff3e00', '#00d8ff', '#8b5cf6']}
			amplitude={1.15}
			blend={0.55}
			speed={0.85}
		/>
	</div>

	<div
		class="pointer-events-none absolute inset-0 bg-gradient-to-b from-surface/35 via-transparent to-surface"
	></div>

	<div class="relative z-10 mx-auto flex max-w-4xl flex-col items-center text-center">
		<div
			class="mb-6 inline-flex items-center rounded-full border border-white/15 bg-white/5 px-4 py-1.5 backdrop-blur"
		>
			<ShinyText
				text="STUDIO STIKER INTERAKTIF • DIDUKUNG SVELTE BITS"
				color="#cbd5e1"
				shineColor="#ffffff"
				speed={2.2}
				className="font-mono text-xs font-semibold tracking-wider"
			/>
		</div>

		<SplitText
			tag="h1"
			text="Rancang Stiker Unik Dalam Hitungan Detik"
			class="text-4xl font-extrabold tracking-tight text-white sm:text-6xl"
			delay={40}
			duration={0.75}
			effect="rise"
			trigger="load"
			hoverEffect="lift"
		/>

		<p class="mt-6 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
			Tambahkan teks stiker sesuka hati, pilih filter warna instan, dan atur posisi emoji secara
			presisi langsung di browser — cepat, ringan, dan siap pakai untuk obrolan maupun konten tim.
		</p>

		<div class="mt-10 flex flex-wrap items-center justify-center gap-5">
			<StarBorder
				as="a"
				href="#studio"
				color="#ff3e00"
				trailColor="#00d8ff"
				duration={3.5}
				radius={999}
				theme="dark"
				class="text-sm font-bold text-white"
			>
				Mulai Buat Stiker
			</StarBorder>

			<Magnet padding={60} magnetStrength={2.2} scale={1.04}>
				<a
					href="#fitur"
					class="inline-flex items-center rounded-full border border-white/15 bg-white/5 px-7 py-3.5 text-sm font-semibold text-slate-200 backdrop-blur transition hover:border-white/30 hover:bg-white/10"
				>
					Jelajahi Fitur
				</a>
			</Magnet>
		</div>
	</div>
</section>
