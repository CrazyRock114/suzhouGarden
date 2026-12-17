import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': '/src',
    },
  },
  build: {
    chunkSizeWarningLimit: 500,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three/build/three.core')) return 'three-core';
          if (id.includes('node_modules/three/examples/')) return 'three-extras';
          if (id.includes('node_modules/three/')) return 'three';
          if (
            id.includes('node_modules/react/') ||
            id.includes('node_modules/react-dom/') ||
            id.includes('node_modules/scheduler/')
          ) {
            return 'react';
          }
          if (id.includes('node_modules/lucide-react')) return 'icons';

          // Garden encyclopedic datasets
          if (id.includes('/src/data/gardensUnesco')) return 'gardens-unesco';
          if (id.includes('/src/data/gardensFlagshipClassic')) return 'gardens-flagship';
          if (id.includes('/src/data/gardensRegistryBatch12')) return 'gardens-registry-12';
          if (id.includes('/src/data/gardensRegistryBatch34')) return 'gardens-registry-34';
          if (id.includes('/src/data/compendium')) return 'gardens-compendium';
          if (id.includes('/src/data/')) return 'garden-data';

          // 3D engine & procedural modeling modules (balanced chunks < 450 kB)
          if (
            id.includes('/src/engine/blueprintBuilder') ||
            id.includes('/src/engine/elementCatalog')
          ) {
            return 'garden-blueprint-core';
          }
          if (id.includes('/src/engine/blueprintsRegistryBatch1_2')) {
            return 'garden-blueprints-batch12';
          }
          if (id.includes('/src/engine/blueprintsRegistryBatch3_4')) {
            return 'garden-blueprints-batch34';
          }
          if (id.includes('/src/engine/blueprintsRegistry')) {
            return 'garden-blueprints-registry';
          }
          if (
            id.includes('/src/engine/blueprintGenerator') ||
            id.includes('/src/engine/blueprintsFlagshipRemaining')
          ) {
            return 'garden-blueprints-flagship';
          }
          if (id.includes('/src/engine/architectureModels')) return 'engine-architecture';
          if (id.includes('/src/engine/volumetricRockery')) return 'engine-rockery';
          if (id.includes('/src/engine/realisticFlora')) return 'engine-flora';
          if (id.includes('/src/engine/proceduralTextures')) return 'engine-textures';
          if (id.includes('/src/engine/')) return 'engine-core';

          return undefined;
        },
      },
    },
  },
});
