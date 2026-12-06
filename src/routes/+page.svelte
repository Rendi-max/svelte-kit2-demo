<script lang="ts">
	import Footer from '$lib/components/layout/Footer.svelte';
	import Navbar from '$lib/components/layout/Navbar.svelte';
	import FeaturesSection from '$lib/components/sections/FeaturesSection.svelte';
	import HeroSection from '$lib/components/sections/HeroSection.svelte';
	import PresetsSection from '$lib/components/sections/PresetsSection.svelte';
	import StickerPreviewSection from '$lib/components/sections/StickerPreviewSection.svelte';
</script>

<div class="flex min-h-screen flex-col bg-surface text-slate-100">
	<Navbar />

	<main class="flex-1">
		<HeroSection />
		<StickerPreviewSection />
		<FeaturesSection />
		<PresetsSection />
	</main>

	<Footer />
</div>
